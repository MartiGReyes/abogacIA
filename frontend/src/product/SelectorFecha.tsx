import { useId } from 'react'
import { Field, Icon } from './UI'

export function fechaIso(valor:string){
  const partes=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim())
  if(!partes)return ''
  const [,dia,mes,anio]=partes
  if(anio==='0000')return ''
  const iso=`${anio}-${mes}-${dia}`
  const fecha=new Date(`${iso}T00:00:00Z`)
  return Number.isFinite(fecha.getTime())&&fecha.toISOString().slice(0,10)===iso?iso:''
}

export function SelectorFecha({label,valor,hoy,min,required,onChange}:{
  label:string;valor:string;hoy:string;min?:string;required?:boolean;onChange:(valor:string)=>void
}){
  const id=useId()
  return <Field id={id} label={label} required={required}>
    <div className="report-date">
      <input id={id} placeholder="DD/MM/AAAA" maxLength={10} value={valor} onChange={e=>onChange(e.target.value)} required={required} />
      <div className="report-date-calendar">
        <Icon name="calendar" />
        <input type="date" aria-label={`Calendario para ${label.toLowerCase()}`} min={min} max={hoy} value={fechaIso(valor)}
          onChange={e=>onChange(e.target.value.split('-').reverse().join('/'))} />
      </div>
    </div>
  </Field>
}
