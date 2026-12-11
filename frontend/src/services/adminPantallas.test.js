import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

test('rutas administrativas protegen el contenido y muestran formularios y carga accesibles', async () => {
    const entry = 'virtual:admin-render-test';
    const context = 'virtual:admin-test-context';
    const component = fileURLToPath(new URL('../pages/Admin.tsx', import.meta.url)).replaceAll('\\', '/');
    const result = await build({
        configFile: false, logLevel: 'silent', plugins: [
            { name: 'admin-render-fixture', enforce: 'pre',
                resolveId(id) {
                    if (id.endsWith(entry)) return entry;
                    if (id === context) return id;
                    if (id.endsWith('/AuthContext') || id.endsWith('/AuthContext.jsx')) return context;
                },
                load(id) {
                    if (id === context) return 'let sesion; export function setSesion(value) { sesion = value; } export function useSesion() { return sesion; }';
                    if (id === entry) return `
                        import React from 'react';
                        import { renderToStaticMarkup } from 'react-dom/server.node';
                        import { MemoryRouter } from 'react-router-dom';
                        import { AdminProtegido, AdminPanel, AdminAbogados, AdminIdentidad, AdminCiudadanos, AdminPerfil } from ${JSON.stringify(component)};
                        import { AdminUsuarios, AdminPadron } from ${JSON.stringify(component.replace('/Admin.tsx', '/AdminGestion.tsx'))};
                        import { AdminMatriculas, AdminModeracion } from ${JSON.stringify(component.replace('/Admin.tsx', '/AdminRevision.tsx'))};
                        import { setSesion } from '${context}';
                        export function render(sesion, vista) {
                            setSesion(sesion);
                            const Content = { panel: AdminPanel, abogados: AdminAbogados, identidad: AdminIdentidad, usuarios: AdminUsuarios, padron: AdminPadron, ciudadanos: AdminCiudadanos, matriculas: AdminMatriculas, moderacion: AdminModeracion, perfil: AdminPerfil }[vista];
                            return renderToStaticMarkup(React.createElement(MemoryRouter, null,
                                React.createElement(AdminProtegido, null, React.createElement(Content))));
                        }
                    `;
                },
            }, react(),
        ],
        define: { 'process.env.NODE_ENV': JSON.stringify('production') },
        build: { write: false, minify: false, lib: { entry, formats: ['es'] },
            rolldownOptions: { external: ['stream', 'util', 'async_hooks', 'crypto', 'node:stream', 'node:util', 'node:async_hooks', 'node:crypto'] } },
    });
    const output = Array.isArray(result) ? result[0] : result;
    const code = `import { createRequire } from 'node:module'; const require = createRequire(${JSON.stringify(import.meta.url)});\n${output.output[0].code}\n//# sourceURL=admin-render-test.js`;
    const { render } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
    for (const sesion of [null, { rol: 'CIUDADANO', expiresAt: Date.now() + 60000 }, { rol: 'ABOGADO', expiresAt: Date.now() + 60000 }]) {
        assert.ok(!render(sesion, 'panel').includes('cuentas en total'));
        assert.ok(!render(sesion, 'abogados').includes('Nombre, apellido o matrícula'));
        assert.ok(!render(sesion, 'identidad').includes('Buscar verificaciones'));
        assert.ok(!render(sesion, 'usuarios').includes('Buscar usuarios'));
        assert.ok(!render(sesion, 'padron').includes('Archivo del padrón'));
        for (const vista of ['ciudadanos', 'matriculas', 'moderacion', 'perfil']) assert.ok(!render(sesion, vista).includes('aria-haspopup="menu"'), vista);
        if (sesion) {
            const denegado = render(sesion, 'panel');
            assert.match(denegado, /Acceso exclusivo para administradores/);
            assert.match(denegado, /Cerrar sesión e ingresar como administrador/);
            assert.match(denegado, sesion.rol === 'ABOGADO' ? /como <strong>abogado/ : /como <strong>ciudadano/);
        }
    }
    const admin = { rol: 'ADMIN', expiresAt: Date.now() + 60000 };
    const panel = render(admin, 'panel');
    assert.match(panel, /Panel de control/);
    assert.equal((panel.match(/Cargando indicadores/g) || []).length, 2);
    const listado = render(admin, 'abogados');
    for (const label of ['Nombre, apellido o matrícula', 'Estado de cuenta', 'Identidad', 'Matrícula', 'Resultados por página', 'Cargando abogados']) assert.ok(listado.includes(label));
    assert.match(render(admin, 'usuarios'), /Buscar usuarios/);
    assert.match(render(admin, 'usuarios'), /Estado de cuenta/);
    for (const kpi of ['Ciudadanos registrados', 'Abogados registrados', 'Cuentas activas', 'Suspendidas', 'Dadas de baja']) assert.ok(panel.includes(kpi), kpi);
    assert.match(render(admin, 'padron'), /Archivo del padrón/);
    for (const item of ['Ciudadanos', 'Matrículas', 'Estados de cuenta', 'Moderación', 'aria-haspopup="menu"']) assert.ok(panel.includes(item), item);
    assert.match(panel, /Requiere atención/);
    const ciudadanosVista = render(admin, 'ciudadanos');
    for (const label of ['Ciudadanos registrados', 'Nombre o apellido', 'Estado de cuenta', 'Identidad', 'Sin resultado', 'Cargando ciudadanos']) assert.ok(ciudadanosVista.includes(label), label);
    const matriculasVista = render(admin, 'matriculas');
    for (const label of ['Validación de matrículas profesionales', 'Pendientes de revisión', 'Rechazadas', 'aria-selected="true"']) assert.ok(matriculasVista.includes(label), label);
    const moderacionVista = render(admin, 'moderacion');
    for (const label of ['Moderación de contenido', 'Publicadas', 'Ocultas', 'Cargando valoraciones']) assert.ok(moderacionVista.includes(label), label);
    const perfilVista = render(admin, 'perfil');
    for (const label of ['Mi perfil', 'Modificación de datos', 'ADMIN_PASSWORD_HASH']) assert.ok(perfilVista.includes(label), label);
    assert.match(render(admin, 'padron'), /Confirmo que quiero reemplazar/);
    const previous = globalThis.window;
    globalThis.window = { location: { search: '' } };
    try {
        const identidad = render(admin, 'identidad');
        assert.match(identidad, /no inicia verificaciones ni modifica resultados/);
        assert.match(identidad, /Resultado/);
        assert.match(identidad, /Nombre o apellido/);
        assert.match(identidad, /Buscar verificaciones/);
        assert.match(identidad, /Buscando verificaciones/);
        assert.ok(!identidad.includes('Identificador de cuenta'));
        assert.ok(!identidad.includes('iframe'));
    } finally { globalThis.window = previous; }
});
