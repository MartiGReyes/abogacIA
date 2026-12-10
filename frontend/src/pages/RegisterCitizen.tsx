import { useState } from 'react'
import { Card, SectionLabel, Stepper } from '../identidad'
import { t } from '../i18n/core'
import { AccountReactivation } from '../product/AccountReactivation'
import { identidadCiudadano, reactivarCiudadano, registrarCiudadano } from '../services/ciudadanoService'
import { Field, Notice, type Page } from '../ui'
import { pasosRegistroCiudadano } from './VerifyCitizen'

export default function RegisterCitizenPage({ navigate }: { navigate: (p: Page) => void }) {
  const [dni, setDni] = useState('')
  const [mail, setMail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const [registrado, setRegistrado] = useState(false)
  const [ofrecerReactivacion, setOfrecerReactivacion] = useState(false)
  const [reactivando, setReactivando] = useState(false)
  const [reactivada, setReactivada] = useState(false)

  async function registrar(event: React.FormEvent) {
    event.preventDefault()
    if (cargando) return
    const campos: Record<string, string> = {}
    if (!/^\d{7,8}$/.test(dni)) campos.dni = t('auth.invalidDni78Digits')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.trim()) || mail.trim().length > 254) campos.mail = t('auth.invalidEmail')
    if (password.length < 8) campos.password = t('auth.atLeast8Characters')
    else if (new TextEncoder().encode(password).length > 72) campos.password = t('auth.citizenPasswordLimit')
    if (password !== confirmation) campos.confirmation = t('auth.passwordsDoNotMatch')
    setErrors(campos)
    if (Object.keys(campos).length) return

    setCargando(true)
    setError('')
    setOfrecerReactivacion(false)
    try {
      await registrarCiudadano({ dni, mail: mail.trim(), contrasena: password, confirmarContrasena: confirmation })
      setRegistrado(true)
      await identidadCiudadano.accederRegistro(mail.trim(), password)
      navigate('verify-citizen')
    } catch (err) {
      const mensaje = (err as Error).message
      if (mensaje === 'Reactivar cuenta') setOfrecerReactivacion(true)
      else setError(mensaje)
    } finally {
      setCargando(false)
      setPassword('')
      setConfirmation('')
    }
  }

  async function reactivar(event: React.FormEvent) {
    event.preventDefault()
    if (cargando || !password) return
    setCargando(true)
    setError('')
    try {
      const cuenta = await reactivarCiudadano(dni, mail.trim(), password)
      setReactivando(false)
      if (cuenta.estado === 'REGISTRADO') {
        setReactivada(true)
      } else {
        setRegistrado(true)
        await identidadCiudadano.accederRegistro(mail.trim(), password)
        navigate('verify-citizen')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setCargando(false)
      setPassword('')
    }
  }

  return (
    <div className="min-h-screen px-5 sm:px-8 pt-24 pb-20">
      <Stepper steps={pasosRegistroCiudadano()} current={1} />
      <div className="mx-auto mt-10 w-full max-w-[560px]">
        <Card>
          <h1 className="text-[26px] sm:text-[28px] font-bold leading-tight">{t('auth.createYourAbogaciaAccount')}</h1>
          {reactivada ? (
            <AccountReactivation mode="success" onContinue={() => navigate('login')} />
          ) : reactivando ? (
            <AccountReactivation mode="password" id="rc-previousPassword" password={password} onPasswordChange={setPassword}
              loading={cargando} onSubmit={reactivar} onCancel={() => { setReactivando(false); setPassword(''); setError('') }} />
          ) : ofrecerReactivacion ? (
            <AccountReactivation mode="offer" onContinue={() => { setOfrecerReactivacion(false); setReactivando(true) }}
              onCancel={() => setOfrecerReactivacion(false)} />
          ) : registrado ? (
            <button type="button" onClick={() => navigate('verify-citizen')} className="btn btn-primary btn-lg w-full mt-6">
              {t('auth.citizenResume')}
            </button>
          ) : (
            <form onSubmit={registrar} className="mt-6 space-y-4" noValidate>
              <SectionLabel>{t('auth.citizenRegistrationDetails')}</SectionLabel>
              <Field label="DNI" id="rc-dni" value={dni} onChange={v => setDni(v.replace(/\D/g, '').slice(0, 8))} error={errors.dni} placeholder="12345678" />
              <Field label="Email" id="rc-email" type="email" value={mail} onChange={setMail} error={errors.mail} placeholder="laura.garcia@gmail.com" autoComplete="email" />
              <Field label={t('auth.password')} id="rc-password" type="password" value={password} onChange={setPassword} error={errors.password} placeholder={t('auth.atLeast8Characters')} autoComplete="new-password" />
              <Field label={t('auth.confirmPassword')} id="rc-confirmPassword" type="password" value={confirmation} onChange={setConfirmation} error={errors.confirmation} placeholder={t('auth.repeatYourPassword')} autoComplete="new-password" />
              <Notice kind="info" title={t('auth.citizenIdentityStep')}>{t('auth.citizenIdentityNext')}</Notice>
              <button type="submit" disabled={cargando} className="btn btn-primary btn-lg w-full">
                {cargando ? t('auth.citizenCreating') : t('auth.createAccount')}
              </button>
            </form>
          )}
          {error && <div className="mt-4"><Notice kind="err" title={t('auth.citizenCannotContinue')}>{error}</Notice></div>}
          <p className="mt-6 text-sm text-ink-2 text-center">
            {t('auth.alreadyHaveAnAccount')} <button type="button" onClick={() => navigate('login')} className="link">{t('auth.signIn')}</button>
            {' ? '}<button type="button" onClick={() => navigate('verify-citizen')} className="link">{t('auth.citizenResume')}</button>
          </p>
        </Card>
      </div>
    </div>
  )
}
