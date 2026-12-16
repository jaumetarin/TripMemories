package es.upv.pin.backend.service;

import es.upv.pin.backend.dto.*;
import es.upv.pin.backend.model.Plan;
import es.upv.pin.backend.repository.AlbumRepository;
import es.upv.pin.backend.repository.AlbumRepository.FotoPrivada;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.Semaphore;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import static es.upv.pin.backend.service.MetricaUsoService.Tipo.CUOTA_FOTOS_AGOTADA;
import static es.upv.pin.backend.service.MetricaUsoService.Tipo.FOTO_SUBIDA;

@Service
public class AlbumService {
    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(AlbumService.class);
    private final AlbumRepository albumes;
    private final AlmacenamientoFotos archivos;
    private final ValidadorFotos validador;
    private final TransactionTemplate transacciones;
    private final PlanService planes;
    private final MetricaUsoService metricas;
    private final Semaphore subidas = new Semaphore(2);
    public AlbumService(AlbumRepository albumes, AlmacenamientoFotos archivos, ValidadorFotos validador,
            TransactionTemplate transacciones, PlanService planes, MetricaUsoService metricas) {
        this.albumes=albumes; this.archivos=archivos; this.validador=validador; this.transacciones=transacciones; this.planes=planes;
        this.metricas = metricas;
    }
    public AlbumDto crearExterno(UUID usuario, ViajeExternoDto entrada, UUID solicitud) {
        if ((entrada.fechaInicio() == null) != (entrada.fechaFin() == null)
                || entrada.fechaInicio() != null && entrada.fechaFin().isBefore(entrada.fechaInicio()))
            throw new IllegalArgumentException("Indica ambas fechas en orden o deja ambas vacías.");
        return transacciones.execute(tx -> {
            albumes.bloquearCuenta(usuario);
            var anterior = albumes.creacionAnterior(usuario,solicitud,entrada);
            if (anterior.isPresent()) return albumes.albumDelViaje(usuario,anterior.get()).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.CONFLICT,"El viaje ya fue creado y su álbum se ha eliminado. Consúltalo en Mis viajes."));
            UUID viaje = albumes.crearViajeExterno(usuario,entrada);
            albumes.registrarCreacion(usuario,solicitud,viaje,entrada);
            return albumes.albumDelViaje(usuario,viaje).orElseThrow();
        });
    }

    public List<RecuerdoLugarDto> recuerdosPorLugar(UUID usuario, String texto, UUID despues) {
        if (texto.length()>200) throw new IllegalArgumentException("La búsqueda o página no es válida.");
        return albumes.recuerdosPorLugar(usuario,texto.strip(),despues);
    }
    public List<LugarFotoDto> lugaresPropios(UUID usuario, String texto, String despues) {
        if (texto.length()>200 || despues != null && despues.length()>2048) throw new IllegalArgumentException("La búsqueda de lugares no es válida.");
        return albumes.lugaresPropios(usuario,texto.strip(),despues);
    }

    public List<AlbumDto> listar(UUID usuario) { return albumes.listar(usuario); }
    private AlbumDto album(UUID usuario, UUID id) {
        return albumes.propio(usuario,id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,"No se ha encontrado el álbum."));
    }
    public ContenidoAlbumDto abrir(UUID usuario, UUID id) {
        var album=album(usuario,id);
        var limites=validador.limites();
        var efectivos=new ContenidoAlbumDto.LimitesDto(limites.formatos(), limites.maxArchivoBytes(), limites.maxFotosAlbum(), planes.actual(usuario).cuotaBytes(), limites.maxPixeles());
        return new ContenidoAlbumDto(album,albumes.fotos(usuario,id),efectivos,albumes.bytesUsados(usuario));
    }
    private FotoPrivada foto(UUID usuario, UUID id) {
        return albumes.fotoPropia(usuario,id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,"No se ha encontrado la foto."));
    }
    public FotoDto consultarFoto(UUID usuario, UUID id) { return foto(usuario,id).datos(); }

    public FotoDto subir(UUID usuario, UUID albumId, MultipartFile archivo) {
        comprobarSubida(usuario,albumId);
        if (!subidas.tryAcquire()) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Hay otras subidas en curso. Espera unos instantes y reintenta.");
        try {
            var preparada=validador.preparar(archivo);
            UUID id=UUID.randomUUID();
            var plan = transacciones.execute(tx -> {
                albumes.bloquearCuenta(usuario); comprobarSubida(usuario,albumId);
                if (albumes.numeroFotos(albumId)>=validador.limites().maxFotosAlbum())
                    throw new ResponseStatusException(HttpStatus.CONFLICT,"El álbum ha alcanzado su límite de fotos.");
                var efectivo = planes.actual(usuario);
                if (preparada.bytesTotales()>efectivo.cuotaBytes()-albumes.bytesUsados(usuario))
                    throw new CuotaFotosAgotada(efectivo);
                albumes.reservar(id,albumId,preparada);
                return efectivo;
            });
            try {
                archivos.guardar(id+"/original",preparada.original());
                archivos.guardar(id+"/miniatura",preparada.miniatura());
                if (!albumes.estado(usuario,id,"DISPONIBLE","PENDIENTE"))
                    throw new IllegalStateException("No se pudo confirmar el almacenamiento.");
            } catch (RuntimeException fallo) {
                // Si una confirmación ya se hubiera aplicado, conservar la foto completa.
                var actual=albumes.fotoPropia(usuario,id);
                if (actual.isEmpty()) {
                    // Un borrado pudo retirar la reserva antigua mientras aún se escribían sus archivos.
                    // El UUID es exclusivo de esta subida; ninguna otra foto puede usar estas claves.
                    if (!limpiar(id+"/original",id+"/miniatura"))
                        LOG.error("No se pudieron limpiar los archivos de una subida sin registro: {}",id);
                } else if (actual.get().datos().estado().equals("ELIMINANDO")) {
                    // La eliminación de una foto puede seguir entre el borrado físico y el de su fila.
                    if (!limpiar(id+"/original",id+"/miniatura"))
                        LOG.error("No se pudieron limpiar los archivos de una foto en eliminación: {}",id);
                } else if (actual.get().datos().estado().equals("PENDIENTE")) {
                    boolean limpio=limpiar(id+"/original",id+"/miniatura");
                    if (limpio) albumes.eliminar(usuario,id,"PENDIENTE");
                    else albumes.estado(usuario,id,"ERROR","PENDIENTE");
                }
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "No se ha podido confirmar la subida. Revisa el álbum antes de reintentar; ninguna subida pendiente se muestra como disponible.");
            }
            var guardada = foto(usuario,id).datos();
            metricas.registrar(FOTO_SUBIDA, usuario, plan);
            return guardada;
        } catch (CuotaFotosAgotada limite) {
            metricas.registrar(CUOTA_FOTOS_AGOTADA, usuario, limite.plan);
            throw limite;
        } finally { subidas.release(); }
    }

    private static class CuotaFotosAgotada extends ResponseStatusException {
        private final Plan plan;

        CuotaFotosAgotada(Plan plan) {
            super(HttpStatus.CONFLICT, "No queda espacio suficiente en tu cuenta para esta foto y su miniatura.");
            this.plan = plan;
        }
    }
    private void comprobarSubida(UUID usuario, UUID albumId) {
        if (album(usuario,albumId).eliminando())
            throw new ResponseStatusException(HttpStatus.CONFLICT,"El álbum se está eliminando y no admite nuevas fotos.");
    }
    private boolean limpiar(String original, String miniatura) {
        boolean correcto=true;
        try { archivos.borrar(original); } catch (RuntimeException e) { correcto=false; }
        try { archivos.borrar(miniatura); } catch (RuntimeException e) { correcto=false; }
        return correcto;
    }
    public record ArchivoFoto(Resource recurso, String nombre, String mime, long bytes) {}
    public ArchivoFoto contenido(UUID usuario, UUID id, boolean miniatura) {
        var foto=foto(usuario,id);
        if (!foto.datos().estado().equals("DISPONIBLE")) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"La foto no está disponible.");
        try {
            var recurso=archivos.leer(miniatura?foto.miniatura():foto.original());
            long bytes=miniatura?foto.datos().bytesMiniatura():foto.datos().bytesOriginal();
            if (recurso.contentLength()!=bytes) throw new IllegalStateException();
            return new ArchivoFoto(recurso,miniatura?"miniatura.jpg":foto.datos().nombre(),miniatura?"image/jpeg":foto.datos().mime(),bytes);
        } catch (Exception e) { throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"No se puede leer esta foto en este momento. Reintenta más tarde."); }
    }
    public FotoDto cambiarLugar(UUID usuario, UUID id, LugarFotoDto lugar, long revision) {
        return transacciones.execute(tx -> {
            albumes.bloquearCuenta(usuario);
            var actual = foto(usuario,id).datos();
            if (actual.revisionLugar()!=revision)
                throw new ResponseStatusException(HttpStatus.CONFLICT,"El lugar ha cambiado en otra sesión. Cierra y actualiza el álbum antes de continuar.");
            LugarFotoDto elegido = lugar;
            if (lugar != null && lugar.id() != null) {
                elegido = albumes.lugarPropio(usuario,lugar.id())
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,"Este lugar ya no está disponible. Actualiza el álbum."));
            }
            if (!albumes.cambiarLugar(usuario,id,elegido))
                throw new ResponseStatusException(HttpStatus.NOT_FOUND,"La foto no está disponible para cambiar su lugar.");
            return foto(usuario,id).datos();
        });
    }

    public void eliminar(UUID usuario, UUID id) {
        var pendiente=transacciones.execute(tx -> {
            albumes.bloquearCuenta(usuario);
            var foto=foto(usuario,id);
            if (foto.datos().estado().equals("PENDIENTE") && foto.datos().subidaEn().plus(Duration.ofMinutes(10)).isAfter(Instant.now()))
                throw new ResponseStatusException(HttpStatus.CONFLICT,"La subida aún está en curso. Espera antes de retirarla.");
            if (!albumes.estado(usuario,id,"ELIMINANDO",foto.datos().estado()))
                throw new ResponseStatusException(HttpStatus.CONFLICT,"La foto ha cambiado. Actualiza el álbum.");
            return foto;
        });
        if (!limpiar(pendiente.original(),pendiente.miniatura()))
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"No se ha completado la eliminación. La foto está bloqueada y puedes reintentar el borrado.");
        transacciones.executeWithoutResult(tx -> {
            albumes.bloquearCuenta(usuario);
            if (!albumes.eliminar(usuario,id,"ELIMINANDO"))
                throw new ResponseStatusException(HttpStatus.CONFLICT,"No se ha podido confirmar la eliminación. Actualiza el álbum.");
        });
    }
}
