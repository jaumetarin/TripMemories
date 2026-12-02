import React, { useCallback, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Registro } from '../../src/pages/Registro'
import { InicioSesion } from '../../src/pages/InicioSesion'
import { ElegirLugares } from '../../src/pages/ElegirLugares'
import ItinerarioPorDias from '../../src/components/ItinerarioPorDias'
import { GuardarViaje } from '../../src/components/GuardarViaje'
import { MisRecuerdos } from '../../src/pages/MisRecuerdos'
import { MisViajes } from '../../src/pages/MisViajes'
import { CrearItinerario } from '../../src/pages/CrearItinerario'
import { config, itinerary, trip } from './data'
import '../../src/index.css'
import '../../src/App.css'
import '../../src/pages/ResultadoItinerario.css'
export function Harness() {
 const [screen,setScreen] = useState(new URLSearchParams(location.search).get('screen') || 'ruta')
 const [configuration,setConfig] = useState(config)
 const update = useCallback(selecciones => setConfig(c => JSON.stringify(c.selecciones)===JSON.stringify(selecciones) ? c : {...c,selecciones}),[])
 if(screen==='recuerdos') return <MisRecuerdos onVerViajes={()=>setScreen('viajes')}/>
 if(screen==='crear' || screen==='crear-nuevo') return <CrearItinerario viajeInicial={screen==='crear' ? trip : undefined} onVolver={()=>{}} onVerViajes={()=>setScreen('viajes')}/>
 if(screen==='registro') return <Registro onCambiar={setScreen}/>
 if(screen==='login') return <InicioSesion onCambiar={setScreen} onEntrar={()=>setScreen('ruta')}/>
 if(screen==='lugares') return <ElegirLugares configuracion={configuration} onActualizar={update} onAtras={()=>{}} onContinuar={()=>setScreen('ruta')}/>
 if(screen==='viajes') return <MisViajes onCrear={()=>setScreen('lugares')} onEditar={()=>{}} onVerAlbum={()=>{}}/>
 return <div className="resultado-itinerario"><ItinerarioPorDias estiloRute itinerario={itinerary} configuracion={config}/><GuardarViaje generacionId="generacion-prueba" tituloInicial="Valencia de prueba" onVerViajes={()=>setScreen('viajes')} onGuardado={()=>{}}/></div>
}
createRoot(document.getElementById('root')).render(<main className="contenido"><Harness/></main>)
