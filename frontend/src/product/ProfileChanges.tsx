import { useEffect, useRef, useState } from "react"
import { CodeInput } from "../identidad"
import { t } from "../i18n/core"
import { Notice } from "../ui"
import { fetchAutenticado } from "../services/authService"
import { Button, Field, Modal } from "./UI"

type Cuenta = "ciudadanos" | "abogados"
type Pendiente = { correoPendiente: string | null }

async function correoPerfil<T>(cuenta: Cuenta, method = "GET", action = "", body?: object): Promise<T> {
  const base = cuenta === "ciudadanos" ? import.meta.env.VITE_CIUDADANOS_URL ?? "http://localhost:8080"
    : import.meta.env.VITE_ABOGADOS_URL ?? "http://localhost:8082"
  const response = await fetchAutenticado(base.replace(/\/+$/, "") + "/api/" + cuenta + "/me/correo" + action, {
    method, cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  })
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || data.mensaje || t("profile.emailError"))
  return data as T
}

export function useCorreoPerfil(cuenta: Cuenta) {
  const [pendiente, setPendiente] = useState<string | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [errorCarga, setErrorCarga] = useState("")
  const version = useRef(0)
  useEffect(() => {
    const actual = ++version.current
    correoPerfil<Pendiente>(cuenta).then(data => {
      if (version.current === actual) setPendiente(data.correoPendiente ?? null)
    }).catch(error => {
      if (version.current === actual) setErrorCarga((error as Error).message)
    })
    return () => { version.current++ }
  }, [cuenta])

  async function iniciar(mail: string, contrasena: string) {
    const data = await correoPerfil<Pendiente>(cuenta, "POST", "", { mail, contrasena })
    version.current++
    setErrorCarga("")
    setPendiente(data.correoPendiente)
  }

  return { cuenta, pendiente, abierto, setAbierto, setPendiente, iniciar, errorCarga }
}

export function correoDistinto(a: string, b: string) {
  return a.trim().toLowerCase() !== b.trim().toLowerCase()
}

export function datosPerfilDistintos(antes: object, despues: object) {
  const comparable = (value: unknown) => value == null ? "" : typeof value === "string" || typeof value === "number"
    ? String(value).trim() : JSON.stringify(value)
  const a = antes as Record<string, unknown>
  return Object.entries(despues).some(([key, value]) => key !== "mail" && comparable(a[key]) !== comparable(value))
}

export function ConfirmarCambiosPerfil({ cambioCorreo, saving, error, onClose, onConfirm }: {
  cambioCorreo: boolean
  saving: boolean
  error: string
  onClose: () => void
  onConfirm: (password: string) => void
}) {
  const [password, setPassword] = useState("")
  return (
    <Modal title={t("profile.confirmChangesTitle")} onClose={() => { if (!saving) onClose() }}>
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault()
        if (!saving && (!cambioCorreo || password.trim())) onConfirm(password)
      }}>
        <p>{t("profile.confirmChangesText")}</p>
        {cambioCorreo && <>
          <p>{t("profile.verifyNewEmail")}</p>
          <Field id="perfil-contrasena-actual" label={t("profile.currentPassword")} type="password"
            autoComplete="current-password" required maxLength={72} value={password}
            onChange={event => setPassword(event.target.value)} />
        </>}
        {error && <Notice kind="err" title={error} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>{t("auth.cancel")}</Button>
          <Button type="submit" disabled={saving || (cambioCorreo && !password.trim())}>{t("profile.confirmChanges")}</Button>
        </div>
      </form>
    </Modal>
  )
}

export function VerificarCorreoPerfil<T>({ cambio, onConfirm }: {
  cambio: ReturnType<typeof useCorreoPerfil>
  onConfirm: (perfil: T) => void
}) {
  const { cuenta, pendiente, abierto, setAbierto, setPendiente } = cambio
  const [codigo, setCodigo] = useState("")
  const [error, setError] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const enCurso = useRef(false)
  const id = "perfil-codigo-nuevo-correo"

  async function ejecutar(tarea: () => Promise<void>) {
    if (enCurso.current) return
    enCurso.current = true
    setOcupado(true)
    setError("")
    try { await tarea() }
    catch (err) { setError((err as Error).message) }
    finally { setOcupado(false); enCurso.current = false }
  }

  function cerrar() {
    if (!enCurso.current) { setAbierto(false); setCodigo(""); setError("") }
  }

  return <>
    {cambio.errorCarga && <Notice kind="err" title={t("profile.emailError")}>{cambio.errorCarga}</Notice>}
    {pendiente && <>
      <Notice kind="info" title={t("profile.emailCodeSent")}>
        <div className="break-all">{pendiente}</div>
        <button className="link mt-2" type="button" onClick={() => setAbierto(true)}>{t("profile.verifyEmail")}</button>
      </Notice>
      {abierto && <Modal title={t("profile.verifyEmail")} onClose={cerrar}>
        <form className="space-y-4" onSubmit={event => {
          event.preventDefault()
          if (codigo.length !== 6) return
          void ejecutar(async () => {
            const perfil = await correoPerfil<T>(cuenta, "POST", "/confirmar", { codigo })
            setPendiente(null); setAbierto(false); setCodigo(""); onConfirm(perfil)
          })
        }}>
          <p className="break-all">{t("profile.emailCodeSent")} <strong>{pendiente}</strong></p>
          <label htmlFor={id} className="label">{t("auth.verificationCode")}</label>
          <CodeInput id={id} value={codigo} invalid={!!error} onChange={value => { setCodigo(value); setError("") }} />
          {error && <Notice kind="err" title={error} />}
          <Button type="submit" disabled={ocupado || codigo.length !== 6}>{t("profile.verifyEmail")}</Button>
          <div className="flex flex-wrap gap-3">
            <button className="link" type="button" disabled={ocupado} onClick={() => ejecutar(async () => {
              await correoPerfil<Pendiente>(cuenta, "POST", "/reenviar"); setCodigo("")
            })}>{t("profile.resendEmailCode")}</button>
            <button className="link" type="button" disabled={ocupado} onClick={() => ejecutar(async () => {
              await correoPerfil<void>(cuenta, "DELETE"); setPendiente(null); setAbierto(false); setCodigo("")
            })}>{t("profile.cancelEmailChange")}</button>
          </div>
        </form>
      </Modal>}
    </>}
  </>
}
