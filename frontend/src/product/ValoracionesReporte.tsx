import { useEffect, useId, useState } from 'react'
import { consultarMisValoraciones } from '../services/solicitudesService.js'
import { localDateTime } from './model'
import { Button, Card, Empty, Heading, Icon } from './UI'

type Valoracion={puntuacion:number;comentario:string|null;creadoEn:string}
type Resumen={cantidad:number;promedio:number|string|null;valoraciones:Valoracion[]}
type Resultado={estado:'cargando'}|{estado:'error';mensaje:string}|{estado:'lista';datos:Resumen}
const numero=(puntuacion:number)=>new Intl.NumberFormat('es-AR',{maximumFractionDigits:2}).format(puntuacion)

function Estrellas({puntuacion}:{puntuacion:number}){
  return <span className="report-stars" role="img" aria-label={`${numero(puntuacion)} de 5 estrellas`}>
    <span aria-hidden="true">★★★★★</span>
    <span aria-hidden="true" className="report-stars-filled" style={{width:`${puntuacion*20}%`}}>★★★★★</span>
  </span>
}

/** Promedio y listado de todas las valoraciones recibidas (sin filtro por fecha). */
export function ValoracionesReporte(){
  const listadoId=useId()
  const [desplegado,setDesplegado]=useState(false)
  const [revision,setRevision]=useState(0)
  const [resultado,setResultado]=useState<Resultado>({estado:'cargando'})

  useEffect(()=>{
    const abort=new AbortController()
    consultarMisValoraciones('',abort.signal)
      .then((datos:Resumen)=>{if(!abort.signal.aborted)setResultado({estado:'lista',datos})})
      .catch((error:Error)=>{if(!abort.signal.aborted)setResultado({estado:'error',mensaje:error.message})})
    return ()=>abort.abort()
  },[revision])

  const datos=resultado.estado==='lista'?resultado.datos:null
  return <Card aria-label="Valoración promedio">
    <Heading>Valoración promedio</Heading>
    {resultado.estado==='cargando'&&<p role="status">Cargando valoraciones…</p>}
    {resultado.estado==='error'&&<div role="alert" className="inline-notice">
      <p>{resultado.mensaje}</p><Button variant="secondary" onClick={()=>{setResultado({estado:'cargando'});setRevision(r=>r+1)}}>Reintentar valoraciones</Button>
    </div>}
    {datos&&(datos.cantidad?<p className="rating-summary">
      <Estrellas puntuacion={Number(datos.promedio)} /> <strong>{numero(Number(datos.promedio))}/5</strong> · {datos.cantidad} {datos.cantidad===1?'valoración':'valoraciones'}
    </p>:<Empty title="Todavía no recibiste valoraciones" />)}
    {!!datos?.cantidad&&<Button variant="secondary" aria-expanded={desplegado} aria-controls={listadoId} onClick={()=>setDesplegado(!desplegado)}>
      {desplegado?'Ver menos':'Ver más'} <Icon name="down" className={desplegado?'rotate-180':undefined} />
    </Button>}
    <div id={listadoId} hidden={!desplegado}>
      {desplegado&&!!datos?.valoraciones.length&&<div className="request-list">{datos.valoraciones.map((valoracion,i)=><article className="contact-card" key={i}>
        <p><Estrellas puntuacion={valoracion.puntuacion} /></p>
        {valoracion.comentario?.trim()&&<p className="preserve-lines">{valoracion.comentario}</p>}
        <p className="ui-muted">Registrada: {localDateTime(valoracion.creadoEn)}</p>
      </article>)}</div>}
    </div>
  </Card>
}
