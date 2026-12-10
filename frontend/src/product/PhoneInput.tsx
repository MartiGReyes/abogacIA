import type { InputHTMLAttributes } from "react"

const prefix = "+54"
const digits = (value: string) => value.trim().replace(/[\s().-]/g, "").replace(/^(?:\+54|0054)+/, "").replace(/\D/g, "")

export function telefonoConPrefijo(value?: string | null) {
  const number = digits(value ?? "").replace(/^54(?=(?:9[1-9][0-9]{9}|[1-9][0-9]{9})$)/, "")
  return number ? prefix + number : ""
}

export function PhoneInput({ id, value, onChange, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "value" | "onChange"> & {
  id: string
  value: string
  onChange: (value: string) => void
}) {
  const prefixId = id + "-prefix"
  return (
    <div className="relative min-w-0">
      <span id={prefixId} className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold">{prefix}</span>
      <input {...props} id={id} type="tel" inputMode="numeric" autoComplete="tel-national"
        style={{ paddingInlineStart: "3rem" }}
        aria-describedby={[prefixId, props["aria-describedby"]].filter(Boolean).join(" ")}
        value={digits(value)}
        onChange={event => {
          const number = digits(event.target.value).slice(0, 27)
          onChange(number ? prefix + number : "")
        }} />
    </div>
  )
}
