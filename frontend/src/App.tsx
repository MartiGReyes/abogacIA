import ConfirmarCorreo from './pages/ConfirmarCorreo'
import { useEffect, type ReactNode } from "react"
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom"
import { AuthProvider, useSesion } from "./AuthContext"
import { cerrarSesion } from "./services/authService"
import { RUTAS, useNavegar, type Page } from "./ui"
import { useLocale } from "./i18n/useLocale"
import { ProductProvider, useProduct } from "./product/Store"
import { Navigation } from "./product/Navigation"
import { HomePage } from "./product/Home"
import { Dashboard } from "./product/Dashboard"
import { CitizenConsultations, ProductOverlays } from "./product/PublicExperience"
import LoginPage from "./pages/Login"
import RecuperarAcceso from "./pages/RecuperarAcceso"
import RegisterCitizenPage from "./pages/RegisterCitizen"
import VerifyCitizenPage from "./pages/VerifyCitizen"
import RegisterLawyerPage from "./pages/RegisterLawyer"
import LawyerPendingPage from "./pages/LawyerPending"
import LawyerProfilePage from "./pages/LawyerProfile"
import ProfilePage from "./pages/Profile"
import HistoryPage from "./pages/History"
import { AdminHandoff } from "./admin/AdminHandoff"

type Rol = "CIUDADANO" | "ABOGADO" | "ADMIN"

function Solo({ rol, children }: { rol: Rol; children: ReactNode }) {
  const sesion = useSesion() as { rol: Rol } | null
  if (!sesion) return <Navigate to="/iniciar-sesion" replace />
  if (sesion.rol !== rol) return <Navigate to={sesion.rol === "ABOGADO" ? "/panel" : "/"} replace />
  return <>{children}</>
}

/** Pantallas heredadas (Didit, registro profesional, admin): mismo contenido, paleta del diseño. */
const Legacy = ({ children }: { children: ReactNode }) => <div className="legacy-page">{children}</div>

function paginaActual(pathname: string): Page | undefined {
  const entry = (Object.entries(RUTAS) as [Page, string][]).find(([, ruta]) => ruta === pathname)
  if (pathname.startsWith("/admin")) return "admin"
  return entry?.[0]
}

function Shell() {
  const store = useProduct()
  const sesion = store.sesion
  const navigate = useNavegar()
  const navigateRoute = useNavigate()
  const location = useLocation()
  const page = paginaActual(location.pathname)
  const pageForNav: Page | undefined = page === "profile" && sesion?.rol === "ABOGADO" ? "lawyer-profile" : page

  const catalogSelected = location.pathname === "/" && location.hash === "#catalog"
  const goCatalog = () => navigateRoute("/#catalog", { replace: catalogSelected })
  useEffect(() => {
    if (!catalogSelected) return
    const frame = requestAnimationFrame(() => {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
      document.getElementById("catalog")?.scrollIntoView({ behavior })
    })
    return () => cancelAnimationFrame(frame)
  }, [catalogSelected, location.key])

  function handleLogout() {
    cerrarSesion()
    navigate("home")
  }

  return (
    <div className="min-h-screen bg-[#f7f2e7] text-[#102247]">
      <Navigation navigate={navigate} goCatalog={goCatalog} catalogSelected={catalogSelected} user={store.user} onLogout={handleLogout} page={pageForNav} />
      <div id="main-content" tabIndex={-1} className="main-anchor" />
      <ProductOverlays navigate={navigate} />
      <Routes>
        <Route path="/" element={sesion?.rol === "ABOGADO" ? <Navigate to="/panel" replace /> : <HomePage navigate={navigate} goCatalog={goCatalog} user={store.user} />} />
        <Route path="/panel" element={<Solo rol="ABOGADO"><Dashboard section="dashboard" navigate={navigate} /></Solo>} />
        <Route path="/panel/casos" element={<Solo rol="ABOGADO"><Dashboard section="cases" navigate={navigate} /></Solo>} />
        <Route path="/panel/estadisticas" element={<Solo rol="ABOGADO"><Dashboard section="statistics" navigate={navigate} /></Solo>} />
        <Route path="/dashboard-abogado/*" element={<Navigate to="/panel" replace />} />
        <Route path="/iniciar-sesion" element={<LoginPage navigate={navigate} />} />
        <Route path="/confirmar-correo" element={<ConfirmarCorreo />} />
        <Route path="/recuperar-acceso" element={<RecuperarAcceso />} />
        <Route path="/registro" element={<Legacy><RegisterCitizenPage navigate={navigate} /></Legacy>} />
        {/* Didit vuelve a estas dos URLs al terminar la verificación. */}
        <Route path="/verificar-identidad-ciudadano" element={<Legacy><VerifyCitizenPage navigate={navigate} /></Legacy>} />
        <Route path="/registro-abogado" element={<Legacy><RegisterLawyerPage navigate={navigate} /></Legacy>} />
        <Route path="/cuenta-profesional" element={<Legacy><LawyerPendingPage navigate={navigate} /></Legacy>} />
        <Route
          path="/mis-datos"
          element={
            sesion?.rol === "CIUDADANO" ? (
              <ProfilePage navigate={navigate} onUpdated={store.refreshUser} />
            ) : sesion?.rol === "ABOGADO" ? (
              <Legacy><LawyerProfilePage navigate={navigate} onUpdated={store.refreshUser} /></Legacy>
            ) : (
              <Navigate to="/iniciar-sesion" replace />
            )
          }
        />
        <Route path="/mis-consultas" element={<Solo rol="CIUDADANO"><CitizenConsultations navigate={navigate} /></Solo>} />
        <Route path="/historial" element={<Solo rol="CIUDADANO"><HistoryPage navigate={navigate} /></Solo>} />
        <Route path="/verificar-identidad" element={<Navigate to="/registro-abogado" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

export default function App() {
  useLocale()
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/admin/*" element={<AdminHandoff />} />
          <Route path="*" element={<ProductProvider><Shell /></ProductProvider>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
