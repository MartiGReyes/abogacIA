// Prototipos de interfaz US33–US38 a partir de la app real (entorno EP06, datos ficticios).
// Uso (desde la raíz, con EP06 levantado en http://localhost:5180):
//   $env:EP06_ADMIN_PASSWORD='...'; node docs/prototipos/capturar.mjs
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('@playwright/test')
const BASE = process.env.EP06_URL || 'http://localhost:5180'
const SALIDA = path.dirname(fileURLToPath(import.meta.url))
const clave = process.env.EP06_ADMIN_PASSWORD
if (!clave) throw new Error('Definí EP06_ADMIN_PASSWORD')

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1, locale: 'es-AR', timezoneId: 'America/Argentina/Cordoba' })
// Franja propia del entorno aislado: no forma parte de la interfaz real.
const limpiar = () => page.addStyleTag({ content: 'body > #root > div > header.fixed { display: none !important } .admin-workspace { padding-top: 2rem !important }' })
const foto = async (nombre, opciones = {}) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SALIDA, `${nombre}.png`), fullPage: true, ...opciones }); console.log('✓', nombre) }
const ir = async ruta => { await page.goto(BASE + ruta); await limpiar(); await page.waitForLoadState('networkidle') }

// Acceso (US33: solo administradores)
await ir('/admin/iniciar-sesion')
await foto('US33-0-acceso-administrador')
await page.fill('#email', process.env.EP06_ADMIN_MAIL || 'admin.ep06@example.com')
await page.fill('#password', clave)
await page.locator('button[type=submit]').click()
await page.waitForURL(/\/admin$/)

// US33 · Panel de control
await ir('/admin')
await page.getByText('cuentas en total').first().waitFor()
await foto('US33-1-panel-de-control')

// US34 · Abogados registrados
await ir('/admin/abogados')
await page.getByText('abogados encontrados').waitFor()
await page.getByLabel('Resultados por página').selectOption('10')
await page.getByRole('button', { name: 'Buscar', exact: true }).click()
await page.getByText('Página 1 de 5').waitFor()
await foto('US34-1-listado-abogados')
await page.fill('input[placeholder^="Ej.:"]', '10-901')
await page.getByRole('button', { name: 'Buscar', exact: true }).click()
await page.getByText('1 abogado encontrado').waitFor()
await foto('US34-2-busqueda-por-matricula')
await page.getByRole('button', { name: /Ver ficha/ }).first().click()
await page.getByText('Historial administrativo').waitFor()
await page.waitForTimeout(400)
await foto('US34-3-ficha-del-abogado', { fullPage: false })
await page.keyboard.press('Escape')
await page.fill('input[placeholder^="Ej.:"]', 'zzz')
await page.getByRole('button', { name: 'Buscar', exact: true }).click()
await page.getByText('No se encontraron abogados').waitFor()
await foto('US34-4-sin-resultados')

// US35 · Suspender cuenta
await ir('/admin/usuarios')
await page.getByLabel('Tipo de cuenta').selectOption('abogados')
await page.getByLabel('Estado de cuenta').selectOption('REGISTRADO')
await page.getByText('cuentas encontradas').waitFor()
await foto('US35-1-seleccion-de-usuario')
await page.getByRole('button', { name: /^Suspender la cuenta/ }).first().click()
await page.getByText('Confirmar suspensión').waitFor()
await foto('US35-2-confirmacion-suspension', { fullPage: false })
await page.getByRole('button', { name: 'Sí, suspender' }).click()
await page.getByText('fue suspendida correctamente').waitFor()
await foto('US35-3-suspension-exitosa')

// US36 · Rehabilitar cuenta
await ir('/admin/usuarios?estado=SUSPENDIDO')
await page.getByLabel('Tipo de cuenta').selectOption('abogados')
await page.getByText('cuentas encontradas').waitFor()
await foto('US36-1-cuentas-suspendidas')
await page.getByRole('button', { name: /^Historial/ }).first().click()
await page.locator('.admin-timeline').waitFor()
await foto('US36-2-historial-de-la-cuenta', { fullPage: false })
await page.keyboard.press('Escape')
await page.getByRole('button', { name: /^Rehabilitar la cuenta/ }).first().click()
await page.getByText('Confirmar rehabilitación').waitFor()
await foto('US36-3-confirmacion-rehabilitacion', { fullPage: false })
await page.getByRole('button', { name: 'Sí, rehabilitar' }).click()
await page.getByText('fue rehabilitada').waitFor()
await foto('US36-4-rehabilitacion-exitosa')

// US37 · Verificaciones de identidad
await ir('/admin/identidad?tipo=abogados')
await page.getByText(/verificaciones?$/).first().waitFor()
await foto('US37-1-listado-verificaciones')
await page.getByLabel('Resultado').selectOption('PENDIENTE')
await page.waitForLoadState('networkidle')
await foto('US37-2-filtro-pendientes')
await page.getByRole('button', { name: /Ver detalle/ }).first().click()
await page.getByText('Resultado informado por Didit').waitFor()
await page.waitForTimeout(400)
await foto('US37-3-detalle-verificacion-pendiente', { fullPage: false })

// US38 · Padrón profesional
await ir('/admin/padron')
await page.getByText(/filas de evidencia|Sin padrón/).first().waitFor({ timeout: 10000 }).catch(() => {})
await foto('US38-1-actualizar-padron')

// Vista móvil del panel
await page.setViewportSize({ width: 390, height: 844 })
await ir('/admin')
await page.getByText('cuentas en total').first().waitFor()
await foto('US33-2-panel-movil')

await browser.close()
