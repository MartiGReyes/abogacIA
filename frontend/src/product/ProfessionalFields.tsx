import { t } from "../i18n/core"
import localidades from "./localidades-ar.json"

// Catálogo de localidades de Argentina derivado de Georef.
const catalogo: Record<string, string[]> = localidades
const provincias = Object.keys(catalogo).sort((a, b) => a.localeCompare(b, "es"))

export function UbicacionProfesional({ id, provincia, localidad, onChange, errors }: {
  id: string
  provincia: string
  localidad: string
  onChange: (provincia: string, localidad: string) => void
  errors: Record<string, string>
}) {
  const opciones = catalogo[provincia] ?? []
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor={id + "-provincia"} className="label">{t("lawyers.province")} *</label>
        <select id={id + "-provincia"} className="field" required value={provincia}
          aria-invalid={!!errors.provincia} onChange={event => onChange(event.target.value, "")}>
          <option value="">{t("lawyers.selectProvince")}</option>
          {provincia && !provincias.includes(provincia) && <option>{provincia}</option>}
          {provincias.map(nombre => <option key={nombre}>{nombre}</option>)}
        </select>
        {errors.provincia && <p className="text-sm text-err">{errors.provincia}</p>}
      </div>
      <div>
        <label htmlFor={id + "-localidad"} className="label">{t("lawyers.locality")} *</label>
        <select id={id + "-localidad"} className="field" required value={localidad}
          disabled={!provincia} aria-invalid={!!errors.localidad} onChange={event => onChange(provincia, event.target.value)}>
          <option value="">{t("lawyers.selectLocality")}</option>
          {localidad && !opciones.includes(localidad) && <option>{localidad}</option>}
          {opciones.map(nombre => <option key={nombre}>{nombre}</option>)}
        </select>
        {errors.localidad && <p className="text-sm text-err">{errors.localidad}</p>}
      </div>
    </div>
  )
}

export function PreferenciasProfesionales({ mostrarHonorarios, primeraConsultaGratis, onChange }: {
  mostrarHonorarios: boolean
  primeraConsultaGratis: boolean
  onChange: (key: "mostrarHonorarios" | "primeraConsultaGratis", value: boolean) => void
}) {
  return (
    <div className="grid gap-3">
      {([
        ["mostrarHonorarios", "lawyers.showFees", mostrarHonorarios],
        ["primeraConsultaGratis", "lawyers.freeFirstConsultation", primeraConsultaGratis],
      ] as const).map(([key, label, checked]) => (
        <label key={key} className="relative flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-line p-3">
          <span>{t(label)}</span>
          <input type="checkbox" role="switch" checked={checked} onChange={event => onChange(key, event.target.checked)} className="peer absolute right-3 z-10 h-6 w-11 cursor-pointer opacity-0" />
          <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-[#657084] after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-[#166534] peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2" />
        </label>
      ))}
    </div>
  )
}
