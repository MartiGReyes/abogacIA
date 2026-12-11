import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Icon, Modal } from '../product/UI'
import { adminService } from '../services/adminService.js'
import {
  ErrorConsulta, EstadoBadge, Estrellas, Paginacion, SinResultados, etiqueta, fecha, fechaCorta, nombreCompleto, useConsulta,
} from './adminComun'

type Listado<T> = { contenido: T[]; pagina: number; tamano: number; total: number; paginas: number }

/* ───────────────────────── 3.4.2.4 · Validación de matrículas profesionales ───────────────────────── */

type FilaAbogado = { id: number; nombre: string | null; apellido: string | null; registroCompleto?: boolean; nroMatricula: string | null; especialidades: string[]; estadoCuenta: string; estadoMatricula: string | null; fechaRegistro: string | null }
type Matricula = {
  id: number; nombre: string | null; apellido: string | null; nroMatricula: string | null; colegioProfesional: string | null; provincia: string | null
  estadoCuenta: string; validacionMatricula: string | null; resultadoPadron: string | null; requiereRevision: boolean; motivoRevision: string | null
  evidencias: { nombreCompleto: string; estado: string; coincideDni: boolean | null }[]
  revision: { decision: 'APROBADA' | 'RECHAZADA'; fecha: string; administrador: string; motivo: string | null } | null
}

const VISTAS = [
  ['PENDIENTE_REVISION', 'Pendientes de revisión'], ['RECHAZADA', 'Rechazadas'], ['VALIDADA', 'Validadas'], ['', 'Todas'],
] as const

