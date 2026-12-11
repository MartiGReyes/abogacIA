package com.abogacia.microservicio_abogados;

import com.abogacia.microservicio_abogados.config.*;
import com.abogacia.microservicio_abogados.controller.AdminMatriculaController;
import com.abogacia.microservicio_abogados.entity.*;
import com.abogacia.microservicio_abogados.gestor.RevisarMatriculaGestor;
import com.abogacia.microservicio_abogados.padron.ValidarMatricula;
import com.abogacia.microservicio_abogados.repository.*;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.*;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.test.context.web.WebAppConfiguration;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import javax.crypto.spec.SecretKeySpec;
import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** 3.4.2.4: revisión manual de matrículas con el validador real del padrón y repositorios simulados. */
@SpringJUnitConfig(AdminMatriculaTest.Config.class)
@WebAppConfiguration
@TestPropertySource(properties = {"JWT_SECRET=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", "INTERNAL_USERNAME=t", "INTERNAL_PASSWORD=only-for-tests"})
class AdminMatriculaTest {
    @Configuration @EnableWebMvc @EnableWebSecurity
    @Import({SecurityConfig.class, AdminReadSecurity.class, AdminWriteSecurity.class, AdminMatriculaController.class, RevisarMatriculaGestor.class,
        ValidarMatricula.class, com.abogacia.microservicio_abogados.exception.GlobalExceptionHandler.class})
    static class Config {
        @Bean AbogadoRepository cuentas() { return mock(AbogadoRepository.class); }
        @Bean EstadoRepository estados() { return mock(EstadoRepository.class); }
        @Bean PadronEvidenciaRepository evidencias() { return mock(PadronEvidenciaRepository.class); }
        @Bean AuditoriaCuentaRepository auditoria() { return mock(AuditoriaCuentaRepository.class); }
        @Bean PasswordEncoder passwords() { return new BCryptPasswordEncoder(); }
    }

    static final String BASE = "/api/admin/abogados/7/matricula";
    @Autowired WebApplicationContext context;
    @Autowired AbogadoRepository cuentas;
    @Autowired EstadoRepository estados;
    @Autowired PadronEvidenciaRepository evidencias;
    @Autowired AuditoriaCuentaRepository auditoria;
    @Autowired ValidarMatricula matriculas;
    MockMvc mvc;
    AbogadoRegistrado cuenta;

