import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Icon } from '../product/UI'

const INTENTO = 'abogacia.admin.redireccion'

/**
 * El panel es una aplicación aparte. En producción vive en el mismo dominio (/admin, servido por su propio
 * contenedor), así que una navegación interna del sitio a /admin se convierte en una carga completa de la página.
 * En desarrollo corre en otro origen (VITE_ADMIN_APP_URL o localhost:5174). No se reenvía ninguna sesión.
 */
export function AdminHandoff() {
  const { pathname, search } = useLocation()
  const destino = new URL(import.meta.env.VITE_ADMIN_APP_URL || (import.meta.env.DEV ? 'http://localhost:5174' : window.location.origin))
  const url = `${destino.origin}${pathname}${search}`
  const mismoOrigen = destino.origin === window.location.origin
  // Si el servidor no enruta /admin al panel, recargar devolvería esta misma página: se intenta una sola vez.
  const [redirigiendo] = useState(() => {
    if (!mismoOrigen) return false
    try {
      const previo = Number(sessionStorage.getItem(INTENTO) || 0)
      if (Date.now() - previo < 10000) return false
      sessionStorage.setItem(INTENTO, String(Date.now()))
    } catch { /* sin almacenamiento: se intenta igual */ }
    return true
  })
  useEffect(() => { if (redirigiendo) window.location.replace(url) }, [redirigiendo, url])

  return <main className="admin-handoff">
    <section className="admin-denied-card" aria-live="polite">
      <span className="admin-denied-icon" aria-hidden="true"><Icon name="shield" /></span>
      {redirigiendo ? <>
        <h1>Abriendo el panel de administración…</h1>
        <p>Si no se abre en unos segundos, usá el botón.</p>
      </> : <>
        <h1>Panel de administración</h1>
        <p>El panel es una aplicación separada del sitio. Ingresá con tu cuenta de administrador.</p>
      </>}
      <div className="admin-denied-actions">
        <a className="btn btn-primary" href={url}>Abrir el panel</a>
        <a className="btn btn-secondary" href="/">Volver al inicio</a>
      </div>
    </section>
  </main>
}
