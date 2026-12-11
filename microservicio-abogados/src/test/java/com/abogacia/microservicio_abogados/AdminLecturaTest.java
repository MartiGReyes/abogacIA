package com.abogacia.microservicio_abogados;

import com.abogacia.microservicio_abogados.config.*;
import com.abogacia.microservicio_abogados.controller.AdminLecturaController;
import com.abogacia.microservicio_abogados.entity.*;
import com.abogacia.microservicio_abogados.repository.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.*;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.beans.factory.support.DefaultListableBeanFactory;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.web.WebAppConfiguration;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.data.domain.*;
import java.time.Instant;
import java.util.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;

/** Real security chains and signed JWTs; mocked repositories. No Boot, JDBC, JPA startup or SQL. */
@SpringJUnitConfig(AdminLecturaTest.Config.class)
@ContextConfiguration(initializers = AdminLecturaTest.NoOverrides.class)
@WebAppConfiguration
@TestPropertySource(properties = {
    "JWT_SECRET=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    "INTERNAL_USERNAME=admin-read-test", "INTERNAL_PASSWORD=only-for-tests"
})
class AdminLecturaTest {
    static class NoOverrides implements ApplicationContextInitializer<ConfigurableApplicationContext> {
        public void initialize(ConfigurableApplicationContext context) {
            ((DefaultListableBeanFactory) context.getBeanFactory()).setAllowBeanDefinitionOverriding(false);
        }
    }

