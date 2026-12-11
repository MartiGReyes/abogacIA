package com.abogacia.microservicio_abogados.gestor;

import com.abogacia.microservicio_abogados.entity.AuditoriaCuenta;
import com.abogacia.microservicio_abogados.padron.ValidarMatricula;
import com.abogacia.microservicio_abogados.repository.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Set;

/**
 * 3.4.2.4: aprobación o rechazo manual de una matrícula que el padrón deja en PENDIENTE_REVISION
 * (datos contradictorios, incompletos o fuera del padrón cargado). No reemplaza un resultado definitivo
 * del padrón: si este ya determina VALIDADA, INACTIVA, INEXISTENTE o DNI_DISTINTO, la revisión se rechaza.
 */
@Service
@Profile("!admin-readonly-test & !abogados-dev")
public class RevisarMatriculaGestor {
    private final AbogadoRepository cuentas;
    private final EstadoRepository estados;
    private final ValidarMatricula matriculas;
    private final AuditoriaCuentaRepository auditoria;

    public RevisarMatriculaGestor(AbogadoRepository cuentas, EstadoRepository estados, ValidarMatricula matriculas, AuditoriaCuentaRepository auditoria) {
        this.cuentas = cuentas; this.estados = estados; this.matriculas = matriculas; this.auditoria = auditoria;
    }

    public record Resultado(Long id, String estadoCuenta, String validacionMatricula, String revision) {}

    @Transactional
    public Resultado revisar(Long id, String decision, String motivo, String administrador) {
        if (administrador == null || administrador.isBlank()) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No se pudo identificar al administrador.");
        if (id == null || id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador inválido.");
        if (!Set.of("APROBAR", "RECHAZAR").contains(decision)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Elegí aprobar o rechazar la matrícula.");
        boolean aprobar = "APROBAR".equals(decision);
        String texto = motivo == null ? "" : motivo.trim();
        if (texto.length() > 500) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El motivo admite hasta 500 caracteres.");
        if (!aprobar && texto.length() < 5) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Indicá el motivo del rechazo.");

        var registrado = estados.bloquearAdministracion().orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "Falta el estado REGISTRADO."));
        var a = cuentas.findByIdForUpdate(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada."));
        if (a.getNroMatricula() == null || a.getNroMatricula().isBlank())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La cuenta todavía no informó una matrícula.");
        var padron = matriculas.validar(a.getNroMatricula(), a.getDni(), a.getColegioProfesional(), a.getProvincia());
        if (padron != ValidarMatricula.Resultado.PENDIENTE_REVISION)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El padrón ya determina el resultado de esta matrícula; no requiere revisión manual.");

        String anterior = a.getEstado() == null ? "" : a.getEstado().getNombreEstado();
        Instant ahora = Instant.now();
        a.registrarRevisionMatricula(aprobar ? "APROBADA" : "RECHAZADA", ahora, administrador.trim(), texto.isEmpty() ? null : texto);
        var efectivo = matriculas.validar(a);
        a.setValidacionMatricula(efectivo.name());
        a.setMatriculaVerificada(efectivo == ValidarMatricula.Resultado.VALIDADA);
        // Mismas reglas que el registro: una cuenta suspendida o dada de baja conserva su estado.
        if (!Set.of("BAJA", "SUSPENDIDO").contains(anterior)) {
            boolean habilitada = !a.esSolicitud() && a.getCorreoConfirmado() && "APROBADA".equals(a.getVerificacionDni())
                && efectivo == ValidarMatricula.Resultado.VALIDADA;
            a.setEstado(habilitada ? registrado : estados.findByNombreEstado("PENDIENTE")
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "Falta el estado PENDIENTE.")));
        }
        cuentas.saveAndFlush(a);
        String resultante = a.getEstado().getNombreEstado();
        auditoria.save(new AuditoriaCuenta(id, aprobar ? "MATRICULA_APROBADA" : "MATRICULA_RECHAZADA", anterior, resultante,
            ahora, administrador.trim(), texto.isEmpty() ? null : texto));
        return new Resultado(id, resultante, a.getValidacionMatricula(), a.getRevisionMatricula());
    }
}
