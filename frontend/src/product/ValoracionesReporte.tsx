import { useEffect, useId, useState } from 'react'
import { consultarMisValoraciones } from '../services/solicitudesService.js'
import { dateKey, localDateTime } from './model'
import { fechaIso, SelectorFecha } from './SelectorFecha'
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

export function ValoracionesReporte(){
  const hoy=dateKey()
  const listadoId=useId()
  const [fecha,setFecha]=useState('')
  const [filtro,setFiltro]=useState({fecha:''})
  const [desplegado,setDesplegado]=useState(false)
  const [validacion,setValidacion]=useState('')
  const [resultado,setResultado]=useState<Resultado>({estado:'cargando'})

  useEffect(()=>{
    const abort=new AbortController()
    consultarMisValoraciones(filtro.fecha,abort.signal)
      .then((datos:Resumen)=>{if(!abort.signal.aborted)setResultado({estado:'lista',datos})})
      .catch((error:Error)=>{if(!abort.signal.aborted)setResultado({estado:'error',mensaje:error.message})})
    return ()=>abort.abort()
  },[filtro])

  function cargar(dia:string){
    setResultado({estado:'cargando'})
    setFiltro({fecha:dia})
  }

  function cambiarFecha(valor:string){
    setFecha(valor)
    setValidacion('')
    if(!valor){
      if(filtro.fecha)cargar('')
      return
    }
    if(valor.trim().length<10)return
    const dia=fechaIso(valor)
    if(!dia)return setValidacion('Ingresá una fecha válida en formato DD/MM/AAAA.')
    if(dia>hoy)return setValidacion('La fecha no puede ser posterior a hoy.')
    if(dia!==filtro.fecha)cargar(dia)
  }

  const datos=resultado.estado==='lista'?resultado.datos:null
  return <Card aria-label="Valoración promedio">
    <Heading>Valoración promedio</Heading>
    <div className="form-grid">
      <SelectorFecha label="Fecha" valor={fecha} hoy={hoy} onChange={cambiarFecha} />
    </div>
    {fecha&&<Button variant="secondary" onClick={()=>cambiarFecha('')}>Limpiar filtro</Button>}
    {validacion&&<p role="alert" className="ui-error">{validacion}</p>}
    {resultado.estado==='cargando'&&<p role="status">Cargando valoraciones…</p>}
    {resultado.estado==='error'&&<div role="alert" className="inline-notice">
      <p>{resultado.mensaje}</p><Button variant="secondary" onClick={()=>cargar(filtro.fecha)}>Reintentar valoraciones</Button>
    </div>}
    {datos&&(datos.cantidad?<p className="rating-summary">
      <Estrellas puntuacion={Number(datos.promedio)} /> <strong>{numero(Number(datos.promedio))}/5</strong> · {datos.cantidad} {datos.cantidad===1?'valoración':'valoraciones'}
    </p>:<Empty title={filtro.fecha?'No se registraron valoraciones en la fecha seleccionada':'Todavía no recibiste valoraciones'} />)}
    <Button variant="secondary" aria-expanded={desplegado} aria-controls={listadoId} onClick={()=>setDesplegado(!desplegado)}>
      {desplegado?'Ver menos':'Ver más'} <Icon name="down" className={desplegado?'rotate-180':undefined} />
    </Button>
    <div id={listadoId} hidden={!desplegado}>
      {desplegado&&!!datos?.valoraciones.length&&<div className="request-list">{datos.valoraciones.map((valoracion,i)=><article className="contact-card" key={i}>
        <p><Estrellas puntuacion={valoracion.puntuacion} /></p>
        {valoracion.comentario?.trim()&&<p className="preserve-lines">{valoracion.comentario}</p>}
        <p className="ui-muted">Registrada: {localDateTime(valoracion.creadoEn)}</p>
      </article>)}</div>}
    </div>
  </Card>
}
