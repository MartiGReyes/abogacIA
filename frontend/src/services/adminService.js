import { fetchAutenticado } from './authService.js';

export const puedeAdministrar = sesion => sesion?.rol === 'ADMIN' && sesion.expiresAt > Date.now();

export function crearServicioAdmin({ solicitar = fetchAutenticado,
    ciudadanos = import.meta.env?.VITE_ADMIN_CIUDADANOS_URL ?? 'http://localhost:8080',
    abogados = import.meta.env?.VITE_ADMIN_ABOGADOS_URL ?? 'http://localhost:8082' } = {}) {
    async function leer(base, ruta, signal) {
        let response;
        try {
            response = await solicitar(`${base.replace(/\/+$/, '')}/api/admin/${ruta}`, {
                method: 'GET', cache: 'no-store',
                signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
            });
        } catch (error) {
            if (signal?.aborted) throw error;
            throw new Error('No se pudo consultar el servicio administrativo. Revisá tu sesión y reintentá.');
        }
        if (!response.ok) throw new Error(response.status === 404 ? 'Cuenta no encontrada.' : 'No se pudo completar la consulta administrativa.');
        const body = await response.json().catch(() => null);
        if (!body || typeof body !== 'object') throw new Error('Respuesta administrativa inválida.');
        return body;
    }
    async function escribir(base, ruta, body, json = true, propios = {}) {
        let response;
        try {
            response = await solicitar(`${base.replace(/\/+$/, '')}/api/admin/${ruta}`, {
                method: 'POST', cache: 'no-store',
                ...(json ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { body }),
                signal: AbortSignal.timeout(60000),
            });
        } catch {
            throw new Error('No se pudo confirmar el resultado. Actualizá el listado o el estado del padrón antes de reintentar.');
        }
        if (!response.ok) {
            const mensajes = {
                400: 'Revisá la confirmación y el formato del archivo o la cuenta seleccionada.',
                401: 'La sesión venció. Volvé a iniciar sesión.',
                403: 'No tenés permiso para realizar esta operación.',
                404: 'Cuenta no encontrada.',
                409: 'El estado de la cuenta cambió o no permite esta operación. Actualizá el listado.',
                413: 'El archivo supera el máximo de 8 MiB.',
            };
            throw new Error(propios[response.status] || mensajes[response.status] || 'No se pudo confirmar la operación. Consultá el estado antes de reintentar.');
        }
        const data = await response.json().catch(() => null);
        if (!data || typeof data !== 'object') throw new Error('Respuesta inválida. Consultá el estado antes de reintentar.');
        return data;
    }
    function validarCuenta(tipo, id) {
        if (!['ciudadanos', 'abogados'].includes(tipo) || !/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id)))
            throw new Error('Ingresá un identificador de cuenta válido.');
    }
    return {
        cambiarCuenta(tipo, id, accion, confirmacion) {
            validarCuenta(tipo, id);
            if (!['suspender', 'rehabilitar'].includes(accion) || confirmacion !== true)
                throw new Error('Confirmá la operación sobre la cuenta seleccionada.');
            return escribir(tipo === 'ciudadanos' ? ciudadanos : abogados, `${tipo}/${id}/${accion}`, { confirmacion: true });
        },
        /** 3.4.2.2: ficha del ciudadano, sin datos personales sensibles. */
        detalleCiudadano(id, signal) {
            validarCuenta('ciudadanos', id);
            return leer(ciudadanos, `ciudadanos/${id}`, signal);
        },
        /** 3.4.2.4: matrícula frente al padrón y revisión manual de los casos ambiguos. */
        matricula(id, signal) {
            validarCuenta('abogados', id);
            return leer(abogados, `abogados/${id}/matricula`, signal);
        },
        revisarMatricula(id, decision, motivo, confirmacion) {
            validarCuenta('abogados', id);
            if (!['APROBAR', 'RECHAZAR'].includes(decision) || confirmacion !== true) throw new Error('Confirmá la decisión sobre la matrícula.');
            const texto = String(motivo ?? '').trim();
            if (decision === 'RECHAZAR' && texto.length < 5) throw new Error('Indicá el motivo del rechazo (al menos 5 caracteres).');
            if (texto.length > 500) throw new Error('El motivo admite hasta 500 caracteres.');
            return escribir(abogados, `abogados/${id}/matricula`, { confirmacion: true, decision, motivo: texto || null }, true, {
                400: 'Revisá la decisión y el motivo indicado.',
                409: 'El padrón ya determina el resultado de esta matrícula o la cuenta cambió. Actualizá la información.',
            });
        },
        /** 3.4.2.6: moderación de valoraciones publicadas. */
        valoraciones(filtros = {}, signal) {
            const params = new URLSearchParams();
            for (const campo of ['q', 'estado', 'pagina', 'tamano']) {
                if (filtros[campo] !== undefined && filtros[campo] !== '') params.set(campo, filtros[campo]);
            }
            return leer(abogados, `abogados/valoraciones?${params}`, signal);
        },
        valoracion(id, signal) {
            if (!/^[1-9]\d*$/.test(String(id))) throw new Error('Identificador de valoración inválido.');
            return leer(abogados, `abogados/valoraciones/${id}`, signal);
        },
        moderar(id, accion, motivo, confirmacion) {
            if (!/^[1-9]\d*$/.test(String(id))) throw new Error('Identificador de valoración inválido.');
            if (!['ocultar', 'restaurar'].includes(accion) || confirmacion !== true) throw new Error('Confirmá la acción de moderación.');
            const texto = String(motivo ?? '').trim();
            if (accion === 'ocultar' && (texto.length < 5 || texto.length > 500)) throw new Error('Indicá el motivo de la moderación (5 a 500 caracteres).');
            return escribir(abogados, `abogados/valoraciones/${id}/${accion}`, { confirmacion: true, motivo: accion === 'ocultar' ? texto : null }, true, {
                400: 'Revisá el motivo de la moderación.',
                404: 'La valoración ya no existe.',
                409: 'La valoración ya estaba en ese estado. Actualizá el listado.',
            });
        },
        padron(signal) { return leer(abogados, 'abogados/padron', signal); },
        actualizarPadron(archivo, confirmacion) {
            if (!archivo || !/\.xlsx$/i.test(archivo.name) || archivo.size === 0 || archivo.size > 8 * 1024 * 1024)
                throw new Error('Seleccioná un archivo .xlsx de hasta 8 MiB.');
            if (confirmacion !== true) throw new Error('Confirmá el reemplazo del padrón.');
            const form = new FormData(); form.append('archivo', archivo); form.append('confirmacion', 'true');
            return escribir(abogados, 'abogados/padron', form, false, {
                400: 'El archivo no tiene el formato del padrón de Córdoba Capital (hojas Hoja1 a Hoja5) o está dañado. El padrón actual no se modificó.',
            });
        },
        indicadores(tipo, signal) {
            if (!['ciudadanos', 'abogados'].includes(tipo)) throw new Error('Tipo de cuenta inválido.');
            return leer(tipo === 'ciudadanos' ? ciudadanos : abogados, `${tipo}/indicadores`, signal);
        },
        abogados(filtros = {}, signal) {
            const params = new URLSearchParams();
            for (const campo of ['q', 'estado', 'identidad', 'matricula', 'pagina', 'tamano']) {
                if (filtros[campo] !== undefined && filtros[campo] !== '') params.set(campo, filtros[campo]);
            }
            return leer(abogados, `abogados?${params}`, signal);
        },
        ciudadanos(filtros = {}, signal) {
            const params = new URLSearchParams();
            for (const campo of ['q', 'estado', 'identidad', 'pagina', 'tamano']) {
                if (filtros[campo] !== undefined && filtros[campo] !== '') params.set(campo, filtros[campo]);
            }
            return leer(ciudadanos, `ciudadanos?${params}`, signal);
        },
        /** US34: ficha profesional de un abogado, sin datos sensibles. */
        detalleAbogado(id, signal) {
            validarCuenta('abogados', id);
            return leer(abogados, `abogados/${id}`, signal);
        },
        /** US35/US36: suspensiones y rehabilitaciones registradas para la cuenta. */
        historial(tipo, id, signal) {
            validarCuenta(tipo, id);
            return leer(tipo === 'ciudadanos' ? ciudadanos : abogados, `${tipo}/${id}/historial`, signal);
        },
        /** US37: verificaciones de identidad registradas desde Didit. */
        verificaciones(tipo, filtros = {}, signal) {
            if (!['ciudadanos', 'abogados'].includes(tipo)) throw new Error('Tipo de cuenta inválido.');
            const params = new URLSearchParams();
            for (const campo of ['q', 'resultado', 'pagina', 'tamano']) {
                if (filtros[campo] !== undefined && filtros[campo] !== '') params.set(campo, filtros[campo]);
            }
            return leer(tipo === 'ciudadanos' ? ciudadanos : abogados, `${tipo}/verificaciones?${params}`, signal);
        },
        identidad(tipo, id, signal) {
            if (!['ciudadanos', 'abogados'].includes(tipo) || !/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id)))
                throw new Error('Ingresá un identificador de cuenta válido.');
            return leer(tipo === 'ciudadanos' ? ciudadanos : abogados, `${tipo}/${id}/identidad`, signal);
        },
    };
}
export const adminService = crearServicioAdmin();
