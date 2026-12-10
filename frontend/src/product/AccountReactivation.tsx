import type { FormEvent } from 'react'
import { t } from '../i18n/core'
import { Field, Notice } from '../ui'

type Props =
  | { mode: 'offer'; onContinue: () => void; onCancel: () => void }
  | { mode: 'password'; id: string; password: string; onPasswordChange: (value: string) => void;
      loading: boolean; onSubmit: (event: FormEvent) => void; onCancel: () => void }
  | { mode: 'success'; onContinue: () => void }

export function AccountReactivation(props: Props) {
  if (props.mode === 'offer') return (
    <div className="mt-6 space-y-4">
      <p>La cuenta asociada a este DNI y correo está dada de baja.</p>
      <button type="button" className="btn btn-primary btn-lg w-full" onClick={props.onContinue}>Reactivar cuenta</button>
      <button type="button" className="link" onClick={props.onCancel}>Cambiar DNI o correo</button>
    </div>
  )
  if (props.mode === 'password') return (
    <form onSubmit={props.onSubmit} className="mt-6 space-y-4">
      <p>Ingresá la contraseña anterior de tu cuenta.</p>
      <Field label="Contraseña anterior" id={props.id} type="password" value={props.password}
        onChange={props.onPasswordChange} autoComplete="current-password" />
      <button type="submit" disabled={props.loading || !props.password} className="btn btn-primary btn-lg w-full">Reactivar cuenta</button>
      <button type="button" disabled={props.loading} className="link" onClick={props.onCancel}>{t('auth.cancel')}</button>
    </form>
  )
  return (
    <div className="mt-6 space-y-4">
      <Notice kind="ok" title="Tu cuenta se reactivó" />
      <button type="button" onClick={props.onContinue} className="btn btn-primary btn-lg w-full">{t('auth.signIn')}</button>
    </div>
  )
}
