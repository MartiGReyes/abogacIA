import { fetchAutenticado } from "./authService.js";
import { crearServicioIdentidad } from "./identidadService.js";
import { adaptarPerfil } from './contactoService.js';
// The isolated development image uses "/" for same-origin Nginx requests.
const BASE = (import.meta.env?.VITE_ABOGADOS_URL ?? "http://localhost:8082").replace(/\/+$/, "");

export async function obtenerRecomendaciones(especialidad) {

    const params = new URLSearchParams();
    if (especialidad) params.set('especialidad', especialidad);
    let response;
    try {
        response = await fetch(`${BASE}/api/abogados/recomendaciones${params.size ? `?${params}` : ''}`, {
            signal: AbortSignal.timeout(15000),
        });
    } catch { throw new Error('No se pudo conectar con el servicio de abogados. Podés reintentar.'); }
    if (!response.ok) throw new Error('No se pudieron consultar los abogados. Podés reintentar.');
    const data = await response.json().catch(() => null);
    if (!Array.isArray(data) || data.some(a => !a || !Number.isSafeInteger(a.idAbogado)
        || typeof a.nombre !== 'string' || typeof a.apellido !== 'string'
        || !Array.isArray(a.especialidades) || a.especialidades.some(e => typeof e !== 'string')
        || typeof a.perfilPrueba !== 'boolean')) {
        throw new Error('El servicio de abogados devolvió una respuesta inválida.');
    }
    return data.map(adaptarPerfil);
}
async function enviar(ruta, datos) {
    let response;
    try {
        response = await fetch(`${BASE}/api/abogados${ruta}`, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos),
        });
    } catch { throw new Error("No se pudo conectar con el servicio de abogados."); }
    const resultado = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(resultado.error || "No se pudo completar la solicitud.");
    return resultado;
}
export const confirmarAbogado = (mail, codigo) => enviar("/confirmar", { mail, codigo });
export const reactivarAbogado = (dni, mail, contrasena) => enviar("/verificacion/reactivar", { dni, mail, contrasena });

export const identidadAbogado = crearServicioIdentidad(`${BASE}/api/abogados/verificacion`, "abogados", "abogacia-registro-temporal");
export const { accesoRegistroVigente, cerrarAccesoRegistro, avisoIdentidad,
    estadoIdentidad, consultarIdentidad, iniciarIdentidad, cerrarRegistroRemoto } = identidadAbogado;

/** Paso 1: DNI, correo y teléfono. Guarda el acceso temporal que sirve para Didit y para crear la cuenta. */
export const iniciarSolicitudAbogado = (dni, mail, nroCelular) => identidadAbogado.obtenerAcceso("solicitud", { dni, mail, nroCelular });
/** Paso 4: datos profesionales y contraseña. Nombre, nacimiento, género y domicilio los aporta Didit. */
export const crearCuentaAbogado = datos => identidadAbogado.enviar("cuenta", datos);

async function perfilAbogado(method = "GET", datos, ruta = "") {
    const response = await fetchAutenticado(`${BASE}/api/abogados/me${ruta}`, {
        method, headers: { "Content-Type": "application/json" },
        ...(datos ? { body: JSON.stringify(datos) } : {}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "No se pudo actualizar el perfil.");
    return data;
}
export const obtenerMiPerfilAbogado = () => perfilAbogado();
export const modificarMiPerfilAbogado = datos => perfilAbogado("PUT", datos);
export const guardarDniPrueba = dni => perfilAbogado('POST', { dni }, '/dni-prueba');
export const autorizarWhatsApp = permitido => perfilAbogado('POST', { permitido }, '/whatsapp');
export const guardarCelularWhatsApp = telefono => perfilAbogado('PUT', { telefono }, '/whatsapp/telefono');

export const darDeBajaAbogado = mail => perfilAbogado("POST", { mail, confirmacion: true }, "/baja");
