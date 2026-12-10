import { useState, type ReactNode } from 'react'
import { Link, NavLink, Navigate, useLocation } from 'react-router-dom'
import { Heading, Icon, Modal } from '../product/UI'
import { useSesion } from '../AuthContext'
import { adminService, puedeAdministrar } from '../services/adminService.js'
import { AccionCuenta } from './AdminGestion'
import {
  ESTADOS_CUENTA, ESTADOS_MATRICULA, RESULTADOS_IDENTIDAD, ErrorConsulta, EstadoBadge, Historial, Paginacion, SinResultados,
  etiqueta, fecha, fechaCorta, nombreCompleto, useConsulta, type Movimiento, type Recurso, type Tipo,
} from './adminComun'

type Indicadores = { total: number; porEstado: { estado: string; cantidad: number }[]; consultadoEn: string }
type Fila = { id: number; nombre: string | null; apellido: string | null; nroMatricula: string | null; especialidades: string[]; estadoCuenta: string; estadoIdentidad: string | null; estadoMatricula: string | null; matriculaVerificada: boolean | null; fechaRegistro: string | null }
type Listado<T> = { contenido: T[]; pagina: number; tamano: number; total: number; paginas: number }
type Detalle = Omit<Fila, 'fechaRegistro'> & { colegioProfesional: string | null; provincia: string | null; localidad: string | null; aniosExperiencia: number | null; correoConfirmado: boolean | null; fechaRegistro: string | null }
type Identidad = { id: number; estadoCuenta: string; estadoIdentidad: string; estadoSesion: string; inicio: string | null; ultimaConsulta: string | null; consentimientoFecha: string | null }
type Verificacion = { id: number; nombre: string | null; apellido: string | null; estadoCuenta: string; resultado: string; estadoSesion: string; inicio: string | null; ultimaConsulta: string | null }

export function AdminProtegido({ children, soloLectura = false }: { children: ReactNode; soloLectura?: boolean }) {
  const sesion = useSesion()
  if (!sesion) return <Navigate to="/admin/iniciar-sesion" replace />
  if (!puedeAdministrar(sesion)) return <div className="pt-24 px-6" role="alert">Acceso exclusivo para administradores.</div>
  return <div className="admin-workspace">
    <header className="admin-heading"><div><p className="eyebrow">abogacIA · Gestión de la plataforma</p><Heading level={1}>Administración</Heading><p className="ui-muted">Supervisá la actividad de la plataforma, las cuentas y sus verificaciones.</p></div><span className="admin-emblem" aria-hidden="true"><Icon name="shield" /></span></header>
    <nav aria-label="Administración" className="admin-navigation">
      <NavLink end to="/admin"><Icon name="chart" />Panel de control</NavLink>
      <NavLink to="/admin/abogados"><Icon name="briefcase" />Abogados registrados</NavLink>
      {!soloLectura && <NavLink to="/admin/usuarios"><Icon name="shield" />Suspender y rehabilitar</NavLink>}
      <NavLink to="/admin/identidad"><Icon name="check" />Verificación de identidad</NavLink>
      {!soloLectura && <NavLink to="/admin/padron"><Icon name="cases" />Padrón profesional</NavLink>}
    </nav>
    <section className="admin-content">{children}</section>
  </div>
}

/* ───────────────────────── US33 · Panel de control ───────────────────────── */

const cantidad = (datos: Indicadores | undefined, estado: string) => datos?.porEstado.find(c => c.estado === estado)?.cantidad ?? 0

function Kpi({ titulo, valor, detalle, tono = 'neutral' }: { titulo: string; valor: number | string; detalle?: string; tono?: 'neutral' | 'success' | 'warning' | 'error' }) {
  return <div className={`admin-kpi admin-kpi--${tono}`}><span className="admin-kpi-title">{titulo}</span><strong>{valor}</strong>{detalle && <span className="admin-kpi-detail">{detalle}</span>}</div>
}

