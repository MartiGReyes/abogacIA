package com.abogacia.microservicio_ciudadanos;

import java.time.Instant;
import java.util.Base64;
import javax.crypto.spec.SecretKeySpec;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.abogacia.microservicio_ciudadanos.repository.CiudadanoRepository;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class SeguridadTest {
    @Autowired WebApplicationContext context;
    @Autowired CiudadanoRepository repository;
    @Autowired com.abogacia.microservicio_ciudadanos.repository.EstadoRepository estados;
    @Autowired com.abogacia.microservicio_ciudadanos.repository.VerificacionIdentidadRepository verificaciones;
    @org.springframework.test.context.bean.override.mockito.MockitoBean com.abogacia.microservicio_ciudadanos.correo.InterfazCorreo correo;
    @Autowired org.springframework.security.crypto.password.PasswordEncoder passwords;
    MockMvc mvc;
    final String credenciales = "{\"mail\":\"ana@example.com\",\"contrasena\":\"clave-segura\"}";
    final String interno = "/api/interno/ciudadanos/validar-credenciales";
    final String registro = """
        {"dni":"12345678","mail":"ana@example.com","contrasena":"clave-segura","confirmarContrasena":"clave-segura"}
        """;
    final String perfil = """
        {"nombre":"Ana","apellido":"Perez","fechaNacimiento":"1990-01-01","mail":"ana@example.com","nroCelular":"+543511234567"}
        """;
    @BeforeEach void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        verificaciones.deleteAll();
        repository.deleteAll();
    }

    String token(String id, String rol, Instant expiration, String secret) {
        var key = new SecretKeySpec(Base64.getDecoder().decode(secret), "HmacSHA256");
        var encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(),
                JwtClaimsSet.builder().issuer("abogacia-auth").subject(id).claim("rol", rol)
                        .issuedAt(Instant.now().minusSeconds(600)).expiresAt(expiration).build())).getTokenValue();
    }
    String token(String id) {
        return token(id, "CIUDADANO", Instant.now().plusSeconds(600), "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
    }

    @Test void flujoCompletoYProteccionDeCuenta() throws Exception {
        mvc.perform(post("/api/ciudadanos").contentType(MediaType.APPLICATION_JSON).content(registro))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.contrasenaHash").doesNotExist());
        mvc.perform(post(interno).contentType(MediaType.APPLICATION_JSON).content(credenciales))
                .andExpect(status().isUnauthorized());
        mvc.perform(post(interno).with(httpBasic("test-service", "incorrecta"))
                .contentType(MediaType.APPLICATION_JSON).content(credenciales)).andExpect(status().isUnauthorized());
        mvc.perform(post(interno).with(httpBasic("test-service", "test-only-password"))
                .contentType(MediaType.APPLICATION_JSON).content(credenciales)).andExpect(status().isUnauthorized());
        org.mockito.Mockito.verifyNoInteractions(correo);
        var ciudadano = repository.findByMail("ana@example.com").orElseThrow();
        Assertions.assertNull(ciudadano.getNombre());
        Assertions.assertNull(ciudadano.getApellido());
        Assertions.assertNull(ciudadano.getFechaNacimiento());
        Assertions.assertNull(ciudadano.getNroCelular());
        confirmar("ana@example.com", "012345").andExpect(status().isBadRequest());
        // Una cuenta anterior puede tener un código pendiente emitido antes de Didit.
        ciudadano.setCodigoConfirmacion(com.abogacia.microservicio_ciudadanos.correo.TokenCorreo.guardar("012345", passwords));
        repository.save(ciudadano);
        confirmar(" ANA@example.com ", "012345").andExpect(status().isOk());
        confirmar("ana@example.com", "012345").andExpect(status().isBadRequest());
        // Correo confirmado pero identidad sin aprobar: la cuenta sigue PENDIENTE y no inicia sesión.
        mvc.perform(post(interno).with(httpBasic("test-service", "test-only-password"))
                .contentType(MediaType.APPLICATION_JSON).content(credenciales)).andExpect(status().isUnauthorized());
        ciudadano = repository.findByMail("ana@example.com").orElseThrow();
        ciudadano.setFechaNacimiento(java.time.LocalDate.of(1988, 2, 3));
        ciudadano.setVerificacionDni("APROBADA");
        ciudadano.setEstado(estados.findByNombreEstado("REGISTRADO").orElseThrow());
        repository.save(ciudadano);
        mvc.perform(post(interno).with(httpBasic("test-service", "test-only-password"))
                .contentType(MediaType.APPLICATION_JSON).content(credenciales))
                .andExpect(status().isOk()).andExpect(jsonPath("$.idCiudadano").value(ciudadano.getIdCiudadano()))
                .andExpect(jsonPath("$.contrasenaHash").doesNotExist());
        for (String body : new String[]{credenciales.replace("clave-segura", "incorrecta"),
                credenciales.replace("ana@example.com", "nadie@example.com")}) {
            mvc.perform(post(interno).with(httpBasic("test-service", "test-only-password"))
                    .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isUnauthorized());
        }
        String own = "Bearer " + token(ciudadano.getIdCiudadano().toString());
        String other = "Bearer " + token("999999");
        String path = "/api/ciudadanos/" + ciudadano.getDni();
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).with(httpBasic("test-service", "test-only-password"))).andExpect(status().isUnauthorized());
        mvc.perform(get(path).header("Authorization", own)).andExpect(status().isOk());
        mvc.perform(get("/api/ciudadanos/me").header("Authorization", own)).andExpect(status().isOk());
        mvc.perform(get(path).header("Authorization", other)).andExpect(status().isForbidden());
        mvc.perform(put(path).header("Authorization", other).contentType(MediaType.APPLICATION_JSON).content(perfil))
                .andExpect(status().isForbidden());
        mvc.perform(patch(path + "/baja").header("Authorization", other)).andExpect(status().isForbidden());
        mvc.perform(put(path).header("Authorization", own).contentType(MediaType.APPLICATION_JSON).content(perfil))
                .andExpect(status().isOk()).andExpect(jsonPath("$.fechaNacimiento").value("1988-02-03"));
        mvc.perform(patch(path + "/baja").header("Authorization", own)).andExpect(status().isOk());
        mvc.perform(post("/api/ciudadanos").contentType(MediaType.APPLICATION_JSON).content(registro))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("Reactivar cuenta"));
        mvc.perform(get(path).header("Authorization", own)).andExpect(status().isForbidden());
        mvc.perform(post(interno).with(httpBasic("test-service", "test-only-password"))
                .contentType(MediaType.APPLICATION_JSON).content(credenciales)).andExpect(status().isUnauthorized());

        reactivar("12345678", "ana@example.com", "incorrecta").andExpect(status().isUnauthorized());
        reactivar("12345678", "otro@example.com", "clave-segura").andExpect(status().isUnauthorized());
        Assertions.assertEquals("BAJA", repository.findByDni("12345678").orElseThrow().getEstado().getNombreEstado());
        reactivar("12345678", " ANA@example.com ", "clave-segura").andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("REGISTRADO"));
        mvc.perform(post(interno).with(httpBasic("test-service", "test-only-password"))
                .contentType(MediaType.APPLICATION_JSON).content(credenciales)).andExpect(status().isOk())
                .andExpect(jsonPath("$.idCiudadano").value(ciudadano.getIdCiudadano()));
        reactivar("12345678", "ana@example.com", "clave-segura").andExpect(status().isUnauthorized());
    }

    @Test void cambioCorreoEsPrivadoYConservaDireccionHastaConfirmar() throws Exception {
        mvc.perform(post("/api/ciudadanos").contentType(MediaType.APPLICATION_JSON).content(registro)).andExpect(status().isCreated());
        var cuenta=repository.findByDni("12345678").orElseThrow();
        cuenta.setCorreoConfirmado(true);
        cuenta.setVerificacionDni("APROBADA");
        cuenta.setEstado(estados.findByNombreEstado("REGISTRADO").orElseThrow());
        repository.save(cuenta);
        String auth="Bearer "+token(cuenta.getIdCiudadano().toString());
        String url="/api/ciudadanos/me/correo";
        String solicitud="{\"mail\":\"nuevo@example.com\",\"contrasena\":\"clave-segura\"}";
        mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(solicitud)).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/ciudadanos/12345678").header("Authorization",auth).contentType(MediaType.APPLICATION_JSON)
                .content(perfil.replace("ana@example.com","nuevo@example.com"))).andExpect(status().isBadRequest());
        mvc.perform(post(url).header("Authorization",auth).contentType(MediaType.APPLICATION_JSON).content(solicitud))
                .andExpect(status().isOk()).andExpect(jsonPath("$.correoPendiente").value("nuevo@example.com"));
        mvc.perform(get("/api/ciudadanos/me").header("Authorization",auth)).andExpect(jsonPath("$.mail").value("ana@example.com"));
        cuenta=repository.findByDni("12345678").orElseThrow();
        cuenta.prepararCambioCorreo("nuevo@example.com",com.abogacia.microservicio_ciudadanos.correo.TokenCorreo.guardar("012345",passwords));
        repository.save(cuenta);
        mvc.perform(post(url+"/confirmar").header("Authorization",auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"codigo\":\"012345\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.mail").value("nuevo@example.com"));
        org.mockito.Mockito.verify(correo).enviarAvisoCambio("ana@example.com");
    }

    @Test void reactivacionRespetaVerificacionesYSuspension() throws Exception {
        mvc.perform(post("/api/ciudadanos").contentType(MediaType.APPLICATION_JSON).content(registro)).andExpect(status().isCreated());
        var cuenta = repository.findByDni("12345678").orElseThrow();
        cuenta.setEstado(estados.findByNombreEstado("BAJA").orElseThrow());
        repository.save(cuenta);
        reactivar("12345678", "ana@example.com", "clave-segura").andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("PENDIENTE"));
        mvc.perform(post(interno).with(httpBasic("test-service", "test-only-password"))
                .contentType(MediaType.APPLICATION_JSON).content(credenciales)).andExpect(status().isUnauthorized());

        cuenta = repository.findByDni("12345678").orElseThrow();
        cuenta.setEstado(estados.findByNombreEstado("SUSPENDIDO").orElseGet(() ->
                estados.save(new com.abogacia.microservicio_ciudadanos.entity.Estado("SUSPENDIDO"))));
        repository.save(cuenta);
        reactivar("12345678", "ana@example.com", "clave-segura").andExpect(status().isUnauthorized());
    }

    private org.springframework.test.web.servlet.ResultActions reactivar(String dni, String mail, String password) throws Exception {
        return mvc.perform(post("/api/ciudadanos/verificacion/reactivar").contentType(MediaType.APPLICATION_JSON)
                .content("{\"dni\":\"" + dni + "\",\"mail\":\"" + mail + "\",\"contrasena\":\"" + password + "\"}"));
    }

    private org.springframework.test.web.servlet.ResultActions confirmar(String mail, String codigo) throws Exception {
        return mvc.perform(post("/api/ciudadanos/confirmar").contentType(MediaType.APPLICATION_JSON)
                .content("{\"mail\":\"" + mail + "\",\"codigo\":\"" + codigo + "\"}"));
    }

    @Test void cincoIntentosFallidosSePersistenYBloqueanElCodigo() throws Exception {
        mvc.perform(post("/api/ciudadanos").contentType(MediaType.APPLICATION_JSON).content(registro))
                .andExpect(status().isCreated());
        var ciudadano = repository.findByMail("ana@example.com").orElseThrow();
        ciudadano.setVerificacionDni("APROBADA");
        ciudadano.setCodigoConfirmacion(com.abogacia.microservicio_ciudadanos.correo.TokenCorreo.guardar("012345", passwords));
        repository.save(ciudadano);
        confirmar("otra@example.com", "012345").andExpect(status().isBadRequest());
        for (int i = 0; i < 5; i++) {
            confirmar("ana@example.com", "000000").andExpect(status().isBadRequest());
        }
        confirmar("ana@example.com", "012345").andExpect(status().isBadRequest());
        ciudadano = repository.findByMail("ana@example.com").orElseThrow();
        Assertions.assertFalse(ciudadano.getCorreoConfirmado());
        Assertions.assertTrue(ciudadano.getCodigoConfirmacion().endsWith(":5"));
    }

    @Test void rechazaJwtVencidoFirmaAjenaYRolIncorrecto() throws Exception {
        mvc.perform(get("/api/ciudadanos/me").header("Authorization", "Bearer " +
                token("1", "CIUDADANO", Instant.now().minusSeconds(300), "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/ciudadanos/me").header("Authorization", "Bearer " +
                token("1", "CIUDADANO", Instant.now().plusSeconds(600), "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB=")))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/ciudadanos/me").header("Authorization", "Bearer " +
                token("1", "ADMIN", Instant.now().plusSeconds(600), "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")))
                .andExpect(status().isForbidden());
        mvc.perform(post(interno).header("Authorization", "Bearer " + token("1"))
                .contentType(MediaType.APPLICATION_JSON).content(credenciales)).andExpect(status().isUnauthorized());
    }

    @Test void corsSoloFrontend() throws Exception {
        mvc.perform(options("/api/ciudadanos/me").header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "GET")
                .header("Access-Control-Request-Headers", "Authorization"))
                .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
        mvc.perform(options("/api/ciudadanos/me").header("Origin", "https://ajeno.example")
                .header("Access-Control-Request-Method", "GET")).andExpect(status().isForbidden());
    }
}
