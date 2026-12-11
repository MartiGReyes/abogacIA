import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { cerrarSesion } from '../services/authService'
import { Heading, Icon, Modal } from '../product/UI'
import { useSesion } from '../AuthContext'
import { adminService, puedeAdministrar } from '../services/adminService.js'
import { AccionCuenta } from './AdminGestion'
import {
  ESTADOS_CUENTA, ESTADOS_MATRICULA, RESULTADOS_IDENTIDAD, ErrorConsulta, EstadoBadge, Historial, Paginacion, SinResultados,
  RESULTADOS_CIUDADANO, RegistroSinTerminar, datosSesion, etiqueta, fecha, fechaCorta, nombreCompleto, useConsulta, type Movimiento, type Recurso, type Tipo,
} from './adminComun'

type Indicadores = { total: number; porEstado: { estado: string; cantidad: number }[]; consultadoEn: string; sinTerminar?: number }
type Fila = { id: number; nombre: string | null; apellido: string | null; nroMatricula: string | null; especialidades: string[]; registroCompleto?: boolean; estadoCuenta: string; estadoIdentidad: string | null; estadoMatricula: string | null; matriculaVerificada: boolean | null; fechaRegistro: string | null }
type Listado<T> = { contenido: T[]; pagina: number; tamano: number; total: number; paginas: number }
type Detalle = Omit<Fila, 'fechaRegistro'> & { colegioProfesional: string | null; provincia: string | null; localidad: string | null; aniosExperiencia: number | null; correoConfirmado: boolean | null; fechaRegistro: string | null }
type Identidad = { id: number; estadoCuenta: string; estadoIdentidad: string; estadoSesion: string; inicio: string | null; ultimaConsulta: string | null; consentimientoFecha: string | null }
type Verificacion = { id: number; nombre: string | null; apellido: string | null; estadoCuenta: string; resultado: string; estadoSesion: string; inicio: string | null; ultimaConsulta: string | null }

/* ───────────────────────── 3.4.2.7 / 3.4.2.8 · Menú del administrador ───────────────────────── */

type SesionAdmin = { token?: string; rol?: string; expiresAt: number } | null

function MenuAdmin() {
  const sesion = useSesion() as SesionAdmin
  const navigate = useNavigate()
  const [abierto, setAbierto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const { correo } = datosSesion(sesion?.token)
  const nombre = correo || 'Administrador'
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (!raiz.current?.contains(e.target as Node)) setAbierto(false) }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('mousedown', fuera); document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', tecla) }
  }, [abierto])
  return <div className="admin-user" ref={raiz}>
    <button type="button" className="admin-user-trigger" aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto(a => !a)}>
      <span className="admin-avatar" aria-hidden="true">{nombre.charAt(0).toUpperCase()}</span>
      <span className="admin-user-name"><strong>{nombre}</strong><small>Administrador</small></span>
      <span className={`admin-user-chevron ${abierto ? 'is-open' : ''}`} aria-hidden="true"><Icon name="down" /></span>
    </button>
    {abierto && <div className="admin-user-menu" role="menu" aria-label="Cuenta del administrador">
      <div className="admin-user-menu-head"><strong>{nombre}</strong><span className="ui-muted">Sesión de administrador</span></div>
      <Link role="menuitem" to="/admin/perfil" onClick={() => setAbierto(false)}>Mi perfil</Link>
      <button role="menuitem" type="button" className="admin-user-logout" onClick={() => { setAbierto(false); cerrarSesion(); navigate('/admin/iniciar-sesion', { replace: true }) }}>Cerrar sesión</button>
    </div>}
  </div>
}

