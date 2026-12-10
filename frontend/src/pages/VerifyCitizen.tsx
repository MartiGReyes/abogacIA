import { useEffect, useState } from 'react'
import { Field, Notice, type Page } from '../ui'
import { Card, CodeInput, DiditStart, DiditWaiting, SectionLabel, Stepper, esperandoDidit, type Aviso, type EstadoIdentidad } from '../identidad'
import { confirmarRegistro, identidadCiudadano } from '../services/ciudadanoService'
import { reenviarConfirmacion } from '../services/correoService.js'
import { t } from '../i18n/core'

const { accesoRegistroVigente, accederRegistro, avisoIdentidad, cerrarRegistroRemoto, consultarIdentidad, estadoIdentidad, iniciarIdentidad } = identidadCiudadano
export function pasosRegistroCiudadano() {
  return [t('auth.createAccount'), t('auth.citizenIdentityStep'), t('auth.emailVerification')]
}

export default function VerifyCitizenPage({ navigate }: { navigate: (p: Page) => void }) {
  const [acceso, setAcceso] = useState(() => !!accesoRegistroVigente())
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [estado, setEstado] = useState<EstadoIdentidad | null>(null)
  const [mail, setMail] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState('')
  const [codigo, setCodigo] = useState('')
  const [reenvio, setReenvio] = useState('')
  const [cargando, setCargando] = useState(false)

  // Al volver de Didit se consulta el resultado en el backend; el regreso del navegador no aprueba nada.
  useEffect(() => {
    if (!acceso) return
    let activo = true
    avisoIdentidad().then((a: Aviso) => { if (activo) setAviso(a) }).catch(() => {})
    estadoIdentidad()
      .then((e: EstadoIdentidad) => (e.sesionEstado === 'SIN_SESION' ? e : consultarIdentidad()))
      .then((e: EstadoIdentidad) => { if (activo) setEstado(e) })
      .catch((e: Error) => { if (activo) { setError(e.message); setAcceso(!!accesoRegistroVigente()) } })
    return () => { activo = false }
  }, [acceso])

  async function ejecutar(accion: () => Promise<void>) {
    setCargando(true); setError('')
    try { await accion() } catch (e) { setError((e as Error).message); setAcceso(!!accesoRegistroVigente()) } finally { setCargando(false) }
  }

  function ingresar(ev: React.FormEvent) {
    ev.preventDefault()
    ejecutar(async () => { await accederRegistro(mail.trim(), contrasena); setContrasena(''); setEstado(null); setAcceso(true) })
  }

  function iniciar(consentimiento: boolean) {
    ejecutar(async () => {
      const r: EstadoIdentidad = await iniciarIdentidad(consentimiento, aviso!.version)
      setEstado(r)
      if (r.url) window.location.assign(r.url)
    })
  }

  async function confirmar(ev: React.FormEvent) {
    ev.preventDefault()
    if (cargando || codigo.length !== 6 || !estado?.cuenta.mail) return
    const email = estado.cuenta.mail
    await ejecutar(async () => {
      await confirmarRegistro(email, codigo)
      setCodigo('')
      setEstado(await estadoIdentidad())
    })
  }

  const registrado = estado?.cuenta.estado === 'REGISTRADO'
  const confirmarCorreo = estado?.cuenta.verificacionDni === 'APROBADA' && !estado.cuenta.correoConfirmado
  const avisoActualizado = estado?.seguimiento === 'AVISO_ACTUALIZADO'
  const agotada = estado?.sesionEstado === 'Kyc Expired'
  const rechazada = estado?.cuenta.verificacionDni === 'RECHAZADA'

  return (
    <div className="min-h-screen px-5 sm:px-8 pt-24 pb-20">
      <Stepper steps={pasosRegistroCiudadano()} current={registrado ? 4 : confirmarCorreo ? 3 : 2} />
      <div className="mx-auto mt-10 w-full max-w-[560px]">
        {!acceso && (
          <Card>
            <SectionLabel>Validación de identidad</SectionLabel>
            <h1 className="mt-2 text-[26px] font-bold leading-tight">Retomá tu verificación</h1>
            <p className="mt-2 text-ink-2">Ingresá con el email y la contraseña de tu cuenta para validar tu identidad con Didit. Primero tenés que haber confirmado tu email.</p>
            <form onSubmit={ingresar} className="mt-6 space-y-4">
              <Field label="Email" id="vc-email" type="email" value={mail} onChange={setMail} placeholder="tu@email.com" autoComplete="username" />
              <Field label="Contraseña" id="vc-password" type="password" value={contrasena} onChange={setContrasena} placeholder="Tu contraseña" autoComplete="current-password" />
              {error && <Notice kind="err" title="No pudimos acceder">{error}</Notice>}
              <button disabled={cargando || !mail || !contrasena} className="btn btn-primary btn-lg w-full">{cargando ? 'Ingresando…' : 'Continuar'}</button>
            </form>
            <p className="mt-6 text-sm text-ink-2 text-center">¿Todavía no tenés cuenta? <button onClick={() => navigate('register-citizen')} className="link">Registrate</button></p>
          </Card>
        )}

        {acceso && !estado && (error
          ? <Card><Notice kind="err" title="No pudimos consultar la verificación">{error}</Notice></Card>
          : <Card><Notice kind="wait" title="Consultando tu verificación…" /></Card>)}

        {acceso && estado && registrado && (
          <Card>
            <Notice kind="ok" title="Identidad verificada">Didit confirmó tu identidad. Tu cuenta ya está habilitada.</Notice>
            <button onClick={() => { cerrarRegistroRemoto().catch(() => {}); navigate('login') }} className="btn btn-primary btn-lg w-full mt-6">Iniciar sesión</button>
          </Card>
        )}
        {acceso && estado && rechazada && (
          <Card>
            <Notice kind="err" title="No pudimos validar tu identidad">{estado.seguimiento === 'MENOR_DE_EDAD'
              ? 'La verificación fue rechazada porque, según la fecha de nacimiento de tu documento, sos menor de 18 años. Para registrarte como ciudadano tenés que tener al menos 18 años.'
              : 'Didit rechazó la verificación o el DNI del documento no coincide con el de tu cuenta. Si creés que es un error, escribinos al contacto del aviso de privacidad.'}</Notice>
          </Card>
        )}
        {acceso && estado && confirmarCorreo && (
          <Card>
            <Notice kind="ok" title={t('auth.citizenIdentityApproved')} />
            <form onSubmit={confirmar} className="mt-6 text-center">
              <SectionLabel>{t('auth.emailVerification')}</SectionLabel>
              <p className="mt-3 text-ink-2">{t('auth.weSentConfirmationCodeTo')} <strong>{estado.cuenta.mail}</strong>.</p>
              <label htmlFor="verification-code" className="label mt-6">{t('auth.verificationCode')}</label>
              <CodeInput id="verification-code" value={codigo} invalid={!!error} onChange={value => {
                setCodigo(value)
                setError('')
              }} />
              {error && <div className="mt-3"><Notice kind="err" title={t('auth.citizenCannotContinue')}>{error}</Notice></div>}
              <button type="submit" disabled={cargando || codigo.length !== 6} className="btn btn-primary btn-lg w-full mt-5">
                {cargando ? t('auth.verifying') : t('auth.citizenConfirmAccount')}
              </button>
            </form>
            <div className="mt-4 text-center">
              <button type="button" disabled={cargando || !estado.cuenta.mail} className="link" onClick={() => ejecutar(async () => {
                if (estado.cuenta.mail) setReenvio(await reenviarConfirmacion('CIUDADANO', estado.cuenta.mail))
              })}>{t('auth.citizenResend')}</button>
              {reenvio && <p role="status" className="text-sm text-ink-2 mt-2">{reenvio}</p>}
            </div>
          </Card>
        )}
        {acceso && estado && !registrado && !rechazada && !confirmarCorreo && (esperandoDidit(estado) && !agotada && !avisoActualizado
          ? <DiditWaiting estado={estado} cargando={cargando} error={error} onCheck={() => ejecutar(async () => setEstado(await consultarIdentidad()))} />
          : estado.puedeReintentar || avisoActualizado
            ? <DiditStart aviso={aviso} cargando={cargando} error={error} onStart={iniciar} onBack={() => navigate('register-citizen')} retomarUrl={avisoActualizado ? estado.url : null} />
            : <Card><Notice kind="err" title={t('auth.citizenIdentityUnavailable')} /></Card>)}
      </div>
    </div>
  )
}
