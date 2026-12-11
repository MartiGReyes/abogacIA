import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { AuthProvider } from '../AuthContext'
import LoginPage from '../pages/Login'
import { AdminProtegido, AdminPanel, AdminAbogados, AdminIdentidad, AdminCiudadanos, AdminPerfil } from '../pages/Admin'
import { AdminMatriculas, AdminModeracion } from '../pages/AdminRevision'
import { AdminUsuarios, AdminPadron } from '../pages/AdminGestion'
import { Icon } from '../product/UI'
import { useLocale } from '../i18n/useLocale'
import logoImg from '../imports/logoabogacIA.png'

const SITIO = import.meta.env.VITE_PUBLIC_APP_URL || 'http://localhost:5173/'

function Workspace() {
  const navigate = useNavigate()
  return <div className="admin-shell">
    <header className="admin-topbar">
      <a className="admin-topbar-brand" href={SITIO} aria-label="abogacIA: ir al sitio público">
        <img src={logoImg} alt="" width="36" height="36" />
        <span><strong>abogacIA</strong><small>Panel de administración</small></span>
      </a>
      <a className="admin-topbar-back" href={SITIO}><Icon name="chevron-left" />Volver al sitio</a>
    </header>
    <main className="admin-shell-main">
      <Routes>
        <Route path="/admin/iniciar-sesion" element={<LoginPage admin navigate={() => navigate('/admin')} />} />
        <Route path="/admin" element={<AdminProtegido><AdminPanel /></AdminProtegido>} />
        <Route path="/admin/abogados" element={<AdminProtegido><AdminAbogados /></AdminProtegido>} />
        <Route path="/admin/usuarios" element={<AdminProtegido><AdminUsuarios /></AdminProtegido>} />
        <Route path="/admin/padron" element={<AdminProtegido><AdminPadron /></AdminProtegido>} />
        <Route path="/admin/ciudadanos" element={<AdminProtegido><AdminCiudadanos /></AdminProtegido>} />
        <Route path="/admin/matriculas" element={<AdminProtegido><AdminMatriculas /></AdminProtegido>} />
        <Route path="/admin/moderacion" element={<AdminProtegido><AdminModeracion /></AdminProtegido>} />
        <Route path="/admin/perfil" element={<AdminProtegido><AdminPerfil /></AdminProtegido>} />
        <Route path="/admin/identidad" element={<AdminProtegido><AdminIdentidad /></AdminProtegido>} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </main>
  </div>
}

export default function AdminApp() {
  useLocale()
  return <AuthProvider><BrowserRouter><Workspace /></BrowserRouter></AuthProvider>
}
