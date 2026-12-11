package com.abogacia.microservicio_abogados.extension;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.*;

/**
 * 3.4.2.6: moderación de valoraciones publicadas. Los comentarios ya pasan el filtro automático
 * (ModeracionComentario) al crearse; esta revisión humana permite ocultar o restaurar una valoración.
 * Una valoración oculta deja de mostrarse en el perfil público y no cuenta en promedios ni estadísticas.
 */
@RestController
@RequestMapping("/api/admin/abogados/valoraciones")
@Profile("!admin-readonly-test & !abogados-dev")
public class AdminModeracionController {
    private static final String TABLAS = " from valoracion_contacto v join contacto_whatsapp c on c.id = v.id_contacto"
        + " join abogados_registrados a on a.id_abogado = c.id_abogado";
    private static final String COLUMNAS = "select v.id_contacto, v.puntuacion, v.comentario, v.creado_en, v.actualizado_en, v.oculta,"
        + " v.moderada_en, v.moderada_por, v.motivo_moderacion, a.id_abogado, a.nombre, a.apellido, c.nombre autor";
    private final JdbcTemplate jdbc;

    public AdminModeracionController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public record Accion(@NotNull Boolean confirmacion, String motivo) {}

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> listar(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String estado,
            @RequestParam(defaultValue = "0") int pagina, @RequestParam(defaultValue = "20") int tamano) {
        if (pagina < 0 || pagina > 100000 || tamano < 1 || tamano > 100 || q.length() > 100 || !Set.of("", "VISIBLE", "OCULTA").contains(estado))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Filtros o paginación inválidos.");
        StringBuilder filtro = new StringBuilder(" where 1=1");
        List<Object> args = new ArrayList<>();
        String texto = q.trim().toLowerCase(Locale.ROOT);
        if (!texto.isEmpty()) {
            String patron = "%" + texto.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
            filtro.append(" and (lower(coalesce(a.nombre, '')) like ? escape '!' or lower(coalesce(a.apellido, '')) like ? escape '!'"
                + " or lower(v.comentario) like ? escape '!')");
            args.addAll(List.of(patron, patron, patron));
        }
        if (!estado.isEmpty()) filtro.append(estado.equals("OCULTA") ? " and v.oculta" : " and not v.oculta");
        long total = Objects.requireNonNull(jdbc.queryForObject("select count(*)" + TABLAS + filtro, Long.class, args.toArray()));
        long ocultas = Objects.requireNonNull(jdbc.queryForObject("select count(*) from valoracion_contacto where oculta", Long.class));
        List<Object> pag = new ArrayList<>(args); pag.add(tamano); pag.add((long) pagina * tamano);
        var filas = jdbc.query(COLUMNAS + TABLAS + filtro + " order by v.creado_en desc, v.id_contacto desc limit ? offset ?",
            (rs, n) -> fila(rs), pag.toArray());
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("contenido", filas); body.put("pagina", pagina); body.put("tamano", tamano); body.put("total", total);
        body.put("paginas", (int) ((total + tamano - 1) / tamano)); body.put("ocultas", ocultas);
        return lectura(body);
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> detalle(@PathVariable long id) {
        return lectura(buscar(id));
    }

    @PostMapping("/{id}/ocultar")
    @Transactional
    public ResponseEntity<Map<String, Object>> ocultar(@PathVariable long id, @Valid @RequestBody Accion request, @AuthenticationPrincipal Jwt jwt) {
        confirmar(request);
        String motivo = request.motivo() == null ? "" : request.motivo().trim();
        if (motivo.length() < 5 || motivo.length() > 500) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Indicá el motivo de la moderación (5 a 500 caracteres).");
        cambiar(id, true, motivo, administrador(jwt));
        return lectura(buscar(id));
    }

    @PostMapping("/{id}/restaurar")
    @Transactional
    public ResponseEntity<Map<String, Object>> restaurar(@PathVariable long id, @Valid @RequestBody Accion request, @AuthenticationPrincipal Jwt jwt) {
        confirmar(request);
        cambiar(id, false, null, administrador(jwt));
        return lectura(buscar(id));
    }

    private void cambiar(long id, boolean ocultar, String motivo, String admin) {
        if (id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador inválido.");
        int filas = jdbc.update("update valoracion_contacto set oculta = ?, moderada_en = ?, moderada_por = ?, motivo_moderacion = ?"
            + " where id_contacto = ? and oculta = ?", ocultar, Timestamp.from(java.time.Instant.now()), admin, motivo, id, !ocultar);
        if (filas == 1) return;
        buscar(id); // 404 si no existe
        throw new ResponseStatusException(HttpStatus.CONFLICT, ocultar ? "La valoración ya está oculta." : "La valoración ya está visible.");
    }

    private Map<String, Object> buscar(long id) {
        if (id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador inválido.");
        var filas = jdbc.query(COLUMNAS + TABLAS + " where v.id_contacto = ?", (rs, n) -> fila(rs), id);
        if (filas.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Valoración no encontrada.");
        return filas.get(0);
    }

    private static Map<String, Object> fila(ResultSet rs) throws SQLException {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getLong("id_contacto")); m.put("puntuacion", rs.getInt("puntuacion")); m.put("comentario", rs.getString("comentario"));
        m.put("creadaEn", instante(rs.getTimestamp("creado_en"))); m.put("actualizadaEn", instante(rs.getTimestamp("actualizado_en")));
        m.put("oculta", rs.getBoolean("oculta")); m.put("moderadaEn", instante(rs.getTimestamp("moderada_en")));
        m.put("moderadaPor", rs.getString("moderada_por")); m.put("motivoModeracion", rs.getString("motivo_moderacion"));
        m.put("idAbogado", rs.getLong("id_abogado"));
        m.put("abogado", String.join(" ", Objects.toString(rs.getString("nombre"), ""), Objects.toString(rs.getString("apellido"), "")).trim());
        // Solo el nombre que el ciudadano declaró en la solicitud; sin teléfono, correo ni identificadores.
        m.put("autor", rs.getString("autor"));
        return m;
    }

    private static String instante(Timestamp t) { return t == null ? null : t.toInstant().toString(); }

    private static void confirmar(Accion request) {
        if (!Boolean.TRUE.equals(request.confirmacion())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Confirmá la operación.");
    }

    private static String administrador(Jwt jwt) {
        if (jwt == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No se pudo identificar al administrador.");
        String correo = jwt.getClaimAsString("correo");
        return correo != null && !correo.isBlank() ? correo : jwt.getSubject();
    }

    private static <T> ResponseEntity<T> lectura(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy", "no-referrer").body(body);
    }
}