function Distribucion({ titulo, recurso }: { titulo: string; recurso: Recurso<Indicadores> & { recargar: () => void } }) {
  const datos = recurso.datos
  return <section aria-label={`Indicadores de ${titulo.toLowerCase()}`} className="card admin-distribution">
    <header><h3>{titulo}</h3>{datos && <span className="ui-muted">{datos.total} cuentas en total</span>}</header>
    {recurso.cargando && !datos && <p role="status">Cargando indicadores…</p>}
    {recurso.error && <ErrorConsulta mensaje={`No se pudieron obtener los indicadores de ${titulo.toLowerCase()}. ${recurso.error}`} reintentar={recurso.recargar} />}
    {datos && !recurso.error && (datos.total === 0 ? <p className="ui-muted">Todavía no hay cuentas registradas.</p> :
      <ul className="admin-bars">{[...ESTADOS_CUENTA, ...datos.porEstado.map(c => c.estado).filter(e => !(ESTADOS_CUENTA as readonly string[]).includes(e))].map(estado => {
        const n = cantidad(datos, estado), pct = datos.total ? Math.round((n / datos.total) * 100) : 0
        return <li key={estado}><span className="admin-bars-label"><EstadoBadge tipo="cuenta" valor={estado} /></span>
          <span className="admin-bars-track" aria-hidden="true"><span className={`admin-bars-fill admin-bars-fill--${estado}`} style={{ width: `${pct}%` }} /></span>
          <span className="admin-bars-value">{n} <small>({pct}%)</small></span></li>
      })}</ul>)}
  </section>
}

export function AdminPanel() {
  const ciudadanos = useConsulta<Indicadores>(signal => adminService.indicadores('ciudadanos', signal), [])
  const abogados = useConsulta<Indicadores>(signal => adminService.indicadores('abogados', signal), [])
  const ambos = [ciudadanos.datos, abogados.datos]
  const suma = (estado: string) => ambos.reduce((t, d) => t + cantidad(d, estado), 0)
  const listo = ciudadanos.datos && abogados.datos
  const consultado = [ciudadanos.datos?.consultadoEn, abogados.datos?.consultadoEn].filter(Boolean).sort().pop()
  const valor = (n: number) => listo ? n : '—'
  return <>
    <div className="admin-section-head"><div><h2>Panel de control</h2><p className="ui-muted">Resumen de las cuentas de la plataforma según los datos almacenados al momento de la consulta.</p></div>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => { ciudadanos.recargar(); abogados.recargar() }} disabled={ciudadanos.cargando || abogados.cargando}>Actualizar datos</button></div>
    <div className="admin-kpis" aria-label="Resumen general">
      <Kpi titulo="Ciudadanos registrados" valor={ciudadanos.datos ? ciudadanos.datos.total : '—'} />
      <Kpi titulo="Abogados registrados" valor={abogados.datos ? abogados.datos.total : '—'} />
      <Kpi titulo="Cuentas activas" valor={valor(suma('REGISTRADO'))} tono="success" detalle="Ciudadanos y abogados" />
      <Kpi titulo="Pendientes" valor={valor(suma('PENDIENTE'))} tono="warning" detalle="Registro sin completar" />
      <Kpi titulo="Suspendidas" valor={valor(suma('SUSPENDIDO'))} tono="error" detalle="Acceso bloqueado" />
      <Kpi titulo="Dadas de baja" valor={valor(suma('BAJA'))} detalle="Bajas voluntarias" />
    </div>
    <div className="admin-grid-2"><Distribucion titulo="Ciudadanos" recurso={ciudadanos} /><Distribucion titulo="Abogados" recurso={abogados} /></div>
    <p className="admin-footnote">{consultado ? `Datos consultados el ${fecha(consultado)}.` : ' '} Cada servicio informa sus cuentas por separado; si uno falla, el otro se sigue mostrando.</p>
    <div className="admin-shortcuts"><Link className="btn btn-secondary btn-sm" to="/admin/abogados">Ver abogados registrados</Link><Link className="btn btn-secondary btn-sm" to="/admin/usuarios?estado=SUSPENDIDO">Ver cuentas suspendidas</Link><Link className="btn btn-secondary btn-sm" to="/admin/identidad?resultado=PENDIENTE">Verificaciones pendientes</Link></div>
  </>
}

/* ───────────────────────── US34 · Abogados registrados ───────────────────────── */

