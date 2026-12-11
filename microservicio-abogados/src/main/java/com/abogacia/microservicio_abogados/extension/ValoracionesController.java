package com.abogacia.microservicio_abogados.extension;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class ValoracionesController {
    private static final ZoneId ZONA=ZoneId.of("America/Argentina/Buenos_Aires");
    public record Valoracion(Integer puntuacion,String comentario){}
    private final JdbcTemplate jdbc;private final ContactoRegistro contactos;
    public ValoracionesController(JdbcTemplate j,ContactoRegistro c){jdbc=j;contactos=c;}
    @PostMapping("/api/abogados/contactos/mios/{id}/valoracion") @Transactional
    public ResponseEntity<?> crear(@AuthenticationPrincipal Jwt jwt,@PathVariable long id,@RequestBody Valoracion body){
        long ciudadano=ContactosController.titular(jwt,"CIUDADANO");contactos.detalle(id,ciudadano,true);String comentario=validar(body);
        try{jdbc.update("insert into valoracion_contacto(id_contacto,puntuacion,comentario) values(?,?,?)",id,body.puntuacion(),comentario);}
        catch(DuplicateKeyException ex){throw new ResponseStatusException(HttpStatus.CONFLICT,"Ya valoraste esta solicitud. Podés editar tu valoración.");}
        return ResponseEntity.status(HttpStatus.CREATED).body(contactos.detalle(id,ciudadano,true).get("valoracion"));
    }
    @PutMapping("/api/abogados/contactos/mios/{id}/valoracion") @Transactional
    public Object editar(@AuthenticationPrincipal Jwt jwt,@PathVariable long id,@RequestBody Valoracion body){
        long ciudadano=ContactosController.titular(jwt,"CIUDADANO");contactos.detalle(id,ciudadano,true);String comentario=validar(body);
        if(jdbc.update("update valoracion_contacto set puntuacion=?,comentario=?,actualizado_en=CURRENT_TIMESTAMP where id_contacto=?",body.puntuacion(),comentario,id)!=1)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"La valoración todavía no existe.");
        return contactos.detalle(id,ciudadano,true).get("valoracion");
    }
    private String validar(Valoracion v){
        if(v==null||v.puntuacion()==null||v.puntuacion()<1||v.puntuacion()>5)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Elegí una puntuación de 1 a 5 estrellas.");
        return ModeracionComentario.validar(v.comentario());
    }
    @GetMapping("/api/abogados/catalogo/{id}/valoraciones")
    public ResponseEntity<?> publicas(@PathVariable long id,@RequestParam(defaultValue="recientes") String orden){return listar(id,orden,null);}
    @GetMapping("/api/abogados/me/valoraciones")
    @Transactional(readOnly=true,isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public ResponseEntity<?> propias(@AuthenticationPrincipal Jwt jwt,@RequestParam(defaultValue="recientes") String orden,@RequestParam(required=false) String fecha){
        long abogado=ContactosController.titular(jwt,"ABOGADO");
        return listar(abogado,orden,fecha==null?null:fechaValida(fecha));
    }
    private LocalDate fechaValida(String fecha){
        LocalDate dia;
        try{
            dia=LocalDate.parse(fecha);
        }catch(DateTimeParseException e){
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Ingresá una fecha válida.");
        }
        if(!fecha.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")||dia.getYear()<1)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Ingresá una fecha válida.");
        if(dia.isAfter(LocalDate.now(ZONA)))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"La fecha no puede ser posterior a hoy.");
        return dia;
    }
    private ResponseEntity<?> listar(long abogado,String orden,LocalDate dia){
        if(!Set.of("recientes","antiguas").contains(orden))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Orden no válido.");
        if(jdbc.queryForObject("select count(*) from abogados_registrados where id_abogado=?",Long.class,abogado)!=1)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Abogado no encontrado.");
        // Las valoraciones ocultas por moderación (3.4.2.6) no se publican ni cuentan en el promedio.
        String filtro=" from valoracion_contacto v join contacto_whatsapp c on c.id=v.id_contacto where c.id_abogado=? and not v.oculta";
        Object[] args={abogado};
        if(dia!=null){
            filtro+=" and v.creado_en>=? and v.creado_en<?";
            args=new Object[]{abogado,Timestamp.from(dia.atStartOfDay(ZONA).toInstant()),
                Timestamp.from(dia.plusDays(1).atStartOfDay(ZONA).toInstant())};
        }
        String direccion="antiguas".equals(orden)?"asc":"desc";
        Map<String,Object> total=jdbc.queryForMap("select count(*) cantidad,coalesce(round(avg(v.puntuacion),2),0) promedio"+filtro,args);
        List<Map<String,Object>> rows=jdbc.query("select v.puntuacion,v.comentario,v.creado_en,v.actualizado_en"+filtro+" order by v.creado_en "+direccion+",v.id_contacto "+direccion,(r,n)->Map.<String,Object>of("puntuacion",r.getInt(1),"comentario",r.getString(2),"creadoEn",r.getTimestamp(3).toInstant().toString(),"actualizadoEn",r.getTimestamp(4).toInstant().toString()),args);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("cantidad",total.get("cantidad"),"promedio",total.get("promedio"),"valoraciones",rows));
    }
}