/** Sesión válida pero sin rol ADMIN (por ejemplo, un ciudadano con sesión abierta en el sitio). */
function AccesoDenegado({ rol }: { rol?: string }) {
  const navigate = useNavigate()
  const cuenta = rol === 'ABOGADO' ? 'abogado' : rol === 'CIUDADANO' ? 'ciudadano' : 'otra cuenta'
  return <div className="admin-denied">
    <section className="admin-denied-card" role="alert">
      <span className="admin-denied-icon" aria-hidden="true"><Icon name="shield" /></span>
      <h1>Acceso exclusivo para administradores.</h1>
      <p>Tenés una sesión abierta como <strong>{cuenta}</strong>. Para entrar al panel, cerrá esta sesión e ingresá con la cuenta de administrador.</p>
      <div className="admin-denied-actions">
        <button type="button" className="btn btn-primary" onClick={() => { cerrarSesion(); navigate('/admin/iniciar-sesion', { replace: true }) }}>Cerrar sesión e ingresar como administrador</button>
        <a className="btn btn-secondary" href={import.meta.env.VITE_PUBLIC_APP_URL || 'http://localhost:5173/'}>Volver al sitio</a>
      </div>
    </section>
  </div>
}

export function AdminProtegido({ children, soloLectura = false }: { children: ReactNode; soloLectura?: boolean }) {
  const sesion = useSesion()
  if (!sesion) return <Navigate to="/admin/iniciar-sesion" replace />
  if (!puedeAdministrar(sesion)) return <AccesoDenegado rol={(sesion as SesionAdmin)?.rol} />
  return <div className="admin-workspace">
    <header className="admin-heading"><div><p className="eyebrow">abogacIA · Gestión de la plataforma</p><Heading level={1}>Administración</Heading><p className="ui-muted">Supervisá la actividad de la plataforma, las cuentas y sus verificaciones.</p></div><MenuAdmin /></header>
    <nav aria-label="Administración" className="admin-navigation">
      <NavLink end to="/admin"><Icon name="chart" />Panel de control</NavLink>
      <NavLink to="/admin/ciudadanos"><Icon name="globe" />Ciudadanos</NavLink>
      <NavLink to="/admin/abogados"><Icon name="briefcase" />Abogados</NavLink>
      {!soloLectura && <NavLink to="/admin/matriculas"><Icon name="scale" />Matrículas</NavLink>}
      {!soloLectura && <NavLink to="/admin/usuarios"><Icon name="shield" />Estados de cuenta</NavLink>}
      <NavLink to="/admin/identidad"><Icon name="check" />Identidad</NavLink>
      {!soloLectura && <NavLink to="/admin/moderacion"><Icon name="star" />Moderación</NavLink>}
      {!soloLectura && <NavLink to="/admin/padron"><Icon name="cases" />Padrón</NavLink>}
    </nav>
    <section className="admin-content">{children}</section>
  </div>
}

/* ───────────────────────── 3.4.2.7 · Perfil del administrador ───────────────────────── */

