package com.abogacia.microservicio_abogados.gestor;

import com.abogacia.microservicio_abogados.entity.Estado;
import com.abogacia.microservicio_abogados.repository.*;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
@Profile("!admin-readonly-test & !abogados-dev")
public class AdministrarCuentaGestor {
    private final AbogadoRepository cuentas;
    private final EstadoRepository estados;
    private final AuditoriaCuentaRepository auditoria;
    private final com.abogacia.microservicio_abogados.padron.ValidarMatricula matriculas;
    public AdministrarCuentaGestor(AbogadoRepository cuentas, EstadoRepository estados, AuditoriaCuentaRepository auditoria, com.abogacia.microservicio_abogados.padron.ValidarMatricula matriculas) {
        this.cuentas = cuentas; this.estados = estados; this.auditoria = auditoria; this.matriculas = matriculas;
    }
    public record Resultado(Long id, String estadoCuenta) {}

    @Transactional
    public Resultado cambiar(Long id, boolean suspender, String administrador) {
        if (administrador == null || administrador.isBlank()) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No se pudo identificar al administrador.");
        if (id == null || id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador inválido.");
        var registrado = estados.bloquearAdministracion().orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "Falta el estado REGISTRADO."));
        var c = cuentas.findByIdForUpdate(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada."));
        String actual = c.getEstado() == null ? "" : c.getEstado().getNombreEstado();
        if (suspender) {
            if ("SUSPENDIDO".equals(actual)) return new Resultado(id, actual);
            if (!java.util.Set.of("REGISTRADO", "PENDIENTE").contains(actual))
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Solo se pueden suspender cuentas registradas o pendientes; una baja no se reactiva.");
            var suspendido = estados.findByNombreEstado("SUSPENDIDO").orElseGet(() -> {
                var nuevo = new Estado(); nuevo.setNombreEstado("SUSPENDIDO"); return estados.saveAndFlush(nuevo);
            });
            c.setEstado(suspendido);
            c.setAccesoRegistroHash(null); c.setAccesoRegistroVence(null);
        } else {
            if (!"SUSPENDIDO".equals(actual)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Solo se puede rehabilitar una cuenta suspendida.");
            var validacion = matriculas.validar(c.getNroMatricula(), c.getDni(), c.getColegioProfesional(), c.getProvincia());
            c.setValidacionMatricula(validacion.name());
            c.setMatriculaVerificada(validacion == com.abogacia.microservicio_abogados.padron.ValidarMatricula.Resultado.VALIDADA);
            boolean habilitada = !c.esSolicitud() && c.getCorreoConfirmado() && "APROBADA".equals(c.getVerificacionDni()) && "VALIDADA".equals(c.getValidacionMatricula());
            c.setEstado(habilitada ? registrado : estados.findByNombreEstado("PENDIENTE")
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "Falta el estado PENDIENTE.")));
        }
        cuentas.saveAndFlush(c);
        String resultante = c.getEstado().getNombreEstado();
        auditoria.save(new com.abogacia.microservicio_abogados.entity.AuditoriaCuenta(id, suspender ? "SUSPENSION" : "REHABILITACION",
            actual, resultante, java.time.Instant.now(), administrador.trim()));
        return new Resultado(id, resultante);
    }
}