    @Configuration @EnableWebMvc @EnableWebSecurity
    @ComponentScan(basePackageClasses = MicroservicioAbogadosApplication.class, useDefaultFilters = false,
        includeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE,
            classes = {SecurityConfig.class, AdminReadSecurity.class, AdminLecturaController.class}))
    static class Config {
        @Bean AbogadoRepository cuentas() { return mock(AbogadoRepository.class); }
        @Bean VerificacionIdentidadRepository verificaciones() { return mock(VerificacionIdentidadRepository.class); }
        @Bean AuditoriaCuentaRepository auditoria() { return mock(AuditoriaCuentaRepository.class); }
        @Bean PasswordEncoder passwords() { return new BCryptPasswordEncoder(); }
    }
    @Autowired WebApplicationContext context;
    @Autowired AbogadoRepository cuentas;
    @Autowired VerificacionIdentidadRepository verificaciones;
    MockMvc mvc;
    static final String BASE = "/api/admin/abogados";
    @BeforeEach void setup() {
        reset(cuentas, verificaciones);
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }
    String token(String rol, boolean expired, boolean invalid) {
        byte[] key = new byte[32]; if (invalid) Arrays.fill(key, (byte) 1);
        var encoder = new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(key, "HmacSHA256")));
        var claims = JwtClaimsSet.builder().issuer("abogacia-auth").subject("admin")
            .issuedAt(Instant.now().minusSeconds(3600)).expiresAt(Instant.now().plusSeconds(expired ? -300 : 1800))
            .claim("scope", "ADMIN");
        if (rol != null) claims.claim("rol", rol);
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims.build())).getTokenValue();
    }
    String admin() { return "Bearer " + token("ADMIN", false, false); }
    @Test void componentScanRegistersConfigurationAndFilterChainWithoutNameCollision() {
        assertInstanceOf(AdminReadSecurity.class, context.getBean("adminReadSecurity"));
        assertInstanceOf(org.springframework.security.web.SecurityFilterChain.class, context.getBean("adminReadFilterChain"));
        assertFalse(((DefaultListableBeanFactory) context.getAutowireCapableBeanFactory()).isAllowBeanDefinitionOverriding());
        assertFalse(context.containsBean("dataSource"));
        assertFalse(context.containsBean("entityManagerFactory"));
    }
    AbogadoRegistrado cuenta() {
        var c = new AbogadoRegistrado(); c.setIdAbogado(7L); c.setNombre("Persona"); c.setApellido("Sintética");
        var estado = new Estado(); estado.setNombreEstado("REGISTRADO"); c.setEstado(estado);
        c.setVerificacionDni("APROBADA"); c.setDni("12345678"); c.setMail("private@example.com");
        c.setContrasenaHash("SECRET-HASH"); c.setSesionDidit("SECRET-SESSION");
        c.setAccesoRegistroHash("SECRET-TOKEN"); return c;
    }
    @Test void rejectsAnonymousAndEveryNonAdminClaimBeforeReadingData() throws Exception {
        for (String ruta : List.of("/indicadores", "/7/identidad", "")) {
            mvc.perform(get(BASE + ruta)).andExpect(status().isUnauthorized());
            for (String rol : Arrays.asList("CIUDADANO", "ABOGADO", "admin", null)) {
                mvc.perform(get(BASE + ruta).header("Authorization", "Bearer " + token(rol, false, false)))
                    .andExpect(status().isForbidden());
            }
        }
        verifyNoInteractions(cuentas, verificaciones);
    }
    @Test void rejectsExpiredAndBadlySignedTokens() throws Exception {
        mvc.perform(get(BASE + "/indicadores").header("Authorization", "Bearer " + token("ADMIN", true, false))).andExpect(status().isUnauthorized());
        mvc.perform(get(BASE + "/indicadores").header("Authorization", "Bearer " + token("ADMIN", false, true))).andExpect(status().isUnauthorized());
        verifyNoInteractions(cuentas, verificaciones);
    }
    @Test void deniesWritesEvenForAdmin() throws Exception {
        mvc.perform(post(BASE + "/7/identidad").header("Authorization", admin())).andExpect(status().isForbidden());
        mvc.perform(put(BASE + "/indicadores").header("Authorization", admin())).andExpect(status().isForbidden());
        mvc.perform(delete(BASE + "/7/identidad").header("Authorization", admin())).andExpect(status().isForbidden());
        verifyNoInteractions(cuentas, verificaciones);
    }
    @Test void localIdentityExposesOnlyExplicitFieldsAndAvailableDates() throws Exception {
        when(cuentas.findById(7L)).thenReturn(Optional.of(cuenta()));
        var v = new VerificacionIdentidad(7L); v.estado = "Approved"; v.inicio = Instant.parse("2026-10-01T12:00:00Z");
        v.ultimaConsulta = Instant.parse("2026-10-02T12:00:00Z"); v.url = "https://secret.invalid";
        v.sesion = "SECRET-SESSION"; v.referencia = "SECRET-REFERENCE"; v.errorCodigo = "SECRET-ERROR";
        when(verificaciones.findById(7L)).thenReturn(Optional.of(v));
        String body = mvc.perform(get(BASE + "/7/identidad").header("Authorization", admin()))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.length()").value(7))
            .andExpect(jsonPath("$.id").value(7)).andExpect(jsonPath("$.estadoIdentidad").value("APROBADA"))
            .andExpect(jsonPath("$.estadoSesion").value("Approved")).andExpect(jsonPath("$.inicio").exists())
            .andExpect(jsonPath("$.ultimaConsulta").exists()).andExpect(jsonPath("$.consentimientoFecha").isEmpty())
            .andReturn().getResponse().getContentAsString();
        assertFalse(body.contains("SECRET")); assertFalse(body.contains("private@example.com")); assertFalse(body.contains("12345678"));
        verify(cuentas).findById(7L); verify(verificaciones).findById(7L);
        verifyNoMoreInteractions(cuentas, verificaciones);
    }
    @Test void missingSessionAndUnknownAccountAreDistinct() throws Exception {
        when(cuentas.findById(7L)).thenReturn(Optional.of(cuenta()));
        when(verificaciones.findById(7L)).thenReturn(Optional.empty());
        mvc.perform(get(BASE + "/7/identidad").header("Authorization", admin()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.estadoSesion").value("SIN_SESION")).andExpect(jsonPath("$.inicio").isEmpty());
        mvc.perform(get(BASE + "/99/identidad").header("Authorization", admin())).andExpect(status().isNotFound());
        mvc.perform(get(BASE + "/-1/identidad").header("Authorization", admin())).andExpect(status().isBadRequest());
        mvc.perform(get(BASE + "/abc/identidad").header("Authorization", admin())).andExpect(status().isBadRequest());
        verify(verificaciones, never()).findById(99L);
    }
    @Test void indicatorsIncludeAllStatesAndZeroIsAValidResult() throws Exception {
        var grupo = mock(AbogadoRepository.ConteoEstado.class);
        when(grupo.getEstado()).thenReturn("REGISTRADO"); when(grupo.getCantidad()).thenReturn(3L);
        when(cuentas.contarPorEstadoAdmin()).thenReturn(List.of(grupo));
        mvc.perform(get(BASE + "/indicadores").header("Authorization", admin()))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.total").value(3)).andExpect(jsonPath("$.porEstado[0].estado").value("REGISTRADO"))
            .andExpect(jsonPath("$.sinTerminar").value(0))
            .andExpect(jsonPath("$.consultadoEn").exists());
        when(cuentas.contarPorEstadoAdmin()).thenReturn(List.of());
        mvc.perform(get(BASE + "/indicadores").header("Authorization", admin()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0)).andExpect(jsonPath("$.porEstado").isEmpty());
        verifyNoInteractions(verificaciones);
    }
    @Test void corsAllowsTheExistingFrontendAndRejectsOtherOrigins() throws Exception {
        mvc.perform(options(BASE + "/indicadores").header("Origin", "http://localhost:5173")
            .header("Access-Control-Request-Method", "GET").header("Access-Control-Request-Headers", "Authorization"))
            .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
        mvc.perform(options(BASE + "/indicadores").header("Origin", "https://untrusted.invalid")
            .header("Access-Control-Request-Method", "GET")).andExpect(status().isForbidden());
        verifyNoInteractions(cuentas, verificaciones);
    }

    @Test void listingUsesBoundedPaginationLiteralSearchAndSafeDto() throws Exception {
        var cuenta = cuenta(); cuenta.setValidacionMatricula("VALIDADA"); cuenta.setMatriculaVerificada(true);
        when(cuentas.buscarAdmin(anyString(), anyString(), anyString(), anyString(), any(Pageable.class)))
            .thenReturn(new PageImpl<>(List.of(cuenta), PageRequest.of(1, 10), 11));
        String body = mvc.perform(get(BASE).header("Authorization", admin()).param("q", " Ana%_! ")
            .param("estado", "REGISTRADO").param("identidad", "APROBADA").param("matricula", "VALIDADA")
            .param("pagina", "1").param("tamano", "10"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(11)).andExpect(jsonPath("$.paginas").value(2))
            .andExpect(jsonPath("$.contenido[0].length()").value(11)).andExpect(jsonPath("$.contenido[0].registroCompleto").value(true))
            .andExpect(jsonPath("$.contenido[0].id").value(7)).andExpect(jsonPath("$.contenido[0].estadoMatricula").value("VALIDADA"))
            .andExpect(jsonPath("$.contenido[0].dni").doesNotExist()).andReturn().getResponse().getContentAsString();
        assertFalse(body.contains("SECRET")); assertFalse(body.contains("private@example.com"));
        verify(cuentas).buscarAdmin(eq("%ana!%!_!!%"), eq("REGISTRADO"), eq("APROBADA"), eq("VALIDADA"),
            eq(PageRequest.of(1, 10, Sort.by("apellido", "nombre", "idAbogado"))));
        verifyNoMoreInteractions(cuentas); verifyNoInteractions(verificaciones);
    }
    @Test void invalidFiltersDoNotReachRepository() throws Exception {
        for (String[] pair : List.of(new String[]{"pagina","-1"}, new String[]{"pagina","100001"},
                new String[]{"tamano","0"}, new String[]{"tamano","101"}, new String[]{"tamano","oops"},
                new String[]{"q","x".repeat(101)}, new String[]{"estado","x".repeat(41)})) {
            mvc.perform(get(BASE).header("Authorization", admin()).param(pair[0], pair[1])).andExpect(status().isBadRequest());
        }
        verifyNoInteractions(cuentas, verificaciones);
    }
    @Test void emptySearchReturnsAnEmptyPage() throws Exception {
        when(cuentas.buscarAdmin(eq(""), eq(""), eq(""), eq(""), any(Pageable.class))).thenReturn(Page.empty());
        mvc.perform(get(BASE).header("Authorization", admin())).andExpect(status().isOk())
            .andExpect(jsonPath("$.contenido").isEmpty()).andExpect(jsonPath("$.total").value(0));
    }

    @Test void lawyerDetailShowsProfessionalDataWithoutSensitiveFields() throws Exception {
        var cuenta = cuenta(); cuenta.setNroMatricula("10-123"); cuenta.setEspecialidades(List.of("Laboral", "Familia"));
        cuenta.setValidacionMatricula("VALIDADA"); cuenta.setMatriculaVerificada(true);
        when(cuentas.findById(7L)).thenReturn(Optional.of(cuenta));
        String body = mvc.perform(get(BASE + "/7").header("Authorization", admin()))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.nroMatricula").value("10-123"))
            .andExpect(jsonPath("$.especialidades[0]").value("Familia"))
            .andExpect(jsonPath("$.estadoCuenta").value("REGISTRADO"))
            .andExpect(jsonPath("$.dni").doesNotExist()).andExpect(jsonPath("$.mail").doesNotExist())
            .andReturn().getResponse().getContentAsString();
        assertFalse(body.contains("SECRET")); assertFalse(body.contains("private@example.com")); assertFalse(body.contains("12345678"));
        mvc.perform(get(BASE + "/99").header("Authorization", admin())).andExpect(status().isNotFound());
        for (String rol : Arrays.asList("CIUDADANO", "ABOGADO"))
            mvc.perform(get(BASE + "/7").header("Authorization", "Bearer " + token(rol, false, false))).andExpect(status().isForbidden());
    }
    @Test void verificationListingFiltersByResultAndRejectsUnknownStates() throws Exception {
        var fila = mock(AbogadoRepository.VerificacionFila.class);
        when(fila.getId()).thenReturn(7L); when(fila.getNombre()).thenReturn("Persona"); when(fila.getApellido()).thenReturn("Sintética");
        when(fila.getResultado()).thenReturn("PENDIENTE"); when(fila.getEstadoCuenta()).thenReturn("PENDIENTE");
        when(cuentas.buscarVerificacionesAdmin(anyString(), anyString(), any(Pageable.class)))
            .thenReturn(new PageImpl<>(List.of(fila), PageRequest.of(0, 20), 1));
        mvc.perform(get(BASE + "/verificaciones").header("Authorization", admin()).param("q", "Per").param("resultado", "PENDIENTE"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1))
            .andExpect(jsonPath("$.contenido[0].resultado").value("PENDIENTE"))
            .andExpect(jsonPath("$.contenido[0].estadoSesion").value("SIN_SESION"))
            .andExpect(jsonPath("$.contenido[0].url").doesNotExist());
        verify(cuentas).buscarVerificacionesAdmin(eq("%per%"), eq("PENDIENTE"), eq(PageRequest.of(0, 20)));
        mvc.perform(get(BASE + "/verificaciones").header("Authorization", admin()).param("resultado", "MANUAL")).andExpect(status().isBadRequest());
        mvc.perform(post(BASE + "/verificaciones").header("Authorization", admin())).andExpect(status().isForbidden());
        mvc.perform(get(BASE + "/verificaciones").header("Authorization", "Bearer " + token("ABOGADO", false, false))).andExpect(status().isForbidden());
    }

    @Test void unfinishedRegistrationsAreFlaggedAndCountedApart() throws Exception {
        var solicitud = cuenta(); solicitud.setContrasenaHash(null); solicitud.setNombre(null); solicitud.setApellido(null);
        when(cuentas.findById(7L)).thenReturn(Optional.of(solicitud));
        mvc.perform(get(BASE + "/7").header("Authorization", admin())).andExpect(status().isOk())
            .andExpect(jsonPath("$.registroCompleto").value(false)).andExpect(jsonPath("$.nroMatricula").isEmpty());
        when(cuentas.contarPorEstadoAdmin()).thenReturn(List.of());
        when(cuentas.countByContrasenaHashIsNull()).thenReturn(2L);
        mvc.perform(get(BASE + "/indicadores").header("Authorization", admin())).andExpect(status().isOk())
            .andExpect(jsonPath("$.total").value(0)).andExpect(jsonPath("$.sinTerminar").value(2));
    }

    @Test void administrationDoesNotRegisterInTheIsolatedRecommendationsProfile() {
        try (var isolated = new AnnotationConfigApplicationContext()) {
            isolated.getEnvironment().setActiveProfiles("abogados-dev");
            isolated.register(AdminReadSecurity.class, AdminLecturaController.class);
            isolated.refresh();
            assertTrue(isolated.getBeansOfType(AdminReadSecurity.class).isEmpty());
            assertTrue(isolated.getBeansOfType(AdminLecturaController.class).isEmpty());
        }
    }

}

