import assert from "node:assert/strict";
import { test } from "node:test";
import { confirmarRegistro, reactivarCiudadano, registrarCiudadano } from "./ciudadanoService.js";

test("confirma con el correo de la cuenta y conserva los ceros iniciales", async (t) => {
    const respuesta = t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url, "http://localhost:8080/api/ciudadanos/confirmar");
        assert.equal(options.method, "POST");
        assert.deepEqual(JSON.parse(options.body), { mail: "laura@example.com", codigo: "012345" });
        return Response.json({ correoConfirmado: true });
    });

    assert.deepEqual(await confirmarRegistro("laura@example.com", "012345"), { correoConfirmado: true });
    respuesta.mock.mockImplementation(async () => Response.json({ error: "Código inválido." }, { status: 400 }));
    await assert.rejects(confirmarRegistro("laura@example.com", "012345"), /Código inválido/);
});

test("el alta inicial envia solo DNI, email y las dos contraseñas", async (t) => {
    const alta = { dni: "12345678", mail: "laura@example.com", contrasena: "fixture-clave", confirmarContrasena: "fixture-clave" };
    t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url, "http://localhost:8080/api/ciudadanos");
        assert.equal(options.method, "POST");
        assert.deepEqual(JSON.parse(options.body), alta);
        return Response.json({ estado: "PENDIENTE", correoConfirmado: false }, { status: 201 });
    });
    assert.deepEqual(await registrarCiudadano(alta), { estado: "PENDIENTE", correoConfirmado: false });
});

test("reactiva con las credenciales anteriores de la cuenta", async (t) => {
    t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url, "http://localhost:8080/api/ciudadanos/verificacion/reactivar");
        assert.equal(options.method, "POST");
        assert.deepEqual(JSON.parse(options.body), { dni: "12345678", mail: "laura@example.com", contrasena: "clave-anterior" });
        return Response.json({ estado: "REGISTRADO" });
    });
    assert.deepEqual(await reactivarCiudadano("12345678", "laura@example.com", "clave-anterior"), { estado: "REGISTRADO" });
});
