import { useEffect, useState, type DependencyList, type ReactNode } from 'react'
import { formatDateTime24 } from '../i18n/dateTime.js'
import { intlLocale } from '../i18n/core'

export type Recurso<T> = { cargando: boolean; datos?: T; error?: string }
export type Tipo = 'ciudadanos' | 'abogados'
export type Movimiento = { accion: 'SUSPENSION' | 'REHABILITACION' | 'MATRICULA_APROBADA' | 'MATRICULA_RECHAZADA'; estadoAnterior: string | null; estadoResultante: string; fecha: string; administrador: string; detalle?: string | null }

type Tono = 'success' | 'warning' | 'error' | 'neutral'
const ETIQUETAS: Record<string, Record<string, [string, Tono]>> = {
  cuenta: {
    REGISTRADO: ['Activa', 'success'], PENDIENTE: ['Pendiente', 'warning'], SUSPENDIDO: ['Suspendida', 'error'],
    BAJA: ['Dada de baja', 'neutral'], SIN_ESTADO: ['Sin estado', 'neutral'],
  },
  identidad: {
    APROBADA: ['Aprobada', 'success'], RECHAZADA: ['Rechazada', 'error'], PENDIENTE: ['Pendiente', 'warning'],
    SIN_RESULTADO: ['Sin resultado', 'neutral'],
  },
  matricula: {
    VALIDADA: ['Validada', 'success'], INEXISTENTE: ['No figura en el padrón', 'error'], INACTIVA: ['Inactiva', 'error'],
    DNI_DISTINTO: ['DNI no coincide', 'error'], PENDIENTE_REVISION: ['Revisión pendiente', 'warning'],
    RECHAZADA: ['Rechazada en revisión', 'error'], SIN_ESTADO: ['Sin matrícula', 'neutral'],
  },
  moderacion: { VISIBLE: ['Publicada', 'success'], OCULTA: ['Oculta', 'error'] },
  sesion: {
    SIN_SESION: ['Sin sesión', 'neutral'], CREANDO: ['Creando sesión', 'warning'], 'Not Started': ['No iniciada', 'warning'],
    'In Progress': ['En curso', 'warning'], 'In Review': ['En revisión', 'warning'], 'Awaiting User': ['Esperando al usuario', 'warning'],
    Resubmitted: ['Reenviada', 'warning'], Approved: ['Aprobada', 'success'], Declined: ['Rechazada', 'error'],
    Expired: ['Vencida', 'neutral'], 'Kyc Expired': ['Vencida', 'neutral'], Abandoned: ['Abandonada', 'neutral'],
    INCOMPLETA: ['Incompleta', 'warning'], ERROR_CREACION: ['Error al crear la sesión', 'error'], BAJA: ['Cerrada', 'neutral'],
  },
}
export const ESTADOS_CUENTA = ['REGISTRADO', 'PENDIENTE', 'SUSPENDIDO', 'BAJA'] as const
export const RESULTADOS_IDENTIDAD = ['APROBADA', 'RECHAZADA', 'PENDIENTE'] as const
export const ESTADOS_MATRICULA = ['VALIDADA', 'INEXISTENTE', 'INACTIVA', 'DNI_DISTINTO', 'PENDIENTE_REVISION', 'RECHAZADA'] as const
export const RESULTADOS_CIUDADANO = ['APROBADA', 'RECHAZADA', 'PENDIENTE', 'SIN_RESULTADO'] as const

export function etiqueta(tipo: keyof typeof ETIQUETAS, valor: string | null | undefined): string {
  const clave = valor || (tipo === 'identidad' ? 'SIN_RESULTADO' : tipo === 'sesion' ? 'SIN_SESION' : 'SIN_ESTADO')
  return ETIQUETAS[tipo][clave]?.[0] ?? clave
}

export function EstadoBadge({ tipo, valor }: { tipo: keyof typeof ETIQUETAS; valor: string | null | undefined }) {
  const clave = valor || (tipo === 'identidad' ? 'SIN_RESULTADO' : tipo === 'sesion' ? 'SIN_SESION' : 'SIN_ESTADO')
  const tono = ETIQUETAS[tipo][clave]?.[1] ?? 'neutral'
  return <span className={`ui-badge ui-badge--${tono}`}>{etiqueta(tipo, valor)}</span>
}

export const fecha = (valor: string | null | undefined) => valor ? formatDateTime24(valor, intlLocale()) : 'No disponible'
export const fechaCorta = (valor: string | null | undefined) => {
  if (!valor) return 'No disponible'
  const [a, m, d] = valor.slice(0, 10).split('-')
  return d && m && a ? `${d}/${m}/${a}` : valor
}
/** Un registro de abogado sin contraseña es un alta que no se terminó: no tiene nombre todavía. */
export const nombreCompleto = (c: { nombre: string | null; apellido: string | null; id: number; registroCompleto?: boolean }) =>
  [c.nombre, c.apellido].filter(Boolean).join(' ') || (c.registroCompleto === false ? `Registro sin terminar #${c.id}` : `Cuenta #${c.id}`)

