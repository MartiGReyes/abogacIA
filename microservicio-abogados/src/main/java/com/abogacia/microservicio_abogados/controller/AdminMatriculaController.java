package com.abogacia.microservicio_abogados.controller;

import com.abogacia.microservicio_abogados.gestor.RevisarMatriculaGestor;
import com.abogacia.microservicio_abogados.padron.ValidarMatricula;
import com.abogacia.microservicio_abogados.repository.AbogadoRepository;
import com.abogacia.microservicio_abogados.repository.PadronEvidenciaRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

/** 3.4.2.4: información de la matrícula frente al padrón y revisión manual de los casos ambiguos. */
@RestController
@RequestMapping("/api/admin/abogados")
@Profile("!admin-readonly-test & !abogados-dev")
public class AdminMatriculaController {
    private final AbogadoRepository cuentas;
    private final PadronEvidenciaRepository evidencias;
    private final ValidarMatricula matriculas;
    private final RevisarMatriculaGestor revision;

    public AdminMatriculaController(AbogadoRepository cuentas, PadronEvidenciaRepository evidencias, ValidarMatricula matriculas, RevisarMatriculaGestor revision) {
        this.cuentas = cuentas; this.evidencias = evidencias; this.matriculas = matriculas; this.revision = revision;
    }

    /** Evidencia del padrón sin DNI: solo si coincide con el de la cuenta. */
    public record Evidencia(String nombreCompleto, String estado, Boolean coincideDni) {}
    public record Revision(String decision, Instant fecha, String administrador, String motivo) {}
    public record Matricula(Long id, String nombre, String apellido, String nroMatricula, String colegioProfesional, String provincia,
        String estadoCuenta, String validacionMatricula, String resultadoPadron, boolean requiereRevision, String motivoRevision,
        List<Evidencia> evidencias, Revision revision) {}
    public record Decision(@NotNull Boolean confirmacion, String decision, String motivo) {}

    @GetMapping("/{id}/matricula")
    @Transactional(readOnly = true)
    public ResponseEntity<Matricula> matricula(@PathVariable Long id) {
        if (id == null || id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador inválido.");
        var a = cuentas.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada."));
        String nro = a.getNroMatricula();
        ValidarMatricula.Resultado padron = nro == null ? null : matriculas.validar(nro, a.getDni(), a.getColegioProfesional(), a.getProvincia());
        boolean requiere = padron == ValidarMatricula.Resultado.PENDIENTE_REVISION;
        var filas = nro == null ? List.<Evidencia>of() : evidencias.findByMatricula(nro).stream()
            .map(e -> new Evidencia(e.getNombreCompleto(), e.getEstado(), e.getDni() == null || e.getDni().isBlank() ? null : e.getDni().equals(a.getDni())))
            .toList();
        var r = a.getRevisionMatricula() == null ? null
            : new Revision(a.getRevisionMatricula(), a.getRevisionMatriculaFecha(), a.getRevisionMatriculaAdmin(), a.getRevisionMatriculaMotivo());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy", "no-referrer").body(new Matricula(
            a.getIdAbogado(), a.getNombre(), a.getApellido(), nro, a.getColegioProfesional(), a.getProvincia(),
            a.getEstado() == null ? "SIN_ESTADO" : a.getEstado().getNombreEstado(), a.getValidacionMatricula(),
            padron == null ? null : padron.name(), requiere,
            requiere ? matriculas.motivoRevision(nro, a.getDni(), a.getColegioProfesional(), a.getProvincia()) : null, filas, r));
    }

    @PostMapping("/{id}/matricula")
    public ResponseEntity<RevisarMatriculaGestor.Resultado> revisar(@PathVariable Long id, @Valid @RequestBody Decision request, @AuthenticationPrincipal Jwt jwt) {
        if (!Boolean.TRUE.equals(request.confirmacion())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Confirmá la operación.");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(revision.revisar(id, request.decision(), request.motivo(), AdminGestionController.administrador(jwt)));
    }
}
