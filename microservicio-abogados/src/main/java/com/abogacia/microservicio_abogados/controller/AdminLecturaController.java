package com.abogacia.microservicio_abogados.controller;

import com.abogacia.microservicio_abogados.repository.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.*;
import java.util.Locale;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/admin/abogados")
@Profile("!abogados-dev")
@Transactional(readOnly = true)
public class AdminLecturaController {
    private final AbogadoRepository cuentas;
    private final VerificacionIdentidadRepository verificaciones;
    private final AuditoriaCuentaRepository auditoria;
    public AdminLecturaController(AbogadoRepository cuentas, VerificacionIdentidadRepository verificaciones, AuditoriaCuentaRepository auditoria) {
        this.cuentas = cuentas; this.verificaciones = verificaciones; this.auditoria = auditoria;
    }

    public record Conteo(String estado, long cantidad) {}
    /** total y porEstado cuentan cuentas creadas; sinTerminar son solicitudes de alta abandonadas o en curso. */
    public record Indicadores(long total, List<Conteo> porEstado, Instant consultadoEn, long sinTerminar) {}
    public record Identidad(Long id, String estadoCuenta, String estadoIdentidad, String estadoSesion,
        Instant inicio, Instant ultimaConsulta, Instant consentimientoFecha) {}

    @GetMapping("/indicadores")
    public ResponseEntity<Indicadores> indicadores() {
        var grupos = cuentas.contarPorEstadoAdmin().stream()
            .map(c -> new Conteo(c.getEstado(), c.getCantidad())).sorted(Comparator.comparing(Conteo::estado)).toList();
        return lectura(new Indicadores(grupos.stream().mapToLong(Conteo::cantidad).sum(), grupos, Instant.now(), cuentas.countByContrasenaHashIsNull()));
    }

