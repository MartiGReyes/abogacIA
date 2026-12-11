package com.abogacia.microservicio_ciudadanos.controller;

import com.abogacia.microservicio_ciudadanos.repository.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/admin/ciudadanos")
@Transactional(readOnly = true)
public class AdminLecturaController {
    private final CiudadanoRepository cuentas;
    private final VerificacionIdentidadRepository verificaciones;
    private final AuditoriaCuentaRepository auditoria;
    public AdminLecturaController(CiudadanoRepository cuentas, VerificacionIdentidadRepository verificaciones, AuditoriaCuentaRepository auditoria) {
        this.cuentas = cuentas; this.verificaciones = verificaciones; this.auditoria = auditoria;
    }

    public record Conteo(String estado, long cantidad) {}
    public record Indicadores(long total, List<Conteo> porEstado, Instant consultadoEn) {}
    public record Identidad(Long id, String estadoCuenta, String estadoIdentidad, String estadoSesion,
        Instant inicio, Instant ultimaConsulta, Instant consentimientoFecha) {}
    public record CiudadanoFila(Long id, String nombre, String apellido, String estadoCuenta, String estadoIdentidad) {}
    public record Listado(List<CiudadanoFila> contenido, int pagina, int tamano, long total, int paginas) {}
    /** 3.4.2.2: ficha del ciudadano. Sin DNI, correo, teléfono, domicilio, fecha de nacimiento ni credenciales. */
    public record CiudadanoDetalle(Long id, String nombre, String apellido, String estadoCuenta, String estadoIdentidad,
        boolean correoConfirmado, String estadoSesion, Instant inicioVerificacion, Instant ultimaConsulta) {}
    public record Movimiento(String accion, String estadoAnterior, String estadoResultante, Instant fecha, String administrador, String detalle) {}
    public record VerificacionFila(Long id, String nombre, String apellido, String estadoCuenta, String resultado,
        String estadoSesion, Instant inicio, Instant ultimaConsulta) {}
    public record Verificaciones(List<VerificacionFila> contenido, int pagina, int tamano, long total, int paginas) {}
    private static final Set<String> RESULTADOS = Set.of("", "PENDIENTE", "APROBADA", "RECHAZADA");

    @GetMapping
    public ResponseEntity<Listado> ciudadanos(@RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "") String estado, @RequestParam(defaultValue = "") String identidad,
            @RequestParam(defaultValue = "0") int pagina, @RequestParam(defaultValue = "10") int tamano) {
        if (pagina < 0 || pagina > 100000 || tamano < 1 || tamano > 100 || q.length() > 100 || estado.length() > 40
                || !Set.of("", "APROBADA", "RECHAZADA", "PENDIENTE", "SIN_RESULTADO").contains(identidad))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Búsqueda o paginación inválida.");
        var resultado = cuentas.buscarAdmin(patron(q), estado.trim(), identidad, PageRequest.of(pagina, tamano, Sort.by("apellido", "nombre", "idCiudadano")));
        var filas = resultado.getContent().stream().map(c -> new CiudadanoFila(c.getIdCiudadano(), c.getNombre(), c.getApellido(),
            c.getEstado() == null ? "SIN_ESTADO" : c.getEstado().getNombreEstado(), c.getVerificacionDni())).toList();
        return lectura(new Listado(filas, pagina, tamano, resultado.getTotalElements(), resultado.getTotalPages()));
    }

    @GetMapping("/indicadores")
    public ResponseEntity<Indicadores> indicadores() {
        var grupos = cuentas.contarPorEstadoAdmin().stream()
            .map(c -> new Conteo(c.getEstado(), c.getCantidad())).sorted(Comparator.comparing(Conteo::estado)).toList();
        return lectura(new Indicadores(grupos.stream().mapToLong(Conteo::cantidad).sum(), grupos, Instant.now()));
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

    @GetMapping("/{id}")
    public ResponseEntity<CiudadanoDetalle> detalle(@PathVariable Long id) {
        if (id == null || id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador inválido.");
        var c = cuentas.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada."));
        var v = verificaciones.findById(id).orElse(null);
        return lectura(new CiudadanoDetalle(c.getIdCiudadano(), c.getNombre(), c.getApellido(),
            c.getEstado() == null ? "SIN_ESTADO" : c.getEstado().getNombreEstado(), c.getVerificacionDni(), c.getCorreoConfirmado(),
            v == null ? "SIN_SESION" : v.estado, v == null ? null : v.inicio, v == null ? null : v.ultimaConsulta));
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

    private static <T> ResponseEntity<T> lectura(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy", "no-referrer").body(body);
    }
}

