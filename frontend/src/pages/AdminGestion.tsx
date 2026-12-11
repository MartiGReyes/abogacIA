import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Icon, Modal } from '../product/UI'
import { adminService } from '../services/adminService.js'
import { ESTADOS_CUENTA, ErrorConsulta, EstadoBadge, Historial, Paginacion, SinResultados, etiqueta, nombreCompleto, useConsulta, type Movimiento, type Tipo } from './adminComun'

type Cuenta = { id: number; nombre: string | null; apellido: string | null; estadoCuenta: string }
type Listado = { contenido: Cuenta[]; total: number; paginas: number }
type Resumen = { matriculasAlmacenadas: number; filas: number; versiones: string[] }
type Importacion = { filas: number; matriculas: number; retiradas: number; versionArchivo: string }

/** US35/US36: suspender o rehabilitar con confirmación explícita. La autorización real la decide el backend. */
export function AccionCuenta({ tipo, cuenta, actualizado }: { tipo: Tipo; cuenta: Cuenta; actualizado: (mensaje: string) => void }) {
  const [confirmando, setConfirmando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const accion = cuenta.estadoCuenta === 'SUSPENDIDO' ? 'rehabilitar' : 'suspender'
  if (!['REGISTRADO', 'PENDIENTE', 'SUSPENDIDO'].includes(cuenta.estadoCuenta)) return <span className="ui-muted text-sm">Sin acciones para este estado</span>
  async function ejecutar() {
    if (ocupado) return
    setOcupado(true); setError('')
    try {
      const r = await adminService.cambiarCuenta(tipo, cuenta.id, accion, true)
      setConfirmando(false)
      actualizado(accion === 'suspender'
        ? `La cuenta de ${nombreCompleto(cuenta)} fue suspendida correctamente.`
        : `La cuenta de ${nombreCompleto(cuenta)} fue rehabilitada. Estado actual: ${etiqueta('cuenta', r.estadoCuenta)}.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar la operación.') }
    finally { setOcupado(false) }
  }
  return <>
    <button type="button" className={`btn btn-sm ${accion === 'suspender' ? 'btn-danger' : 'btn-primary'}`} onClick={() => { setError(''); setConfirmando(true) }}>
      {accion === 'suspender' ? 'Suspender' : 'Rehabilitar'}<span className="sr-only"> la cuenta de {nombreCompleto(cuenta)}</span></button>
    {confirmando && <Modal title={accion === 'suspender' ? 'Confirmar suspensión' : 'Confirmar rehabilitación'} onClose={() => { if (!ocupado) setConfirmando(false) }}>
      <div className="admin-confirm" role="group" aria-label="Confirmar cambio de cuenta">
        <p>¿Confirmás {accion} la cuenta de <strong>{nombreCompleto(cuenta)}</strong> ({tipo === 'abogados' ? 'abogado' : 'ciudadano'})?</p>
        <p className="ui-muted">{accion === 'suspender'
          ? 'El usuario no podrá iniciar sesión ni realizar operaciones, aunque ya tenga una sesión abierta. Sus datos se conservan y la cuenta puede rehabilitarse más adelante.'
          : 'El usuario podrá volver a iniciar sesión. Se vuelven a comprobar los requisitos de registro (y la matrícula, si es abogado); si falta alguno, la cuenta queda pendiente. No se modifica ningún dato.'}</p>
        <p className="admin-footnote">La operación queda registrada con la fecha y el administrador responsable.</p>
        {error && <p role="alert" className="admin-alert admin-alert--error">{error}</p>}
        <div className="admin-confirm-actions">
          <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={() => setConfirmando(false)}>Cancelar</button>
          <button type="button" className={`btn ${accion === 'suspender' ? 'btn-danger-solid' : 'btn-primary'}`} disabled={ocupado} onClick={() => void ejecutar()}>{ocupado ? 'Guardando…' : accion === 'suspender' ? 'Sí, suspender' : 'Sí, rehabilitar'}</button>
        </div>
      </div>
    </Modal>}
  </>
}

function HistorialCuenta({ tipo, cuenta, cerrar }: { tipo: Tipo; cuenta: Cuenta; cerrar: () => void }) {
  const historial = useConsulta<Movimiento[]>(signal => adminService.historial(tipo, cuenta.id, signal), [tipo, cuenta.id])
  return <Modal title={`Historial de ${nombreCompleto(cuenta)}`} onClose={cerrar}><Historial recurso={historial} /></Modal>
}

export function AdminUsuarios() {
  const { search } = useLocation()
  const estadoUrl = new URLSearchParams(search).get('estado') || ''
  const [tipo, setTipo] = useState<Tipo>('ciudadanos')
  const [texto, setTexto] = useState('')
  const [filtros, setFiltros] = useState({ q: '', estado: (ESTADOS_CUENTA as readonly string[]).includes(estadoUrl) ? estadoUrl : '', pagina: 0 })
  const [mensaje, setMensaje] = useState('')
  const [historial, setHistorial] = useState<Cuenta | null>(null)
  const lista = useConsulta<Listado>(signal => adminService[tipo]({ ...filtros, tamano: 20 }, signal), [tipo, filtros])
  return <>
    <div className="admin-section-head"><div><h2>Gestión de estados de las cuentas</h2><p className="ui-muted">Suspendé o rehabilitá la cuenta de un ciudadano o abogado. La suspensión es temporal y conserva todos sus datos.</p></div></div>
    <form className="card admin-filters" role="search" onSubmit={e => { e.preventDefault(); setMensaje(''); setFiltros({ ...filtros, q: texto.trim(), pagina: 0 }) }}>
      <label>Tipo de cuenta<select className="field w-full" value={tipo} onChange={e => { setTipo(e.target.value as Tipo); setTexto(''); setMensaje(''); setFiltros({ q: '', estado: filtros.estado, pagina: 0 }) }}><option value="ciudadanos">Ciudadanos</option><option value="abogados">Abogados</option></select></label>
      <label className="admin-filters-search">Nombre o apellido<input className="field w-full" maxLength={100} value={texto} onChange={e => setTexto(e.target.value)} /></label>
      <label>Estado de cuenta<select className="field w-full" value={filtros.estado} onChange={e => { setMensaje(''); setFiltros({ ...filtros, estado: e.target.value, pagina: 0 }) }}><option value="">Todos</option>{ESTADOS_CUENTA.map(v => <option key={v} value={v}>{etiqueta('cuenta', v)}</option>)}</select></label>
      <div className="admin-filters-actions"><button type="submit" className="btn btn-primary"><Icon name="search" />Buscar usuarios</button></div>
    </form>
    {mensaje && <p role="status" className="admin-alert admin-alert--success">{mensaje}</p>}
    {lista.cargando && <p role="status">Cargando usuarios…</p>}
    {lista.error && <ErrorConsulta mensaje={lista.error} reintentar={lista.recargar} />}
    {lista.datos && !lista.error && <>
      <p className="admin-count" role="status">{lista.datos.total} {lista.datos.total === 1 ? 'cuenta encontrada' : 'cuentas encontradas'}</p>
      {!lista.datos.contenido.length ? <SinResultados>No se encontraron usuarios para estos criterios.</SinResultados> : <div className="admin-table-wrap"><table className="admin-table"><caption className="sr-only">Gestión de cuentas de {tipo}</caption>
        <thead><tr>{['Usuario', 'Estado de cuenta', 'Acciones'].map(t => <th key={t} scope="col">{t}</th>)}</tr></thead>
        <tbody>{lista.datos.contenido.map(c => <tr key={`${tipo}-${c.id}`}>
          <td data-label="Usuario"><strong>{nombreCompleto(c)}</strong></td>
          <td data-label="Estado de cuenta"><EstadoBadge tipo="cuenta" valor={c.estadoCuenta} /></td>
          <td><div className="admin-row-actions"><AccionCuenta tipo={tipo} cuenta={c} actualizado={m => { setMensaje(m); lista.recargar() }} />
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setHistorial(c)}>Historial<span className="sr-only"> de {nombreCompleto(c)}</span></button></div></td>
        </tr>)}</tbody></table></div>}
      <Paginacion pagina={filtros.pagina} paginas={lista.datos.paginas} cambiar={pagina => setFiltros({ ...filtros, pagina })} etiqueta="Paginación de usuarios" />
    </>}
    {historial && <HistorialCuenta tipo={tipo} cuenta={historial} cerrar={() => setHistorial(null)} />}
  </>
}

export function AdminPadron() {
  const [archivo, setArchivo] = useState<File | null>(null)
  const [confirmacion, setConfirmacion] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [errorConsulta, setErrorConsulta] = useState('')
  const [resumen, setResumen] = useState<Resumen | null>(null)
  const [resultado, setResultado] = useState<Importacion | null>(null)
  const [revision, setRevision] = useState(0)
  function recargar() { setCargando(true); setErrorConsulta(''); setRevision(r => r + 1) }
  useEffect(() => {
    const controller = new AbortController()
    adminService.padron(controller.signal).then(datos => { if (!controller.signal.aborted) { setResumen(datos); setCargando(false) } })
      .catch(e => { if (!controller.signal.aborted) { setErrorConsulta(e.message); setCargando(false) } })
    return () => controller.abort()
  }, [revision])
  async function actualizar() {
    if (ocupado) return
    setOcupado(true); setError(''); setResultado(null)
    try { const datos = await adminService.actualizarPadron(archivo, confirmacion); setResultado(datos); setConfirmacion(false); recargar() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar el padrón.') }
    finally { setOcupado(false) }
  }
  return <><h2 className="text-xl font-semibold mb-3">Actualizar padrón profesional</h2>
    <p className="mb-4">Cargá un Excel .xlsx de hasta 8 MiB con el formato del padrón de Río Tercero: Hoja1, Hoja2, Hoja3, Hoja4 y Hoja5. No se admiten otros formatos de colegios.</p>
    <section className="card p-4 mb-5" aria-label="Estado del padrón">
      {cargando && <p role="status">Consultando padrón…</p>}{errorConsulta && <p role="alert">{errorConsulta}</p>}
      {!cargando && !errorConsulta && resumen && <><p>{resumen.filas} filas de evidencia actuales; {resumen.matriculasAlmacenadas} matrículas almacenadas, incluidas las retiradas.</p><p className="text-sm break-all">Versión del archivo: {resumen.versiones.join(', ') || 'Sin padrón cargado'}</p></>}
      <button type="button" className="btn btn-secondary btn-sm mt-3" disabled={ocupado} onClick={recargar}>Consultar estado actual</button>
    </section>
    <form className="card p-5 space-y-4" onSubmit={e => { e.preventDefault(); void actualizar() }}>
      <label className="block">Archivo del padrón<input className="field block w-full" type="file" accept=".xlsx" required disabled={ocupado} onChange={e => { setArchivo(e.target.files?.[0] || null); setConfirmacion(false); setError(''); setResultado(null) }} /></label>
      {archivo && <p>{archivo.name} · {(archivo.size / 1024 / 1024).toFixed(2)} MiB</p>}
      <p>El archivo se valida antes de reemplazar las evidencias. Las matrículas ausentes quedan inactivas y se conservan las referencias de las cuentas. La actualización se utilizará en registros, nuevos inicios de sesión y recomendaciones.</p>
      <label className="flex items-start gap-2"><input type="checkbox" checked={confirmacion} disabled={ocupado} onChange={e => setConfirmacion(e.target.checked)} required /><span>Confirmo que quiero reemplazar el padrón actual por este archivo.</span></label>
      <button type="submit" className="btn btn-primary" disabled={ocupado || !archivo || !confirmacion}>{ocupado ? 'Validando y actualizando…' : 'Actualizar padrón'}</button>
      {error && <p role="alert">{error}</p>}
      {resultado && <div role="status"><p>Padrón actualizado: {resultado.filas} filas, {resultado.matriculas} matrículas en el archivo y {resultado.retiradas} matrículas anteriores ausentes.</p><p className="text-xs break-all">Versión: {resultado.versionArchivo}</p></div>}
    </form>
  </>
}