    @GetMapping("/{id}/identidad")
    public ResponseEntity<Identidad> identidad(@PathVariable Long id) {
        if (id == null || id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador inválido.");
        var cuenta = cuentas.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada."));
        var local = verificaciones.findById(id).orElse(null);
        return lectura(new Identidad(id,
            cuenta.getEstado() == null ? "SIN_ESTADO" : cuenta.getEstado().getNombreEstado(),
            cuenta.getVerificacionDni() == null ? "SIN_RESULTADO" : cuenta.getVerificacionDni(),
            local == null ? "SIN_SESION" : local.estado,
            local == null ? null : local.inicio, local == null ? null : local.ultimaConsulta,
            local == null ? null : local.consentimientoFecha));
    }

    public record AbogadoFila(Long id, String nombre, String apellido, String nroMatricula, List<String> especialidades,
        boolean registroCompleto, String estadoCuenta, String estadoIdentidad, String estadoMatricula, Boolean matriculaVerificada, java.time.LocalDate fechaRegistro) {}
    /** US34: detalle profesional. Sin DNI, correo, teléfono, contraseñas, tokens, URLs de Didit ni documentos. */
    public record AbogadoDetalle(Long id, String nombre, String apellido, String nroMatricula, String colegioProfesional,
        String provincia, String localidad, List<String> especialidades, Integer aniosExperiencia, boolean registroCompleto, String estadoCuenta,
        String estadoIdentidad, String estadoMatricula, Boolean matriculaVerificada, Boolean correoConfirmado,
        java.time.LocalDate fechaRegistro) {}
    public record Movimiento(String accion, String estadoAnterior, String estadoResultante, Instant fecha, String administrador, String detalle) {}
    public record VerificacionFila(Long id, String nombre, String apellido, String estadoCuenta, String resultado,
        String estadoSesion, Instant inicio, Instant ultimaConsulta) {}
    public record Verificaciones(List<VerificacionFila> contenido, int pagina, int tamano, long total, int paginas) {}
    private static final Set<String> RESULTADOS = Set.of("", "PENDIENTE", "APROBADA", "RECHAZADA");
    public record Listado(List<AbogadoFila> contenido, int pagina, int tamano, long total, int paginas) {}

    @GetMapping
    public ResponseEntity<Listado> abogados(
            @RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String estado,
            @RequestParam(defaultValue = "") String identidad, @RequestParam(defaultValue = "") String matricula,
            @RequestParam(defaultValue = "0") int pagina, @RequestParam(defaultValue = "20") int tamano) {
        if (pagina < 0 || pagina > 100000 || tamano < 1 || tamano > 100 || q.length() > 100
                || estado.length() > 40 || identidad.length() > 40 || matricula.length() > 40)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Filtros o paginación inválidos.");
        String texto = q.trim().toLowerCase(Locale.ROOT);
        String patron = texto.isEmpty() ? "" : "%" + texto.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        var resultado = cuentas.buscarAdmin(patron, estado.trim(), identidad.trim(), matricula.trim(),
            PageRequest.of(pagina, tamano, Sort.by("apellido", "nombre", "idAbogado")));
        var filas = resultado.getContent().stream().map(a -> new AbogadoFila(a.getIdAbogado(), a.getNombre(), a.getApellido(),
            a.getNroMatricula(), especialidades(a), !a.esSolicitud(),
            a.getEstado() == null ? "SIN_ESTADO" : a.getEstado().getNombreEstado(),
            a.getVerificacionDni(), a.getValidacionMatricula(), a.getMatriculaVerificada(), a.getFechaRegistro())).toList();
        return lectura(new Listado(filas, pagina, tamano, resultado.getTotalElements(), resultado.getTotalPages()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AbogadoDetalle> detalle(@PathVariable Long id) {
        if (id == null || id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador inválido.");
        var a = cuentas.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada."));
        return lectura(new AbogadoDetalle(a.getIdAbogado(), a.getNombre(), a.getApellido(), a.getNroMatricula(),
            a.getColegioProfesional(), a.getProvincia(), a.getLocalidad(), especialidades(a), a.getAniosExperiencia(), !a.esSolicitud(),
            a.getEstado() == null ? "SIN_ESTADO" : a.getEstado().getNombreEstado(), a.getVerificacionDni(),
            a.getValidacionMatricula(), a.getMatriculaVerificada(), a.getCorreoConfirmado(), a.getFechaRegistro()));
    }

    /** US35/US36: suspensiones y rehabilitaciones registradas, de la más reciente a la más antigua. */
    @GetMapping("/{id}/historial")
    public ResponseEntity<List<Movimiento>> historial(@PathVariable Long id) {
        if (id == null || id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador inválido.");
        if (!cuentas.existsById(id)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada.");
        return lectura(auditoria.findTop50ByIdCuentaOrderByFechaDescIdDesc(id).stream()
            .map(m -> new Movimiento(m.getAccion(), m.getEstadoAnterior(), m.getEstadoResultante(), m.getFecha(), m.getAdministrador(), m.getDetalle())).toList());
    }

    /** US37: listado de verificaciones con búsqueda por usuario y filtro por resultado. Solo lectura. */
    @GetMapping("/verificaciones")
    public ResponseEntity<Verificaciones> verificaciones(@RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "") String resultado,
            @RequestParam(defaultValue = "0") int pagina, @RequestParam(defaultValue = "20") int tamano) {
        if (pagina < 0 || pagina > 100000 || tamano < 1 || tamano > 100 || q.length() > 100 || !RESULTADOS.contains(resultado.trim()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Filtros o paginación inválidos.");
        var datos = cuentas.buscarVerificacionesAdmin(patron(q), resultado.trim(), PageRequest.of(pagina, tamano));
        var filas = datos.getContent().stream().map(v -> new VerificacionFila(v.getId(), v.getNombre(), v.getApellido(),
            v.getEstadoCuenta() == null ? "SIN_ESTADO" : v.getEstadoCuenta(), v.getResultado(),
            v.getEstadoSesion() == null ? "SIN_SESION" : v.getEstadoSesion(), v.getInicio(), v.getUltimaConsulta())).toList();
        return lectura(new Verificaciones(filas, pagina, tamano, datos.getTotalElements(), datos.getTotalPages()));
    }

    private static String patron(String q) {
        String texto = q.trim().toLowerCase(Locale.ROOT);
        return texto.isEmpty() ? "" : "%" + texto.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }

    private static List<String> especialidades(com.abogacia.microservicio_abogados.entity.AbogadoRegistrado a) {
        return a.getEspecialidades() == null ? List.of() : a.getEspecialidades().stream().sorted().toList();
    }

    private static <T> ResponseEntity<T> lectura(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy", "no-referrer").body(body);
    }
}