export function RegistroSinTerminar() {
  return <span className="ui-badge ui-badge--warning admin-incomplete" title="Inició el alta pero no creó su contraseña: no puede iniciar sesión ni aparecer en búsquedas.">Registro sin terminar</span>
}

/** Ejecuta una consulta cancelable; descarta respuestas tardías al cambiar las dependencias. */
export function useConsulta<T>(consultar: (signal: AbortSignal) => Promise<T>, deps: DependencyList) {
  const [recurso, setRecurso] = useState<Recurso<T>>({ cargando: true })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setRecurso(r => ({ cargando: true, datos: r.datos }))
    consultar(controller.signal).then(datos => {
      if (!controller.signal.aborted) setRecurso({ cargando: false, datos })
    }).catch(error => {
      if (!controller.signal.aborted) setRecurso({ cargando: false, error: error instanceof Error ? error.message : 'No se pudo completar la consulta.' })
    })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, revision])
  return { ...recurso, recargar: () => setRevision(r => r + 1) }
}

export function ErrorConsulta({ mensaje, reintentar }: { mensaje: string; reintentar: () => void }) {
  return <div role="alert" className="admin-alert admin-alert--error"><p>{mensaje}</p>
    <button type="button" className="btn btn-secondary btn-sm" onClick={reintentar}>Reintentar</button></div>
}

export function Paginacion({ pagina, paginas, cambiar, etiqueta: aria = 'Paginación' }: { pagina: number; paginas: number; cambiar: (p: number) => void; etiqueta?: string }) {
  if (paginas <= 1) return null
  return <nav className="admin-pagination" aria-label={aria}>
    <button type="button" className="btn btn-secondary btn-sm" disabled={pagina === 0} onClick={() => cambiar(pagina - 1)}>Anterior</button>
    <span>Página {pagina + 1} de {paginas}</span>
    <button type="button" className="btn btn-secondary btn-sm" disabled={pagina + 1 >= paginas} onClick={() => cambiar(pagina + 1)}>Siguiente</button>
  </nav>
}

export function SinResultados({ children }: { children: ReactNode }) {
  return <div className="admin-empty" role="status"><p>{children}</p></div>
}

const ACCIONES: Record<string, string> = {
  SUSPENSION: 'Suspensión', REHABILITACION: 'Rehabilitación', MATRICULA_APROBADA: 'Matrícula aprobada', MATRICULA_RECHAZADA: 'Matrícula rechazada',
}

/** Datos firmados del token del administrador (solo lectura; la autorización la decide el backend). */
export function datosSesion(token: string | undefined) {
  try {
    const base = (token || '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(base.padEnd(base.length + (4 - base.length % 4) % 4, '=')), c => c.charCodeAt(0))
    const claims = JSON.parse(new TextDecoder().decode(bytes))
    return { correo: typeof claims.correo === 'string' ? claims.correo : null, sujeto: String(claims.sub ?? ''),
      emitido: claims.iat ? new Date(claims.iat * 1000).toISOString() : null, vence: claims.exp ? new Date(claims.exp * 1000).toISOString() : null }
  } catch { return { correo: null, sujeto: '', emitido: null, vence: null } }
}

export function Estrellas({ valor }: { valor: number }) {
  return <span className="admin-stars" role="img" aria-label={`${valor} de 5 estrellas`}>
    {[1, 2, 3, 4, 5].map(n => <span key={n} aria-hidden="true" className={n <= valor ? 'is-on' : ''}>★</span>)}
  </span>
}

export function Historial({ recurso }: { recurso: Recurso<Movimiento[]> & { recargar: () => void } }) {
  if (recurso.cargando && !recurso.datos) return <p role="status">Cargando historial…</p>
  if (recurso.error) return <ErrorConsulta mensaje={recurso.error} reintentar={recurso.recargar} />
  if (!recurso.datos?.length) return <p className="ui-muted">Sin suspensiones ni rehabilitaciones registradas.</p>
  return <ol className="admin-timeline">{recurso.datos.map((m, i) => <li key={`${m.fecha}-${i}`}>
    <strong>{ACCIONES[m.accion] ?? m.accion}</strong>
    <span>{fecha(m.fecha)} · {m.administrador}</span>
    <span className="ui-muted">Cuenta: {etiqueta('cuenta', m.estadoAnterior)} → {etiqueta('cuenta', m.estadoResultante)}</span>
    {m.detalle && <span className="ui-muted">Motivo: {m.detalle}</span>}
  </li>)}</ol>
}