export function AdminPerfil() {
  const sesion = useSesion() as SesionAdmin
  const datos = datosSesion(sesion?.token)
  const [ahora] = useState(() => Date.now())
  const restante = sesion ? Math.max(0, Math.round((sesion.expiresAt - ahora) / 60000)) : 0
  return <>
    <div className="admin-section-head"><div><h2>Mi perfil</h2><p className="ui-muted">Datos de la cuenta de administrador con la que iniciaste sesión.</p></div></div>
    <div className="admin-profile">
      <section className="card admin-profile-card" aria-label="Datos de la cuenta">
        <div className="admin-profile-id"><span className="admin-avatar admin-avatar--lg" aria-hidden="true">{(datos.correo || 'A').charAt(0).toUpperCase()}</span>
          <div><h3>{datos.correo || 'Administrador'}</h3><span className="ui-badge ui-badge--success">Administrador</span></div></div>
        <dl className="admin-dl">{([
          ['Correo electrónico', datos.correo || 'No informado por el servidor'], ['Rol', 'Administrador de la plataforma'],
          ['Inicio de sesión', fecha(datos.emitido)], ['La sesión vence', `${fecha(datos.vence)} (en ${restante} min)`],
        ] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
      <section className="card admin-profile-card" aria-label="Modificación de datos">
        <h3>Modificación de datos</h3>
        <p>Por seguridad, el correo y la contraseña del administrador no se editan desde el panel: se definen en la configuración del servidor de autenticación. Así, una sesión abierta en un equipo ajeno no permite apropiarse de la cuenta.</p>
        <ol className="admin-steps">
          <li>Generar el hash BCrypt de la nueva contraseña.</li>
          <li>Actualizar <code>ADMIN_MAIL</code> y <code>ADMIN_PASSWORD_HASH</code> en la configuración del servidor.</li>
          <li>Reiniciar el servicio de autenticación. Las sesiones abiertas vencen solas.</li>
        </ol>
        <p className="admin-footnote">El procedimiento completo está en la guía de autenticación del proyecto (docs/AUTENTICACION.md).</p>
      </section>
    </div>
  </>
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

/** Contadores de tareas pendientes; cada uno se consulta y falla por separado. */
function Pendiente({ titulo, detalle, destino, accion, consultar }: { titulo: string; detalle: string; destino: string; accion: string; consultar: (s: AbortSignal) => Promise<number> }) {
  const r = useConsulta<number>(consultar, [])
  return <div className="admin-attention-item">
    <div><span className="admin-attention-count">{r.error ? '!' : r.datos ?? '…'}</span>
      <div><strong>{titulo}</strong><span className="ui-muted">{r.error ? 'No se pudo consultar.' : detalle}</span></div></div>
    <Link className="btn btn-secondary btn-sm" to={destino}>{accion}</Link>
  </div>
}

function Atencion() {
  const total = (p: Promise<{ total: number }>) => p.then(d => d.total)
  return <section className="admin-attention" aria-label="Requiere atención">
    <h3>Requiere atención</h3>
    <div className="admin-attention-grid">
      <Pendiente titulo="Matrículas por revisar" detalle="El padrón no permite resolverlas automáticamente." destino="/admin/matriculas" accion="Revisar matrículas"
        consultar={s => total(adminService.abogados({ matricula: 'PENDIENTE_REVISION', tamano: 1 }, s))} />
      <Pendiente titulo="Verificaciones de identidad pendientes" detalle="Ciudadanos y abogados sin resultado definitivo de Didit." destino="/admin/identidad?resultado=PENDIENTE" accion="Ver verificaciones"
        consultar={s => Promise.all([total(adminService.verificaciones('ciudadanos', { resultado: 'PENDIENTE', tamano: 1 }, s)), total(adminService.verificaciones('abogados', { resultado: 'PENDIENTE', tamano: 1 }, s))]).then(([a, b]) => a + b)} />
      <Pendiente titulo="Cuentas suspendidas" detalle="Pueden rehabilitarse desde Estados de cuenta." destino="/admin/usuarios?estado=SUSPENDIDO" accion="Ver suspendidas"
        consultar={s => Promise.all([total(adminService.ciudadanos({ estado: 'SUSPENDIDO', tamano: 1 }, s)), total(adminService.abogados({ estado: 'SUSPENDIDO', tamano: 1 }, s))]).then(([a, b]) => a + b)} />
      <Pendiente titulo="Valoraciones publicadas" detalle="Revisá los comentarios de los ciudadanos." destino="/admin/moderacion" accion="Moderar contenido"
        consultar={s => total(adminService.valoraciones({ estado: 'VISIBLE', tamano: 1 }, s))} />
    </div>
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
      <Kpi titulo="Abogados registrados" valor={abogados.datos ? abogados.datos.total : '—'}
        detalle={abogados.datos?.sinTerminar ? `+ ${abogados.datos.sinTerminar} ${abogados.datos.sinTerminar === 1 ? 'registro sin terminar' : 'registros sin terminar'}` : undefined} />
      <Kpi titulo="Cuentas activas" valor={valor(suma('REGISTRADO'))} tono="success" detalle="Ciudadanos y abogados" />
      <Kpi titulo="Pendientes" valor={valor(suma('PENDIENTE'))} tono="warning" detalle="Registro sin completar" />
      <Kpi titulo="Suspendidas" valor={valor(suma('SUSPENDIDO'))} tono="error" detalle="Acceso bloqueado" />
      <Kpi titulo="Dadas de baja" valor={valor(suma('BAJA'))} detalle="Bajas voluntarias" />
    </div>
    <div className="admin-grid-2"><Distribucion titulo="Ciudadanos" recurso={ciudadanos} /><Distribucion titulo="Abogados" recurso={abogados} /></div>
    <p className="admin-footnote">{consultado ? `Datos consultados el ${fecha(consultado)}.` : ' '} Cada servicio informa sus cuentas por separado; si uno falla, el otro se sigue mostrando.</p>
    <Atencion />
  </>
}

/* ───────────────────────── 3.4.2.2 · Gestión de ciudadanos ───────────────────────── */

type Ciudadano = { id: number; nombre: string | null; apellido: string | null; estadoCuenta: string; estadoIdentidad: string | null }
type CiudadanoDetalle = Ciudadano & { correoConfirmado: boolean; estadoSesion: string; inicioVerificacion: string | null; ultimaConsulta: string | null }

function FichaCiudadano({ id, cerrar, soloLectura }: { id: number; cerrar: () => void; soloLectura: boolean }) {
  const detalle = useConsulta<CiudadanoDetalle>(signal => adminService.detalleCiudadano(id, signal), [id])
  const historial = useConsulta<Movimiento[]>(signal => adminService.historial('ciudadanos', id, signal), [id])
  const [mensaje, setMensaje] = useState('')
  const d = detalle.datos
  return <Modal title={d ? `Ficha de ${nombreCompleto(d)}` : 'Ficha del ciudadano'} onClose={cerrar} wide>
    {detalle.cargando && !d && <p role="status">Cargando ficha…</p>}
    {detalle.error && <ErrorConsulta mensaje={detalle.error} reintentar={detalle.recargar} />}
    {d && <div className="admin-ficha">
      <div className="admin-ficha-badges"><EstadoBadge tipo="cuenta" valor={d.estadoCuenta} /><span>Identidad: <EstadoBadge tipo="identidad" valor={d.estadoIdentidad} /></span></div>
      <dl className="admin-dl">{([
        ['Nombre', d.nombre || 'No registrado'], ['Apellido', d.apellido || 'No registrado'],
        ['Correo confirmado', d.correoConfirmado ? 'Sí' : 'No'], ['Estado de la cuenta', etiqueta('cuenta', d.estadoCuenta)],
        ['Verificación en Didit', etiqueta('sesion', d.estadoSesion)], ['Inicio de la verificación', fecha(d.inicioVerificacion)],
        ['Última actualización del proveedor', fecha(d.ultimaConsulta)],
      ] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p className="admin-footnote">Por seguridad no se muestran DNI, correo, teléfono, domicilio, fecha de nacimiento, contraseñas ni datos biométricos.</p>
      <h3 className="admin-subtitle">Historial administrativo</h3>
      <Historial recurso={historial} />
      {mensaje && <p role="status" className="admin-alert admin-alert--success">{mensaje}</p>}
      <div className="admin-ficha-actions">
        <Link className="btn btn-secondary btn-sm" to={`/admin/identidad?tipo=ciudadanos&id=${d.id}`} onClick={cerrar}>Ver verificación de identidad</Link>
        {!soloLectura && <AccionCuenta tipo="ciudadanos" cuenta={d} actualizado={r => { setMensaje(r); detalle.recargar(); historial.recargar() }} />}
      </div>
    </div>}
  </Modal>
}

export function AdminCiudadanos({ soloLectura = false }: { soloLectura?: boolean }) {
  const vacios = { q: '', estado: '', identidad: '', tamano: 20 }
  const [formulario, setFormulario] = useState(vacios)
  const [filtros, setFiltros] = useState({ ...vacios, pagina: 0 })
  const [seleccion, setSeleccion] = useState<number | null>(null)
  const lista = useConsulta<Listado<Ciudadano>>(signal => adminService.ciudadanos(filtros, signal), [filtros])
  return <>
    <div className="admin-section-head"><div><h2>Ciudadanos registrados</h2><p className="ui-muted">Buscá por nombre o apellido y filtrá por el estado de la cuenta o de la verificación de identidad.</p></div></div>
    <form className="card admin-filters" role="search" onSubmit={e => { e.preventDefault(); setFiltros({ ...formulario, pagina: 0 }) }}>
      <label className="admin-filters-search">Nombre o apellido<input className="field w-full" maxLength={100} placeholder="Ej.: Fernández" value={formulario.q} onChange={e => setFormulario({ ...formulario, q: e.target.value })} /></label>
      <label>Estado de cuenta<select className="field w-full" value={formulario.estado} onChange={e => setFormulario({ ...formulario, estado: e.target.value })}><option value="">Todos</option>{ESTADOS_CUENTA.map(v => <option key={v} value={v}>{etiqueta('cuenta', v)}</option>)}</select></label>
      <label>Identidad<select className="field w-full" value={formulario.identidad} onChange={e => setFormulario({ ...formulario, identidad: e.target.value })}><option value="">Todos</option>{RESULTADOS_CIUDADANO.map(v => <option key={v} value={v}>{etiqueta('identidad', v)}</option>)}</select></label>
      <label>Resultados por página<select className="field w-full" value={formulario.tamano} onChange={e => setFormulario({ ...formulario, tamano: Number(e.target.value) })}>{[10, 20, 50].map(n => <option key={n}>{n}</option>)}</select></label>
      <div className="admin-filters-actions"><button className="btn btn-primary" type="submit"><Icon name="search" />Buscar</button><button className="btn btn-secondary" type="button" onClick={() => { setFormulario(vacios); setFiltros({ ...vacios, pagina: 0 }) }}>Limpiar</button></div>
    </form>
    {lista.cargando && <p role="status">Cargando ciudadanos…</p>}
    {lista.error && <ErrorConsulta mensaje={lista.error} reintentar={lista.recargar} />}
    {lista.datos && !lista.error && <>
      <p className="admin-count" role="status">{lista.datos.total} {lista.datos.total === 1 ? 'ciudadano encontrado' : 'ciudadanos encontrados'}</p>
      {!lista.datos.contenido.length ? <SinResultados>No se encontraron ciudadanos que coincidan con los criterios ingresados.</SinResultados> : <div className="admin-table-wrap"><table className="admin-table"><caption className="sr-only">Ciudadanos registrados</caption>
        <thead><tr>{['Ciudadano', 'Cuenta', 'Identidad', ''].map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{lista.datos.contenido.map(c => <tr key={c.id}>
          <td data-label="Ciudadano"><strong>{nombreCompleto(c)}</strong></td>
          <td data-label="Cuenta"><EstadoBadge tipo="cuenta" valor={c.estadoCuenta} /></td>
          <td data-label="Identidad"><EstadoBadge tipo="identidad" valor={c.estadoIdentidad} /></td>
          <td><button type="button" className="btn btn-secondary btn-sm" onClick={() => setSeleccion(c.id)}>Ver ficha<span className="sr-only"> de {nombreCompleto(c)}</span></button></td>
        </tr>)}</tbody></table></div>}
      <Paginacion pagina={filtros.pagina} paginas={lista.datos.paginas} cambiar={pagina => setFiltros({ ...filtros, pagina })} />
    </>}
    {seleccion !== null && <FichaCiudadano id={seleccion} soloLectura={soloLectura} cerrar={() => { setSeleccion(null); lista.recargar() }} />}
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
      <div className="admin-ficha-badges"><EstadoBadge tipo="cuenta" valor={d.estadoCuenta} />{d.registroCompleto === false && <RegistroSinTerminar />}<span>Identidad: <EstadoBadge tipo="identidad" valor={d.estadoIdentidad} /></span><span>Matrícula: <EstadoBadge tipo="matricula" valor={d.estadoMatricula} /></span></div>
      {d.registroCompleto === false && <p className="admin-alert admin-alert--warning">Esta persona inició el alta como abogado pero no la terminó: todavía no creó su contraseña ni cargó sus datos profesionales. No puede iniciar sesión ni aparecer en búsquedas. Si vuelve a registrarse con el mismo DNI, retoma este registro.</p>}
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
        {!soloLectura && <Link className="btn btn-secondary btn-sm" to={`/admin/matriculas?id=${d.id}`} onClick={cerrar}>{d.estadoMatricula === 'PENDIENTE_REVISION' ? 'Revisar matrícula' : 'Ver matrícula'}</Link>}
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
          <td data-label="Abogado"><strong>{nombreCompleto(a)}</strong>{a.registroCompleto === false && <><br /><RegistroSinTerminar /></>}</td>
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
