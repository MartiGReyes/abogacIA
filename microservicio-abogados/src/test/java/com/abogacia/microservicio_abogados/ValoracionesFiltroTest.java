package com.abogacia.microservicio_abogados;

import com.abogacia.microservicio_abogados.extension.ContactoRegistro;
import com.abogacia.microservicio_abogados.extension.ValoracionesController;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ValoracionesFiltroTest {
    private final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    private final ValoracionesController controller=new ValoracionesController(jdbc,mock(ContactoRegistro.class));

    private Jwt cuenta(String rol){
        return Jwt.withTokenValue("sintetico").header("alg","HS256").subject("17").claim("rol",rol).build();
    }

    @Test void usaElMismoDiaLocalParaPromedioCantidadYListadoAnonimo(){
        Timestamp inicio=Timestamp.from(Instant.parse("2020-01-02T03:00:00Z"));
        Timestamp fin=Timestamp.from(Instant.parse("2020-01-03T03:00:00Z"));
        // Las valoraciones ocultas por moderación quedan fuera del promedio, la cantidad y el listado.
        String filtro=" where c.id_abogado=? and not v.oculta and v.creado_en>=? and v.creado_en<?";
        when(jdbc.queryForObject(anyString(),eq(Long.class),eq(17L))).thenReturn(1L);
        when(jdbc.queryForMap(contains(filtro),eq(17L),eq(inicio),eq(fin)))
            .thenReturn(Map.of("cantidad",0L,"promedio",0));

        var respuesta=controller.propias(cuenta("ABOGADO"),"recientes","2020-01-02");
        assertEquals(Map.of("cantidad",0L,"promedio",0,"valoraciones",List.of()),respuesta.getBody());
        verify(jdbc).query(contains("select v.puntuacion,v.comentario,v.creado_en,v.actualizado_en"),any(RowMapper.class),eq(17L),eq(inicio),eq(fin));
        verify(jdbc).query(contains(filtro+" order by v.creado_en desc,v.id_contacto desc"),any(RowMapper.class),eq(17L),eq(inicio),eq(fin));
    }

    @Test void rechazaFechasInvalidasOFuturasYOtrosRolesSinConsultar(){
        String manana=LocalDate.now(ZoneId.of("America/Argentina/Buenos_Aires")).plusDays(1).toString();
        for(String dia:List.of("","2020-02-30",manana)){
            var error=assertThrows(ResponseStatusException.class,()->controller.propias(cuenta("ABOGADO"),"recientes",dia));
            assertEquals(400,error.getStatusCode().value());
        }
        var error=assertThrows(ResponseStatusException.class,()->controller.propias(cuenta("CIUDADANO"),"recientes","2020-01-02"));
        assertEquals(403,error.getStatusCode().value());
        verifyNoInteractions(jdbc);
    }

    @Test void laVistaPublicaConservaElHistoricoYElOrdenElegido(){
        when(jdbc.queryForObject(anyString(),eq(Long.class),eq(17L))).thenReturn(1L);
        when(jdbc.queryForMap(anyString(),eq(17L))).thenReturn(Map.of("cantidad",0L,"promedio",0));
        controller.publicas(17,"antiguas");
        verify(jdbc).queryForMap(contains("where c.id_abogado=? and not v.oculta"),eq(17L));
        verify(jdbc).query(endsWith("where c.id_abogado=? and not v.oculta order by v.creado_en asc,v.id_contacto asc"),any(RowMapper.class),eq(17L));
    }
}
