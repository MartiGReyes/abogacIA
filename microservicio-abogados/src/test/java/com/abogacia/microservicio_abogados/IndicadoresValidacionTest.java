package com.abogacia.microservicio_abogados;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Instant;
import java.time.ZoneId;
import java.sql.Timestamp;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;
import com.abogacia.microservicio_abogados.extension.EstadisticasContactoController;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class IndicadoresValidacionTest {
    @Test void importesExactosYCeroSonValidos(){for(String monto:new String[]{"0","0.00","10.50","10.500","9999999999999.99"})assertDoesNotThrow(()->EstadisticasContactoController.validarIngreso(new EstadisticasContactoController.Ingreso(new BigDecimal(monto),LocalDate.of(2026,11,11))));}
    @Test void rechazaNegativosFraccionesExcesivasYDesbordamientos(){for(String monto:new String[]{"-0.01","0.001","10000000000000","1E100"})assertThrows(ResponseStatusException.class,()->EstadisticasContactoController.validarIngreso(new EstadisticasContactoController.Ingreso(new BigDecimal(monto),LocalDate.of(2026,11,11))));assertThrows(ResponseStatusException.class,()->EstadisticasContactoController.validarIngreso(new EstadisticasContactoController.Ingreso(BigDecimal.ONE,null)));}
    @Test void validaFechasYRangos(){assertDoesNotThrow(()->EstadisticasContactoController.Rango.parse("2026-01-01","2026-01-01","2026-01"));for(String[] r:new String[][]{{"2026-02-30","2026-03-01","2026-03"},{"2026-11-12","2026-11-11","2026-11"},{"2026-01-01","2026-02-01","2026-13"},{"2000-01-01","2026-01-01","2026-01"}})assertThrows(ResponseStatusException.class,()->EstadisticasContactoController.Rango.parse(r[0],r[1],r[2]));}

    private Jwt cuenta(String rol){
        return Jwt.withTokenValue("sintetico").header("alg","HS256").subject("17").claim("rol",rol).build();
    }

    @Test void serieAcotadaAlTitularIncluyeAmbasFechasYNoConsultaOtrosReportes(){
        var jdbc=mock(JdbcTemplate.class);
        var respuesta=new EstadisticasContactoController(jdbc).consultasPorPeriodo(cuenta("ABOGADO"),"2026-01-02","2026-01-03");
        assertEquals(200,respuesta.getStatusCode().value());
        assertEquals("diaria",((Map<?,?>)respuesta.getBody()).get("granularidad"));
        verify(jdbc).query(contains("where c.id_abogado=? and c.creado_en>=? and c.creado_en<?"),
            any(RowCallbackHandler.class),eq(17L),
            eq(Timestamp.from(Instant.parse("2026-01-02T03:00:00Z"))),
            eq(Timestamp.from(Instant.parse("2026-01-04T03:00:00Z"))));
        verifyNoMoreInteractions(jdbc);
    }

    @Test void rechazaRangosInvalidosYOtrosRolesAntesDeConsultar(){
        var jdbc=mock(JdbcTemplate.class);
        var controller=new EstadisticasContactoController(jdbc);
        String manana=LocalDate.now(ZoneId.of("America/Argentina/Buenos_Aires")).plusDays(1).toString();
        for(String[] fechas:new String[][]{{null,"2026-01-01"},{"2026-01-02","2026-01-01"},{"2026-02-30","2026-03-01"},{manana,manana}}){
            var error=assertThrows(ResponseStatusException.class,()->controller.consultasPorPeriodo(cuenta("ABOGADO"),fechas[0],fechas[1]));
            assertEquals(400,error.getStatusCode().value());
        }
        var error=assertThrows(ResponseStatusException.class,()->controller.consultasPorPeriodo(cuenta("CIUDADANO"),"2026-01-01","2026-01-02"));
        assertEquals(403,error.getStatusCode().value());
        verifyNoInteractions(jdbc);
    }

    @Test void serieDeIngresosUsaLaFechaDeclaradaIncluyendoAmbosExtremos(){
        var jdbc=mock(JdbcTemplate.class);
        var controller=new EstadisticasContactoController(jdbc);
        var respuesta=controller.ingresosPorPeriodo(cuenta("ABOGADO"),"2020-01-02","2020-01-03");
        assertEquals(200,respuesta.getStatusCode().value());
        assertTrue(((Map<?,?>)respuesta.getBody()).containsKey("ingresos"));
        verify(jdbc).query(contains("where c.id_abogado=? and c.estado='FINALIZADA' and i.fecha_ingreso>=? and i.fecha_ingreso<=?"),
            any(RowCallbackHandler.class),eq(17L),eq(LocalDate.of(2020,1,2)),eq(LocalDate.of(2020,1,3)));
        verifyNoMoreInteractions(jdbc);
    }
}
