package es.upv.pin.backend.service;

import es.upv.pin.backend.model.Plan;
import es.upv.pin.backend.repository.MetricaUsoRepository;
import jakarta.annotation.PreDestroy;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class MetricaUsoService {
    public enum Tipo {
        CHECKOUT_INICIADO, SUSCRIPCION_ACTIVADA, PERIODO_GRACIA_INICIADO, PERIODO_GRACIA_RECUPERADO,
        SUSCRIPCION_CANCELADA, BAJADA_A_FREE, PORTAL_ABIERTO, ITINERARIO_GENERADO, CUOTA_GENERACION_AGOTADA,
        FOTO_SUBIDA, CUOTA_FOTOS_AGOTADA
    }

    private static final Logger log = LoggerFactory.getLogger(MetricaUsoService.class);
    private static final String ALGORITMO = "HmacSHA256";
    private final MetricaUsoRepository metricas;
    private final SecretKeySpec clave;
    private final ThreadPoolExecutor executor = new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(128), Thread.ofPlatform().daemon().name("metricas-uso").factory());

    public MetricaUsoService(MetricaUsoRepository metricas, @Value("${metricas.hash-secret:}") String secreto) {
        this.metricas = metricas;
        byte[] bytes = secreto.isBlank() ? new SecureRandom().generateSeed(32) : secreto.getBytes(StandardCharsets.UTF_8);
        this.clave = new SecretKeySpec(bytes, ALGORITMO);
    }

    public void registrar(Tipo tipo, UUID usuario, Plan plan) {
        if (TransactionSynchronizationManager.isActualTransactionActive()
                && TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    despachar(tipo, usuario, plan);
                }
            });
        } else {
            despachar(tipo, usuario, plan);
        }
    }

    private void despachar(Tipo tipo, UUID usuario, Plan plan) {
        try {
            executor.execute(() -> {
                try {
                    var mac = Mac.getInstance(ALGORITMO);
                    mac.init(clave);
                    String hash = HexFormat.of().formatHex(mac.doFinal(usuario.toString().getBytes(StandardCharsets.UTF_8)));
                    metricas.insertar(tipo.name(), hash, plan == null ? null : plan.name());
                } catch (GeneralSecurityException | RuntimeException fallo) {
                    log.warn("No se pudo guardar la métrica {} ({})", tipo, fallo.getClass().getSimpleName());
                }
            });
        } catch (RuntimeException fallo) {
            log.warn("No se pudo encolar la métrica {} ({})", tipo, fallo.getClass().getSimpleName());
        }
    }

    @PreDestroy
    void cerrar() {
        executor.shutdown();
    }
}