function RevisionMatricula({ id, cerrar }: { id: number; cerrar: () => void }) {
  const info = useConsulta<Matricula>(signal => adminService.matricula(id, signal), [id])
  const [paso, setPaso] = useState<'' | 'APROBAR' | 'RECHAZAR'>('')
  const [motivo, setMotivo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [resultado, setResultado] = useState('')
  const [reabrir, setReabrir] = useState(false)
  const m = info.datos
  async function confirmar() {
    if (!paso || ocupado) return
    setOcupado(true); setError('')
    try {
      const r = await adminService.revisarMatricula(id, paso, motivo, true)
      setResultado(paso === 'APROBAR'
        ? `Matrícula aprobada. La cuenta quedó ${etiqueta('cuenta', r.estadoCuenta).toLowerCase()}.`
        : `Matrícula rechazada. La cuenta quedó ${etiqueta('cuenta', r.estadoCuenta).toLowerCase()} y el profesional no podrá operar.`)
      setPaso(''); setMotivo(''); setReabrir(false); info.recargar()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo registrar la decisión.') }
    finally { setOcupado(false) }
  }
  return <Modal title={m ? `Matrícula de ${nombreCompleto(m)}` : 'Matrícula profesional'} onClose={() => { if (!ocupado) cerrar() }} wide>
    {info.cargando && !m && <p role="status">Consultando el padrón…</p>}
    {info.error && <ErrorConsulta mensaje={info.error} reintentar={info.recargar} />}
    {m && <div className="admin-ficha">
      {resultado && <p role="status" className="admin-alert admin-alert--success">{resultado}</p>}
      <div className="admin-ficha-badges"><span>Cuenta: <EstadoBadge tipo="cuenta" valor={m.estadoCuenta} /></span><span>Matrícula: <EstadoBadge tipo="matricula" valor={m.validacionMatricula} /></span></div>
      <h3 className="admin-subtitle">Información de la matrícula</h3>
      <dl className="admin-dl">{([
        ['Número de matrícula', m.nroMatricula || 'No informada'], ['Colegio profesional', m.colegioProfesional || 'No informado'],
        ['Provincia', m.provincia || 'No informada'], ['Resultado automático del padrón', m.resultadoPadron ? etiqueta('matricula', m.resultadoPadron) : 'Sin consultar'],
      ] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {m.requiereRevision && <p className={`admin-alert ${m.revision ? '' : 'admin-alert--warning'}`}><span><strong>{m.revision ? 'Motivo de la revisión manual:' : 'Por qué requiere revisión:'}</strong> {m.motivoRevision || 'El padrón no permite resolverla automáticamente.'}</span></p>}
      <h3 className="admin-subtitle">Registros del padrón para esta matrícula</h3>
      {!m.evidencias.length ? <p className="ui-muted">El padrón cargado no tiene registros con este número.</p> :
        <div className="admin-table-wrap"><table className="admin-table"><caption className="sr-only">Registros del padrón</caption>
          <thead><tr>{['Nombre en el padrón', 'Estado en el padrón', 'DNI'].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>{m.evidencias.map((e, i) => <tr key={i}>
            <td data-label="Nombre">{e.nombreCompleto || 'Sin nombre'}</td><td data-label="Estado">{e.estado || <span className="ui-muted">Sin estado</span>}</td>
            <td data-label="DNI">{e.coincideDni === null ? <span className="ui-muted">Sin DNI</span> : e.coincideDni ? <span className="ui-badge ui-badge--success">Coincide con la cuenta</span> : <span className="ui-badge ui-badge--error">No coincide</span>}</td>
          </tr>)}</tbody></table></div>}
      <p className="admin-footnote">El DNI no se muestra: solo se indica si coincide con el de la cuenta.</p>
      {m.revision && <>
        <h3 className="admin-subtitle">Revisión registrada</h3>
        <p>{m.revision.decision === 'APROBADA' ? 'Aprobada' : 'Rechazada'} el {fecha(m.revision.fecha)} por {m.revision.administrador}.{m.revision.motivo && <> {m.revision.decision === 'APROBADA' ? 'Observación' : 'Motivo'}: {m.revision.motivo}</>}</p>
      </>}
      {m.requiereRevision && !paso && m.revision && !reabrir && <div className="admin-ficha-actions">
        <span className="ui-muted admin-actions-note">Si cambió la información disponible, podés registrar una nueva decisión.</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setResultado(''); setReabrir(true) }}>Cambiar decisión</button>
      </div>}
      {m.requiereRevision && !paso && (!m.revision || reabrir) && <div className="admin-ficha-actions">
        <button type="button" className="btn btn-danger btn-sm" onClick={() => { setResultado(''); setError(''); setPaso('RECHAZAR') }}>Rechazar matrícula</button>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setResultado(''); setError(''); setPaso('APROBAR') }}>Aprobar matrícula</button>
      </div>}
      {!m.requiereRevision && <p className="admin-footnote">El padrón determina el resultado de esta matrícula; no admite revisión manual.</p>}
      {paso && <div className={`admin-confirm-box admin-confirm-box--${paso === 'APROBAR' ? 'ok' : 'error'}`} role="group" aria-label="Confirmar decisión">
        <p><strong>{paso === 'APROBAR' ? '¿Confirmás la aprobación de la matrícula?' : '¿Confirmás el rechazo de la matrícula?'}</strong></p>
        <p className="ui-muted">{paso === 'APROBAR'
          ? 'Se considerará validada mientras el padrón no informe un resultado definitivo. Si la cuenta cumple los demás requisitos, quedará activa.'
          : 'El profesional no podrá iniciar sesión ni aparecer en las búsquedas. La decisión queda registrada y puede revisarse nuevamente.'}</p>
        <label className="admin-field">{paso === 'APROBAR' ? 'Observación (opcional)' : 'Motivo del rechazo'}
          <textarea className="field w-full" rows={3} maxLength={500} required={paso === 'RECHAZAR'} value={motivo} onChange={e => setMotivo(e.target.value)}
            placeholder={paso === 'APROBAR' ? 'Ej.: se verificó el certificado del colegio.' : 'Ej.: el padrón registra a otra persona con esta matrícula.'} /></label>
        {error && <p role="alert" className="admin-alert admin-alert--error">{error}</p>}
        <div className="admin-confirm-actions">
          <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={() => { setPaso(''); setError('') }}>Cancelar</button>
          <button type="button" className={`btn ${paso === 'APROBAR' ? 'btn-primary' : 'btn-danger-solid'}`} disabled={ocupado} onClick={() => void confirmar()}>
            {ocupado ? 'Guardando…' : paso === 'APROBAR' ? 'Sí, aprobar' : 'Sí, rechazar'}</button>
        </div>
      </div>}
    </div>}
  </Modal>
}

export function AdminMatriculas() {
  const { search } = useLocation()
  const idUrl = new URLSearchParams(search).get('id')
  const [vista, setVista] = useState<string>('PENDIENTE_REVISION')
  const [texto, setTexto] = useState('')
  const [filtros, setFiltros] = useState({ q: '', pagina: 0 })
  const [seleccion, setSeleccion] = useState<number | null>(idUrl && /^[1-9]\d*$/.test(idUrl) ? Number(idUrl) : null)
  const lista = useConsulta<Listado<FilaAbogado>>(signal => adminService.abogados({ matricula: vista, q: filtros.q, pagina: filtros.pagina, tamano: 20 }, signal), [vista, filtros])
  return <>
    <div className="admin-section-head"><div><h2>Validación de matrículas profesionales</h2>
      <p className="ui-muted">Las matrículas se validan automáticamente contra el padrón. Acá se resuelven los casos que el padrón no puede determinar: registros contradictorios, incompletos o de otro colegio.</p></div></div>
    <div className="admin-tabs" role="tablist" aria-label="Estado de la matrícula">
      {VISTAS.map(([valor, label]) => <button key={valor} type="button" role="tab" aria-selected={vista === valor} className={vista === valor ? 'is-active' : ''}
        onClick={() => { setVista(valor); setFiltros({ ...filtros, pagina: 0 }) }}>{label}</button>)}
    </div>
    <form className="card admin-filters" role="search" onSubmit={e => { e.preventDefault(); setFiltros({ q: texto.trim(), pagina: 0 }) }}>
      <label className="admin-filters-search">Nombre, apellido o matrícula<input className="field w-full" maxLength={100} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Ej.: Ledesma o 10-1385" /></label>
      <div className="admin-filters-actions"><button type="submit" className="btn btn-primary"><Icon name="search" />Buscar</button></div>
    </form>
    {lista.cargando && <p role="status">Cargando matrículas…</p>}
    {lista.error && <ErrorConsulta mensaje={lista.error} reintentar={lista.recargar} />}
    {lista.datos && !lista.error && <>
      <p className="admin-count" role="status">{lista.datos.total} {lista.datos.total === 1 ? 'profesional' : 'profesionales'}</p>
      {!lista.datos.contenido.length ? <SinResultados>{vista === 'PENDIENTE_REVISION' ? 'No hay matrículas pendientes de revisión.' : 'No se encontraron profesionales para este filtro.'}</SinResultados> :
        <div className="admin-table-wrap"><table className="admin-table"><caption className="sr-only">Matrículas profesionales</caption>
          <thead><tr>{['Profesional', 'Matrícula', 'Estado de la matrícula', 'Cuenta', 'Registro', ''].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>{lista.datos.contenido.map(a => <tr key={a.id}>
            <td data-label="Profesional"><strong>{nombreCompleto(a)}</strong><br /><span className="ui-muted">{a.especialidades?.join(', ')}</span></td>
            <td data-label="Matrícula">{a.nroMatricula || '—'}</td>
            <td data-label="Estado de la matrícula"><EstadoBadge tipo="matricula" valor={a.estadoMatricula} /></td>
            <td data-label="Cuenta"><EstadoBadge tipo="cuenta" valor={a.estadoCuenta} /></td>
            <td data-label="Registro">{fechaCorta(a.fechaRegistro)}</td>
            <td><button type="button" className={`btn btn-sm ${a.estadoMatricula === 'PENDIENTE_REVISION' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSeleccion(a.id)}>
              {a.estadoMatricula === 'PENDIENTE_REVISION' ? 'Revisar' : 'Ver detalle'}<span className="sr-only"> la matrícula de {nombreCompleto(a)}</span></button></td>
          </tr>)}</tbody></table></div>}
      <Paginacion pagina={filtros.pagina} paginas={lista.datos.paginas} cambiar={pagina => setFiltros({ ...filtros, pagina })} />
    </>}
    {seleccion !== null && <RevisionMatricula id={seleccion} cerrar={() => { setSeleccion(null); lista.recargar() }} />}
  </>
}

/* ───────────────────────── 3.4.2.6 · Moderación de contenido ───────────────────────── */

type Valoracion = {
  id: number; puntuacion: number; comentario: string; creadaEn: string; actualizadaEn: string; oculta: boolean
  moderadaEn: string | null; moderadaPor: string | null; motivoModeracion: string | null; idAbogado: number; abogado: string; autor: string
}

function DetalleValoracion({ id, cerrar }: { id: number; cerrar: () => void }) {
  const detalle = useConsulta<Valoracion>(signal => adminService.valoracion(id, signal), [id])
  const [confirmando, setConfirmando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [resultado, setResultado] = useState('')
  const v = detalle.datos
  const accion = v?.oculta ? 'restaurar' : 'ocultar'
  async function confirmar() {
    if (!v || ocupado) return
    setOcupado(true); setError('')
    try {
      await adminService.moderar(v.id, accion, motivo, true)
      setResultado(accion === 'ocultar' ? 'La valoración quedó oculta: ya no se muestra en el perfil público ni cuenta en el promedio.' : 'La valoración volvió a publicarse.')
      setConfirmando(false); setMotivo(''); detalle.recargar()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar la moderación.') }
    finally { setOcupado(false) }
  }
  return <Modal title={v?.oculta ? 'Valoración oculta' : 'Valoración publicada'} onClose={() => { if (!ocupado) cerrar() }} wide>
    {detalle.cargando && !v && <p role="status">Cargando valoración…</p>}
    {detalle.error && <ErrorConsulta mensaje={detalle.error} reintentar={detalle.recargar} />}
    {v && <div className="admin-ficha">
      {resultado && <p role="status" className="admin-alert admin-alert--success">{resultado}</p>}
      <div className="admin-ficha-badges"><EstadoBadge tipo="moderacion" valor={v.oculta ? 'OCULTA' : 'VISIBLE'} /><Estrellas valor={v.puntuacion} /></div>
      <blockquote className="admin-quote">{v.comentario || <span className="ui-muted">Sin comentario: solo puntuación.</span>}</blockquote>
      <dl className="admin-dl">{([
        ['Profesional valorado', v.abogado || `Abogado #${v.idAbogado}`], ['Autor (nombre declarado)', v.autor || 'No informado'],
        ['Publicada', fecha(v.creadaEn)], ['Última edición', fecha(v.actualizadaEn)],
      ] as const).map(([k, val]) => <div key={k}><dt>{k}</dt><dd>{val}</dd></div>)}</dl>
      {v.moderadaEn && <p className="admin-footnote">{v.oculta ? 'Ocultada' : 'Restaurada'} el {fecha(v.moderadaEn)} por {v.moderadaPor}.{v.motivoModeracion && <> Motivo: {v.motivoModeracion}</>}</p>}
      <p className="admin-footnote">Los comentarios ya pasan un filtro automático al publicarse; esta revisión permite retirar contenido ofensivo, publicitario o con datos personales que el filtro no detectó.</p>
      {!confirmando ? <div className="admin-ficha-actions">
        <button type="button" className={`btn btn-sm ${accion === 'ocultar' ? 'btn-danger' : 'btn-primary'}`} onClick={() => { setResultado(''); setError(''); setConfirmando(true) }}>
          {accion === 'ocultar' ? 'Ocultar valoración' : 'Restaurar valoración'}</button>
      </div> : <div className={`admin-confirm-box admin-confirm-box--${accion === 'ocultar' ? 'error' : 'ok'}`} role="group" aria-label="Confirmar moderación">
        <p><strong>{accion === 'ocultar' ? '¿Confirmás ocultar esta valoración?' : '¿Confirmás volver a publicar esta valoración?'}</strong></p>
        <p className="ui-muted">{accion === 'ocultar' ? 'Dejará de mostrarse en el perfil público y no contará en el promedio del profesional. No se elimina: podés restaurarla.' : 'Volverá a mostrarse en el perfil público y a contar en el promedio.'}</p>
        {accion === 'ocultar' && <label className="admin-field">Motivo de la moderación<textarea className="field w-full" rows={3} maxLength={500} required value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej.: lenguaje ofensivo hacia el profesional." /></label>}
        {error && <p role="alert" className="admin-alert admin-alert--error">{error}</p>}
        <div className="admin-confirm-actions">
          <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={() => { setConfirmando(false); setError('') }}>Cancelar</button>
          <button type="button" className={`btn ${accion === 'ocultar' ? 'btn-danger-solid' : 'btn-primary'}`} disabled={ocupado} onClick={() => void confirmar()}>
            {ocupado ? 'Guardando…' : accion === 'ocultar' ? 'Sí, ocultar' : 'Sí, restaurar'}</button>
        </div>
      </div>}
    </div>}
  </Modal>
}

export function AdminModeracion() {
  const [texto, setTexto] = useState('')
  const [filtros, setFiltros] = useState({ q: '', estado: '', pagina: 0 })
  const [seleccion, setSeleccion] = useState<number | null>(null)
  const lista = useConsulta<Listado<Valoracion> & { ocultas: number }>(signal => adminService.valoraciones({ ...filtros, tamano: 20 }, signal), [filtros])
  return <>
    <div className="admin-section-head"><div><h2>Moderación de contenido</h2>
      <p className="ui-muted">Valoraciones y comentarios que los ciudadanos publican sobre los profesionales. Podés ocultar las que incumplan las normas de la plataforma.</p></div></div>
    <form className="card admin-filters" role="search" onSubmit={e => { e.preventDefault(); setFiltros({ ...filtros, q: texto.trim(), pagina: 0 }) }}>
      <label className="admin-filters-search">Profesional o texto del comentario<input className="field w-full" maxLength={100} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Ej.: estafa" /></label>
      <label>Estado<select className="field w-full" value={filtros.estado} onChange={e => setFiltros({ ...filtros, estado: e.target.value, pagina: 0 })}><option value="">Todas</option><option value="VISIBLE">Publicadas</option><option value="OCULTA">Ocultas</option></select></label>
      <div className="admin-filters-actions"><button type="submit" className="btn btn-primary"><Icon name="search" />Buscar</button></div>
    </form>
    {lista.cargando && <p role="status">Cargando valoraciones…</p>}
    {lista.error && <ErrorConsulta mensaje={lista.error} reintentar={lista.recargar} />}
    {lista.datos && !lista.error && <>
      <p className="admin-count" role="status">{lista.datos.total} {lista.datos.total === 1 ? 'valoración' : 'valoraciones'} · {lista.datos.ocultas} {lista.datos.ocultas === 1 ? 'oculta' : 'ocultas'} en total</p>
      {!lista.datos.contenido.length ? <SinResultados>No hay valoraciones para estos criterios.</SinResultados> :
        <div className="admin-table-wrap"><table className="admin-table"><caption className="sr-only">Valoraciones publicadas</caption>
          <thead><tr>{['Profesional', 'Puntuación', 'Comentario', 'Publicada', 'Estado', ''].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>{lista.datos.contenido.map(v => <tr key={v.id}>
            <td data-label="Profesional"><strong>{v.abogado}</strong></td>
            <td data-label="Puntuación"><Estrellas valor={v.puntuacion} /></td>
            <td data-label="Comentario" className="admin-comment-cell">{v.comentario ? (v.comentario.length > 110 ? `${v.comentario.slice(0, 110)}…` : v.comentario) : <span className="ui-muted">Sin comentario</span>}</td>
            <td data-label="Publicada">{fechaCorta(v.creadaEn)}</td>
            <td data-label="Estado"><EstadoBadge tipo="moderacion" valor={v.oculta ? 'OCULTA' : 'VISIBLE'} /></td>
            <td><button type="button" className="btn btn-secondary btn-sm" onClick={() => setSeleccion(v.id)}>Revisar<span className="sr-only"> la valoración sobre {v.abogado}</span></button></td>
          </tr>)}</tbody></table></div>}
      <Paginacion pagina={filtros.pagina} paginas={lista.datos.paginas} cambiar={pagina => setFiltros({ ...filtros, pagina })} />
    </>}
    {seleccion !== null && <DetalleValoracion id={seleccion} cerrar={() => { setSeleccion(null); lista.recargar() }} />}
  </>
}
