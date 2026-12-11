import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearServicioAdmin, puedeAdministrar } from './adminService.js';

test('solo una sesión ADMIN vigente habilita la navegación administrativa', () => {
    for (const rol of ['CIUDADANO', 'ABOGADO', 'admin', undefined]) {
        assert.equal(puedeAdministrar({ rol, expiresAt: Date.now() + 60000 }), false);
    }
    assert.equal(puedeAdministrar(null), false);
    assert.equal(puedeAdministrar({ rol: 'ADMIN', expiresAt: Date.now() - 1 }), false);
    assert.equal(puedeAdministrar({ rol: 'ADMIN', expiresAt: Date.now() + 60000 }), true);
});

test('consultas de lectura usan GET, no-store, filtros codificados y orígenes configurables', async () => {
    const calls = [];
    const api = crearServicioAdmin({ ciudadanos: 'http://prueba-ciudadanos/', abogados: 'http://prueba-abogados/',
        solicitar: async (url, options) => { calls.push({ url, options }); return Response.json({ total: 0 }); },
    });
    await api.indicadores('ciudadanos');
    await api.indicadores('abogados');
    await api.abogados({ q: 'Ana & Pérez', estado: 'REGISTRADO', identidad: 'APROBADA', matricula: 'VALIDADA', pagina: 2, tamano: 10, token: 'NO-INCLUIR' });
    await api.identidad('abogados', 7);
    await api.identidad('ciudadanos', 8);
    assert.equal(calls[0].url, 'http://prueba-ciudadanos/api/admin/ciudadanos/indicadores');
    assert.equal(calls[1].url, 'http://prueba-abogados/api/admin/abogados/indicadores');
    const listado = new URL(calls[2].url);
    assert.equal(listado.searchParams.get('q'), 'Ana & Pérez');
    assert.equal(listado.searchParams.get('pagina'), '2');
    assert.equal(listado.searchParams.get('tamano'), '10');
    assert.equal(listado.searchParams.has('token'), false);
    assert.equal(calls[3].url, 'http://prueba-abogados/api/admin/abogados/7/identidad');
    assert.equal(calls[4].url, 'http://prueba-ciudadanos/api/admin/ciudadanos/8/identidad');
    for (const { options } of calls) {
        assert.equal(options.method, 'GET'); assert.equal(options.cache, 'no-store');
        assert.ok(options.signal instanceof AbortSignal); assert.equal(options.body, undefined);
    }
});

test('rechaza tipos e identificadores inválidos sin hacer solicitudes', () => {
    const api = crearServicioAdmin({ solicitar: () => assert.fail('No debe consultar') });
    for (const id of [-1, 0, '../indicadores', '1/identidad', '1e3', '9007199254740993']) {
        assert.throws(() => api.identidad('ciudadanos', id), /identificador/);
    }
    assert.throws(() => api.identidad('ADMIN', 1), /identificador/);
    assert.throws(() => api.indicadores('ADMIN'), /Tipo/);
});

test('errores de red, permisos, cuenta inexistente y JSON inválido son recuperables y no exponen cuerpos', async () => {
    for (const status of [403, 404, 500]) {
        const api = crearServicioAdmin({ solicitar: async () => new Response('SECRET-BACKEND', { status }) });
        await assert.rejects(api.indicadores('abogados'), error => !error.message.includes('SECRET') && /consulta|encontrada/.test(error.message));
    }
    const offline = crearServicioAdmin({ solicitar: async () => { throw new Error('SECRET-CONNECTION'); } });
    await assert.rejects(offline.indicadores('ciudadanos'), /No se pudo consultar/);
    const invalid = crearServicioAdmin({ solicitar: async () => new Response('not-json') });
    await assert.rejects(invalid.indicadores('ciudadanos'), /inválida/);
});

test('cancelación de consultas anteriores se propaga a la solicitud', async () => {
    const controller = new AbortController();
    const api = crearServicioAdmin({ solicitar: async (_, options) => {
        controller.abort();
        assert.equal(options.signal.aborted, true);
        throw new DOMException('Cancelada', 'AbortError');
    } });
    await assert.rejects(api.indicadores('ciudadanos', controller.signal), { name: 'AbortError' });
});