    static Estado estado(String nombre) { var e = new Estado(); e.setNombreEstado(nombre); return e; }
    static PadronEvidencia fila(String dni, String nombre, String estado) {
        return new PadronEvidencia("10-555", dni, nombre, estado, "Hoja1", 1, "v1");
    }
    String token(String rol) {
        var encoder = new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(new byte[32], "HmacSHA256")));
        var claims = JwtClaimsSet.builder().issuer("abogacia-auth").subject("admin").issuedAt(Instant.now())
            .expiresAt(Instant.now().plusSeconds(600)).claim("rol", rol).claim("correo", "admin@abogacia.test").build();
        return "Bearer " + encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }

    @BeforeEach void preparar() {
        reset(cuentas, estados, evidencias, auditoria);
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        cuenta = new AbogadoRegistrado(); cuenta.setIdAbogado(7L); cuenta.setNombre("Paula"); cuenta.setApellido("Ledesma");
        cuenta.setDni("30111222"); cuenta.setMail("privado@example.com"); cuenta.setContrasenaHash("hash");
        cuenta.setCorreoConfirmado(true); cuenta.setVerificacionDni("APROBADA");
        cuenta.setNroMatricula("10-555"); cuenta.setColegioProfesional(ValidarMatricula.COLEGIO); cuenta.setProvincia("Córdoba");
        cuenta.setValidacionMatricula("PENDIENTE_REVISION"); cuenta.setMatriculaVerificada(false); cuenta.setEstado(estado("PENDIENTE"));
        when(cuentas.findById(7L)).thenReturn(Optional.of(cuenta));
        when(cuentas.findByIdForUpdate(7L)).thenReturn(Optional.of(cuenta));
        when(estados.bloquearAdministracion()).thenReturn(Optional.of(estado("REGISTRADO")));
        when(estados.findByNombreEstado("PENDIENTE")).thenReturn(Optional.of(estado("PENDIENTE")));
        when(evidencias.count()).thenReturn(10L);
        // Ambiguo: dos filas con nombres distintos para la misma matrícula.
        when(evidencias.findByMatricula("10-555")).thenReturn(List.of(fila("30111222", "LEDESMA PAULA", "ACTIVO"), fila("30111222", "LEDESMA PAULA ANDREA", "ACTIVO")));
    }

    String decision(String d, String motivo) {
        return "{\"confirmacion\":true,\"decision\":\"" + d + "\"" + (motivo == null ? "" : ",\"motivo\":\"" + motivo + "\"") + "}";
    }

    @Test void informationExplainsTheAmbiguityWithoutExposingDocuments() throws Exception {
        String body = mvc.perform(get(BASE).header("Authorization", token("ADMIN"))).andExpect(status().isOk())
            .andExpect(jsonPath("$.requiereRevision").value(true)).andExpect(jsonPath("$.resultadoPadron").value("PENDIENTE_REVISION"))
            .andExpect(jsonPath("$.motivoRevision").value(org.hamcrest.Matchers.containsString("contradictorios")))
            .andExpect(jsonPath("$.evidencias.length()").value(2)).andExpect(jsonPath("$.evidencias[0].coincideDni").value(true))
            .andExpect(jsonPath("$.evidencias[0].dni").doesNotExist()).andReturn().getResponse().getContentAsString();
        assertFalse(body.contains("30111222")); assertFalse(body.contains("privado@example.com"));
    }

    @Test void approvalEnablesACompleteAccountAndIsAudited() throws Exception {
        mvc.perform(post(BASE).header("Authorization", token("ADMIN")).contentType("application/json").content(decision("APROBAR", null)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.estadoCuenta").value("REGISTRADO"))
            .andExpect(jsonPath("$.validacionMatricula").value("VALIDADA")).andExpect(jsonPath("$.revision").value("APROBADA"));
        assertTrue(cuenta.getMatriculaVerificada());
        assertEquals("admin@abogacia.test", cuenta.getRevisionMatriculaAdmin());
        var registro = ArgumentCaptor.forClass(AuditoriaCuenta.class);
        verify(auditoria).save(registro.capture());
        assertEquals("MATRICULA_APROBADA", registro.getValue().getAccion());
        assertEquals("PENDIENTE", registro.getValue().getEstadoAnterior());
        assertEquals("REGISTRADO", registro.getValue().getEstadoResultante());
        // El login, las recomendaciones y el contacto usan el mismo criterio.
        assertEquals(ValidarMatricula.Resultado.VALIDADA, matriculas.validar(cuenta));
    }

    @Test void rejectionRequiresAReasonAndKeepsTheAccountPending() throws Exception {
        mvc.perform(post(BASE).header("Authorization", token("ADMIN")).contentType("application/json").content(decision("RECHAZAR", null)))
            .andExpect(status().isBadRequest());
        verify(cuentas, never()).saveAndFlush(any());
        mvc.perform(post(BASE).header("Authorization", token("ADMIN")).contentType("application/json")
                .content(decision("RECHAZAR", "El padrón registra otra persona con esta matrícula.")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.estadoCuenta").value("PENDIENTE"))
            .andExpect(jsonPath("$.validacionMatricula").value("RECHAZADA"));
        var registro = ArgumentCaptor.forClass(AuditoriaCuenta.class);
        verify(auditoria).save(registro.capture());
        assertEquals("MATRICULA_RECHAZADA", registro.getValue().getAccion());
        assertEquals("El padrón registra otra persona con esta matrícula.", registro.getValue().getDetalle());
        assertEquals(ValidarMatricula.Resultado.RECHAZADA, matriculas.validar(cuenta));
    }

    @Test void aDefinitivePadronResultCannotBeOverridden() throws Exception {
        when(evidencias.findByMatricula("10-555")).thenReturn(List.of(fila("30111222", "LEDESMA PAULA", "INACTIVO")));
        mvc.perform(post(BASE).header("Authorization", token("ADMIN")).contentType("application/json").content(decision("APROBAR", null)))
            .andExpect(status().isConflict());
        verify(auditoria, never()).save(any());
        // Una aprobación previa no prevalece si el padrón pasa a informar un resultado definitivo.
        cuenta.registrarRevisionMatricula("APROBADA", Instant.now(), "admin", null);
        assertEquals(ValidarMatricula.Resultado.INACTIVA, matriculas.validar(cuenta));
    }

    @Test void suspendedAccountsKeepTheirStateAndOnlyAdminsMayDecide() throws Exception {
        cuenta.setEstado(estado("SUSPENDIDO"));
        mvc.perform(post(BASE).header("Authorization", token("ADMIN")).contentType("application/json").content(decision("APROBAR", null)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.estadoCuenta").value("SUSPENDIDO"));
        for (String rol : List.of("ABOGADO", "CIUDADANO")) {
            mvc.perform(post(BASE).header("Authorization", token(rol)).contentType("application/json").content(decision("APROBAR", null)))
                .andExpect(status().isForbidden());
            mvc.perform(get(BASE).header("Authorization", token(rol))).andExpect(status().isForbidden());
        }
        mvc.perform(post(BASE).contentType("application/json").content(decision("APROBAR", null))).andExpect(status().isUnauthorized());
        mvc.perform(post(BASE).header("Authorization", token("ADMIN")).contentType("application/json")
            .content("{\"confirmacion\":false,\"decision\":\"APROBAR\"}")).andExpect(status().isBadRequest());
        mvc.perform(post(BASE).header("Authorization", token("ADMIN")).contentType("application/json")
            .content("{\"confirmacion\":true,\"decision\":\"VALIDAR_TODO\"}")).andExpect(status().isBadRequest());
    }
}
