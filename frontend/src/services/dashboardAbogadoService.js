import { fetchAutenticado } from './authService.js';
import { dateKeyInZone } from '../i18n/dateTime.js';
const BASE = (import.meta.env?.VITE_ABOGADOS_URL ?? 'http://localhost:8082').replace(/\/+$/, '');
export async function consultarDashboard(recurso, filtros = {}, signal) {
    if (!/^(resumen|solicitudes|asesoramientos(?:\/\d+(?:\/pagos)?)?|por-area|por-periodo|valoraciones|ingresos\/(mensuales|por-asesoramiento))$/.test(recurso)) throw new Error('Consulta inválida.');
    const params = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v !== '' && v !== undefined));
    const response = await fetchAutenticado(`${BASE}/api/abogados/me/dashboard/${recurso}?${params}`, { signal });
    if (!response.ok) throw new Error(response.status === 404 ? 'Asesoramiento no encontrado.' : 'No pudimos consultar el dashboard. Intentá nuevamente.');
    return response.json();
}
export function periodoDashboard(periodo, ahora = new Date()) {
    const hasta = dateKeyInZone(ahora, 'America/Argentina/Buenos_Aires');
    const desde = new Date(`${hasta}T00:00:00Z`);
    if (periodo === '30') desde.setUTCDate(desde.getUTCDate() - 29);
    else {
        const dia = desde.getUTCDate();
        desde.setUTCDate(1);
        desde.setUTCMonth(desde.getUTCMonth() - Number(periodo));
        const ultimo = new Date(Date.UTC(desde.getUTCFullYear(), desde.getUTCMonth() + 1, 0)).getUTCDate();
        desde.setUTCDate(Math.min(dia, ultimo));
    }
    return { desde: desde.toISOString().slice(0, 10), hasta };
}