test('US34/US35/US37: ficha, historial y verificaciones apuntan al servicio correcto y validan parámetros', async () => {
    const calls = [];
    const api = crearServicioAdmin({ ciudadanos: 'http://c', abogados: 'http://a',
        solicitar: async (url, options) => { calls.push({ url, options }); return Response.json(url.includes('historial') ? [] : { total: 0 }); },
    });
    await api.detalleAbogado(7);
    await api.historial('ciudadanos', 3);
    await api.historial('abogados', 4);
    await api.verificaciones('ciudadanos', { q: 'Ana', resultado: 'PENDIENTE', pagina: 1, tamano: 20, token: 'NO' });
    await api.ciudadanos({ estado: 'SUSPENDIDO' });
    assert.equal(calls[0].url, 'http://a/api/admin/abogados/7');
    assert.equal(calls[1].url, 'http://c/api/admin/ciudadanos/3/historial');
    assert.equal(calls[2].url, 'http://a/api/admin/abogados/4/historial');
    const v = new URL(calls[3].url);
    assert.equal(v.pathname, '/api/admin/ciudadanos/verificaciones');
    assert.equal(v.searchParams.get('resultado'), 'PENDIENTE');
    assert.equal(v.searchParams.has('token'), false);
    assert.equal(new URL(calls[4].url).searchParams.get('estado'), 'SUSPENDIDO');
    assert.ok(calls.every(c => c.options.method === 'GET'));
    assert.throws(() => api.detalleAbogado('7; drop'), /identificador/);
    assert.throws(() => api.historial('admin', 1), /identificador/);
    assert.throws(() => api.verificaciones('otros'), /inválido/);
});

test('3.4.2.2/3.4.2.4/3.4.2.6: ficha de ciudadano, revisión de matrícula y moderación', async () => {
    const calls = [];
    const api = crearServicioAdmin({ ciudadanos: 'http://c', abogados: 'http://a',
        solicitar: async (url, options) => { calls.push({ url, options }); return Response.json({ id: 1 }); },
    });
    await api.detalleCiudadano(5);
    await api.ciudadanos({ identidad: 'SIN_RESULTADO' });
    await api.matricula(7);
    await api.revisarMatricula(7, 'APROBAR', '', true);
    await api.revisarMatricula(7, 'RECHAZAR', '  Otra persona en el padrón  ', true);
    await api.valoraciones({ q: 'estafa', estado: 'OCULTA', token: 'NO' });
    await api.moderar(3, 'ocultar', 'Lenguaje ofensivo', true);
    await api.moderar(3, 'restaurar', 'ignorado', true);
    assert.equal(calls[0].url, 'http://c/api/admin/ciudadanos/5');
    assert.equal(new URL(calls[1].url).searchParams.get('identidad'), 'SIN_RESULTADO');
    assert.equal(calls[2].url, 'http://a/api/admin/abogados/7/matricula');
    assert.deepEqual(JSON.parse(calls[3].options.body), { confirmacion: true, decision: 'APROBAR', motivo: null });
    assert.deepEqual(JSON.parse(calls[4].options.body), { confirmacion: true, decision: 'RECHAZAR', motivo: 'Otra persona en el padrón' });
    assert.equal(calls[4].options.method, 'POST');
    const v = new URL(calls[5].url);
    assert.equal(v.pathname, '/api/admin/abogados/valoraciones');
    assert.equal(v.searchParams.get('estado'), 'OCULTA'); assert.equal(v.searchParams.has('token'), false);
    assert.equal(calls[6].url, 'http://a/api/admin/abogados/valoraciones/3/ocultar');
    assert.deepEqual(JSON.parse(calls[7].options.body), { confirmacion: true, motivo: null });
    assert.throws(() => api.revisarMatricula(7, 'RECHAZAR', 'no', true), /motivo/);
    assert.throws(() => api.revisarMatricula(7, 'APROBAR', '', false), /Confirmá/);
    assert.throws(() => api.moderar(3, 'ocultar', '', true), /motivo/);
    assert.throws(() => api.moderar('3/../x', 'ocultar', 'Motivo válido', true), /inválido/);
    assert.equal(calls.length, 8);
});

test('errores de revisión y moderación usan mensajes propios sin exponer el backend', async () => {
    const api = crearServicioAdmin({ solicitar: async () => new Response('SECRET', { status: 409 }) });
    await assert.rejects(api.revisarMatricula(7, 'APROBAR', '', true), e => /padrón ya determina/.test(e.message) && !e.message.includes('SECRET'));
    await assert.rejects(api.moderar(3, 'restaurar', '', true), e => /ya estaba/.test(e.message) && !e.message.includes('SECRET'));
});
