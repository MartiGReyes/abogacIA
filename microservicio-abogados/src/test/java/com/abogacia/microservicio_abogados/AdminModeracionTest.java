package com.abogacia.microservicio_abogados;

import com.abogacia.microservicio_abogados.config.*;
import com.abogacia.microservicio_abogados.extension.AdminModeracionController;
import com.abogacia.microservicio_abogados.extension.ValoracionesController;
import com.abogacia.microservicio_abogados.repository.*;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.embedded.*;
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
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import javax.crypto.spec.SecretKeySpec;
import javax.sql.DataSource;
import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** 3.4.2.6: moderación con el SQL real sobre H2 (modo PostgreSQL) y las cadenas de seguridad reales. */
@SpringJUnitConfig(AdminModeracionTest.Config.class)
@WebAppConfiguration
@TestPropertySource(properties = {"JWT_SECRET=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", "INTERNAL_USERNAME=t", "INTERNAL_PASSWORD=only-for-tests"})
class AdminModeracionTest {
    @Configuration @EnableWebMvc @EnableWebSecurity @EnableTransactionManagement
    @Import({SecurityConfig.class, AdminReadSecurity.class, AdminWriteSecurity.class, AdminModeracionController.class,
        com.abogacia.microservicio_abogados.exception.GlobalExceptionHandler.class})
    static class Config {
        @Bean DataSource dataSource() {
            return new EmbeddedDatabaseBuilder().setType(EmbeddedDatabaseType.H2).generateUniqueName(true)
                .addScript("classpath:moderacion-test.sql").build();
        }
        @Bean JdbcTemplate jdbcTemplate(DataSource ds) { return new JdbcTemplate(ds); }
        @Bean DataSourceTransactionManager transactionManager(DataSource ds) { return new DataSourceTransactionManager(ds); }
        @Bean PasswordEncoder passwords() { return new BCryptPasswordEncoder(); }
        @Bean AbogadoRepository cuentas() { return mock(AbogadoRepository.class); }
    }

    static final String BASE = "/api/admin/abogados/valoraciones";
    @Autowired WebApplicationContext context;
    @Autowired JdbcTemplate jdbc;
    MockMvc mvc;

    String token(String rol) {
        var encoder = new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(new byte[32], "HmacSHA256")));
        var claims = JwtClaimsSet.builder().issuer("abogacia-auth").subject("admin").issuedAt(Instant.now())
            .expiresAt(Instant.now().plusSeconds(600)).claim("rol", rol).claim("correo", "admin@abogacia.test").build();
        return "Bearer " + encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }

    @BeforeEach void preparar() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbc.update("update valoracion_contacto set oculta = false, moderada_en = null, moderada_por = null, motivo_moderacion = null");
    }

    @SuppressWarnings("unchecked")
    Map<String, Object> publicas() {
        var r = new ValoracionesController(jdbc, null).publicas(1, "recientes");
        return (Map<String, Object>) r.getBody();
    }

    @Test void listingSearchesAndFiltersWithoutPersonalData() throws Exception {
        String body = mvc.perform(get(BASE).header("Authorization", token("ADMIN"))).andExpect(status().isOk())
            .andExpect(jsonPath("$.total").value(3)).andExpect(jsonPath("$.ocultas").value(0))
            .andExpect(jsonPath("$.contenido[0].abogado").value("Paula Ledesma")).andReturn().getResponse().getContentAsString();
        assertFalse(body.contains("3510000000"));
        mvc.perform(get(BASE).param("q", "estafa").header("Authorization", token("ADMIN")))
            .andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.contenido[0].id").value(2));
        mvc.perform(get(BASE).param("q", "100%_").header("Authorization", token("ADMIN"))).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get(BASE).param("estado", "BORRADA").header("Authorization", token("ADMIN"))).andExpect(status().isBadRequest());
    }

    @Test void hidingRemovesTheReviewFromThePublicProfileAndAverageUntilRestored() throws Exception {
        assertEquals(3L, ((Number) publicas().get("cantidad")).longValue());
        mvc.perform(post(BASE + "/2/ocultar").header("Authorization", token("ADMIN")).contentType("application/json")
            .content("{\"confirmacion\":true}")).andExpect(status().isBadRequest());
        mvc.perform(post(BASE + "/2/ocultar").header("Authorization", token("ADMIN")).contentType("application/json")
                .content("{\"confirmacion\":true,\"motivo\":\"Lenguaje ofensivo hacia el profesional.\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.oculta").value(true))
            .andExpect(jsonPath("$.moderadaPor").value("admin@abogacia.test"))
            .andExpect(jsonPath("$.motivoModeracion").value("Lenguaje ofensivo hacia el profesional."));
        var visibles = publicas();
        assertEquals(2L, ((Number) visibles.get("cantidad")).longValue());
        assertEquals(0, new java.math.BigDecimal("4.50").compareTo(new java.math.BigDecimal(visibles.get("promedio").toString())));
        mvc.perform(post(BASE + "/2/ocultar").header("Authorization", token("ADMIN")).contentType("application/json")
            .content("{\"confirmacion\":true,\"motivo\":\"Otra vez\"}")).andExpect(status().isConflict());
        mvc.perform(get(BASE).param("estado", "OCULTA").header("Authorization", token("ADMIN"))).andExpect(jsonPath("$.total").value(1));
        mvc.perform(post(BASE + "/2/restaurar").header("Authorization", token("ADMIN")).contentType("application/json")
            .content("{\"confirmacion\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.oculta").value(false));
        assertEquals(3L, ((Number) publicas().get("cantidad")).longValue());
    }

    @Test void onlyAdminsMayModerateAndUnknownReviewsAreReported() throws Exception {
        for (String rol : List.of("ABOGADO", "CIUDADANO")) {
            mvc.perform(get(BASE).header("Authorization", token(rol))).andExpect(status().isForbidden());
            mvc.perform(post(BASE + "/2/ocultar").header("Authorization", token(rol)).contentType("application/json")
                .content("{\"confirmacion\":true,\"motivo\":\"Lenguaje ofensivo\"}")).andExpect(status().isForbidden());
        }
        mvc.perform(post(BASE + "/2/restaurar").contentType("application/json").content("{\"confirmacion\":true}")).andExpect(status().isUnauthorized());
        mvc.perform(get(BASE + "/99").header("Authorization", token("ADMIN"))).andExpect(status().isNotFound());
        mvc.perform(post(BASE + "/99/restaurar").header("Authorization", token("ADMIN")).contentType("application/json")
            .content("{\"confirmacion\":true}")).andExpect(status().isNotFound());
        assertEquals(0, jdbc.queryForObject("select count(*) from valoracion_contacto where oculta", Integer.class));
    }
}