function FichaAbogado({ id, cerrar, soloLectura }: { id: number; cerrar: () => void; soloLectura: boolean }) {
  const detalle = useConsulta<Detalle>(signal => adminService.detalleAbogado(id, signal), [id])
  const historial = useConsulta<Movimiento[]>(signal => adminService.historial('abogados', id, signal), [id])
  const [mensaje, setMensaje] = useState('')
  const d = detalle.datos
  return <Modal title={d ? `Ficha de ${nombreCompleto(d)}` : 'Ficha del abogado'} onClose={cerrar} wide>
    {detalle.cargando && !d && <p role="status">Cargando ficha…</p>}
    {detalle.error && <ErrorConsulta mensaje={detalle.error} reintentar={detalle.recargar} />}
    {d && <div className="admin-ficha">
      <div className="admin-ficha-badges"><EstadoBadge tipo="cuenta" valor={d.estadoCuenta} /><span>Identidad: <EstadoBadge tipo="identidad" valor={d.estadoIdentidad} /></span><span>Matrícula: <EstadoBadge tipo="matricula" valor={d.estadoMatricula} /></span></div>
      <dl className="admin-dl">{([
        ['Nombre', d.nombre || 'No registrado'], ['Apellido', d.apellido || 'No registrado'],
        ['Matrícula profesional', d.nroMatricula || 'No registrada'], ['Colegio', d.colegioProfesional || 'No registrado'],
        ['Especialidades', d.especialidades.length ? d.especialidades.join(', ') : 'No registradas'],
        ['Años de experiencia', d.aniosExperiencia ?? 'No informado'],
        ['Localidad', [d.localidad, d.provincia].filter(Boolean).join(', ') || 'No registrada'],
        ['Sello de matrícula', d.matriculaVerificada ? 'Verificada en el padrón' : 'Sin verificar'],
        ['Correo confirmado', d.correoConfirmado ? 'Sí' : 'No'], ['Fecha de registro', fechaCorta(d.fechaRegistro)],
      ] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p className="admin-footnote">Por seguridad no se muestran DNI, correo, teléfono, contraseñas, credenciales ni datos biométricos.</p>
      <h3 className="admin-subtitle">Historial administrativo</h3>
      <Historial recurso={historial} />
      {mensaje && <p role="status" className="admin-alert admin-alert--success">{mensaje}</p>}
      <div className="admin-ficha-actions">
        <Link className="btn btn-secondary btn-sm" to={`/admin/identidad?tipo=abogados&id=${d.id}`} onClick={cerrar}>Ver verificación de identidad</Link>
        {!soloLectura && <AccionCuenta tipo="abogados" cuenta={d} actualizado={r => { setMensaje(r); detalle.recargar(); historial.recargar() }} />}
      </div>
    </div>}
  </Modal>
}

export function AdminAbogados({ soloLectura = false }: { soloLectura?: boolean }) {
  const vacios = { q: '', estado: '', identidad: '', matricula: '', tamano: 20 }
  const [formulario, setFormulario] = useState(vacios)
  const [filtros, setFiltros] = useState({ ...vacios, pagina: 0 })
  const [seleccion, setSeleccion] = useState<number | null>(null)
  const lista = useConsulta<Listado<Fila>>(signal => adminService.abogados(filtros, signal), [filtros])
  return <>
    <div className="admin-section-head"><div><h2>Abogados registrados</h2><p className="ui-muted">Buscá por nombre, apellido o número de matrícula y filtrá por el estado de la cuenta.</p></div></div>
    <form className="card admin-filters" role="search" onSubmit={e => { e.preventDefault(); setFiltros({ ...formulario, pagina: 0 }) }}>
      <label className="admin-filters-search">Nombre, apellido o matrícula<input className="field w-full" maxLength={100} placeholder="Ej.: Pérez o 10-1234" value={formulario.q} onChange={e => setFormulario({ ...formulario, q: e.target.value })} /></label>
      {([['estado', 'Estado de cuenta', 'cuenta', ESTADOS_CUENTA], ['identidad', 'Identidad', 'identidad', RESULTADOS_IDENTIDAD], ['matricula', 'Matrícula', 'matricula', ESTADOS_MATRICULA]] as const)
        .map(([campo, label, tipo, valores]) => <label key={campo}>{label}<select className="field w-full" value={formulario[campo]} onChange={e => setFormulario({ ...formulario, [campo]: e.target.value })}>
          <option value="">Todos</option>{valores.map(v => <option key={v} value={v}>{etiqueta(tipo, v)}</option>)}</select></label>)}
      <label>Resultados por página<select className="field w-full" value={formulario.tamano} onChange={e => setFormulario({ ...formulario, tamano: Number(e.target.value) })}>{[10, 20, 50].map(n => <option key={n}>{n}</option>)}</select></label>
      <div className="admin-filters-actions"><button className="btn btn-primary" type="submit"><Icon name="search" />Buscar</button><button className="btn btn-secondary" type="button" onClick={() => { setFormulario(vacios); setFiltros({ ...vacios, pagina: 0 }) }}>Limpiar</button></div>
    </form>
    {lista.cargando && <p role="status">Cargando abogados…</p>}
    {lista.error && <ErrorConsulta mensaje={lista.error} reintentar={lista.recargar} />}
    {lista.datos && !lista.error && <>
      <p className="admin-count" role="status">{lista.datos.total} {lista.datos.total === 1 ? 'abogado encontrado' : 'abogados encontrados'}</p>
      {!lista.datos.contenido.length ? <SinResultados>No se encontraron abogados que coincidan con los criterios ingresados.</SinResultados> : <div className="admin-table-wrap"><table className="admin-table"><caption className="sr-only">Abogados registrados</caption>
        <thead><tr>{['Abogado', 'Matrícula', 'Especialidades', 'Cuenta', 'Identidad', 'Registro', ''].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{lista.datos.contenido.map(a => <tr key={a.id}>
          <td data-label="Abogado"><strong>{nombreCompleto(a)}</strong></td>
          <td data-label="Matrícula">{a.nroMatricula || '—'}<br /><EstadoBadge tipo="matricula" valor={a.estadoMatricula} /></td>
          <td data-label="Especialidades">{a.especialidades?.length ? a.especialidades.join(', ') : <span className="ui-muted">No registradas</span>}</td>
          <td data-label="Cuenta"><EstadoBadge tipo="cuenta" valor={a.estadoCuenta} /></td>
          <td data-label="Identidad"><EstadoBadge tipo="identidad" valor={a.estadoIdentidad} /></td>
          <td data-label="Registro">{fechaCorta(a.fechaRegistro)}</td>
          <td><button type="button" className="btn btn-secondary btn-sm" onClick={() => setSeleccion(a.id)}>Ver ficha<span className="sr-only"> de {nombreCompleto(a)}</span></button></td>
        </tr>)}</tbody></table></div>}
      <Paginacion pagina={filtros.pagina} paginas={lista.datos.paginas} cambiar={pagina => setFiltros({ ...filtros, pagina })} />
    </>}
    {seleccion !== null && <FichaAbogado id={seleccion} soloLectura={soloLectura} cerrar={() => { setSeleccion(null); lista.recargar() }} />}
  </>
}

/* ───────────────────────── US37 · Verificación de identidad ───────────────────────── */

function DetalleIdentidad({ tipo, id, nombre, cerrar }: { tipo: Tipo; id: number; nombre: string; cerrar: () => void }) {
  const detalle = useConsulta<Identidad>(signal => adminService.identidad(tipo, id, signal), [tipo, id])
  const d = detalle.datos
  // Igual que el listado: sin resultado definitivo de Didit se informa como pendiente.
  const pendiente = !!d && (d.estadoIdentidad === 'PENDIENTE' || d.estadoIdentidad === 'SIN_RESULTADO')
  return <Modal title={`Verificación de ${nombre}`} onClose={cerrar}>
    {detalle.cargando && !d && <p role="status">Consultando resultado…</p>}
    {detalle.error && <ErrorConsulta mensaje={detalle.error === 'Cuenta no encontrada.' ? 'No se encontró información de verificación para esta cuenta.' : detalle.error} reintentar={detalle.recargar} />}
    {d && <>
      <dl className="admin-dl admin-dl--single">{([
        ['Tipo de usuario', tipo === 'abogados' ? 'Abogado' : 'Ciudadano'],
        ['Resultado informado por Didit', <EstadoBadge key="r" tipo="identidad" valor={pendiente ? 'PENDIENTE' : d.estadoIdentidad} />],
        ['Estado de la sesión', <EstadoBadge key="s" tipo="sesion" valor={d.estadoSesion} />],
        ['Estado de la cuenta', <EstadoBadge key="c" tipo="cuenta" valor={d.estadoCuenta} />],
        ['Inicio de la verificación', fecha(d.inicio)], ['Última actualización del proveedor', fecha(d.ultimaConsulta)],
        ['Consentimiento registrado', fecha(d.consentimientoFecha)],
      ] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {pendiente && <p className="admin-alert admin-alert--warning">La verificación todavía no tiene un resultado definitivo.</p>}
      <p className="admin-footnote">Resultado oficial recibido desde Didit; no puede modificarse manualmente. No se muestran imágenes de documentos ni datos biométricos.</p>
    </>}
  </Modal>
}

export function AdminIdentidad() {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  const tipoInicial: Tipo = params.get('tipo') === 'abogados' ? 'abogados' : 'ciudadanos'
  const resultadoInicial = (RESULTADOS_IDENTIDAD as readonly string[]).includes(params.get('resultado') || '') ? params.get('resultado')! : ''
  const idInicial = /^[1-9]\d*$/.test(params.get('id') || '') ? Number(params.get('id')) : null
  return <Verificaciones key={search} tipoInicial={tipoInicial} resultadoInicial={resultadoInicial} idInicial={idInicial} />
}

function Verificaciones({ tipoInicial, resultadoInicial, idInicial }: { tipoInicial: Tipo; resultadoInicial: string; idInicial: number | null }) {
  const [texto, setTexto] = useState('')
  const [filtros, setFiltros] = useState({ tipo: tipoInicial, q: '', resultado: resultadoInicial, pagina: 0 })
  const [seleccion, setSeleccion] = useState<{ id: number; nombre: string } | null>(idInicial ? { id: idInicial, nombre: `cuenta #${idInicial}` } : null)
  const lista = useConsulta<Listado<Verificacion>>(signal => adminService.verificaciones(filtros.tipo, { q: filtros.q, resultado: filtros.resultado, pagina: filtros.pagina, tamano: 20 }, signal), [filtros])
  return <>
    <div className="admin-section-head"><div><h2>Verificación de identidad</h2><p className="ui-muted">Resultados de las verificaciones realizadas con Didit. Esta consulta no inicia verificaciones ni modifica resultados.</p></div></div>
    <form className="card admin-filters" role="search" onSubmit={e => { e.preventDefault(); setFiltros({ ...filtros, q: texto.trim(), pagina: 0 }) }}>
      <label>Tipo de usuario<select className="field w-full" value={filtros.tipo} onChange={e => { setSeleccion(null); setFiltros({ ...filtros, tipo: e.target.value as Tipo, pagina: 0 }) }}><option value="ciudadanos">Ciudadanos</option><option value="abogados">Abogados</option></select></label>
      <label className="admin-filters-search">Nombre o apellido<input className="field w-full" maxLength={100} value={texto} onChange={e => setTexto(e.target.value)} /></label>
      <label>Resultado<select className="field w-full" value={filtros.resultado} onChange={e => setFiltros({ ...filtros, resultado: e.target.value, pagina: 0 })}><option value="">Todos</option>{RESULTADOS_IDENTIDAD.map(r => <option key={r} value={r}>{etiqueta('identidad', r)}</option>)}</select></label>
      <div className="admin-filters-actions"><button className="btn btn-primary" type="submit"><Icon name="search" />Buscar verificaciones</button></div>
    </form>
    {lista.cargando && <p role="status">Buscando verificaciones…</p>}
    {lista.error && <ErrorConsulta mensaje={lista.error} reintentar={lista.recargar} />}
    {lista.datos && !lista.error && <>
      <p className="admin-count" role="status">{lista.datos.total} {lista.datos.total === 1 ? 'verificación' : 'verificaciones'}</p>
      {!lista.datos.contenido.length ? <SinResultados>No se encontraron verificaciones para esta búsqueda.</SinResultados> : <div className="admin-table-wrap"><table className="admin-table"><caption className="sr-only">Verificaciones de identidad de {filtros.tipo}</caption>
        <thead><tr>{['Usuario', 'Resultado', 'Estado en Didit', 'Inicio', 'Última actualización', ''].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{lista.datos.contenido.map(v => <tr key={v.id}>
          <td data-label="Usuario"><strong>{nombreCompleto(v)}</strong><br /><EstadoBadge tipo="cuenta" valor={v.estadoCuenta} /></td>
          <td data-label="Resultado"><EstadoBadge tipo="identidad" valor={v.resultado} /></td>
          <td data-label="Estado en Didit">{etiqueta('sesion', v.estadoSesion)}</td>
          <td data-label="Inicio">{fecha(v.inicio)}</td>
          <td data-label="Última actualización">{fecha(v.ultimaConsulta)}</td>
          <td><button type="button" className="btn btn-secondary btn-sm" onClick={() => setSeleccion({ id: v.id, nombre: nombreCompleto(v) })}>Ver detalle<span className="sr-only"> de {nombreCompleto(v)}</span></button></td>
        </tr>)}</tbody></table></div>}
      <Paginacion pagina={filtros.pagina} paginas={lista.datos.paginas} cambiar={pagina => setFiltros({ ...filtros, pagina })} />
    </>}
    {seleccion && <DetalleIdentidad tipo={filtros.tipo} id={seleccion.id} nombre={seleccion.nombre} cerrar={() => setSeleccion(null)} />}
  </>
}
