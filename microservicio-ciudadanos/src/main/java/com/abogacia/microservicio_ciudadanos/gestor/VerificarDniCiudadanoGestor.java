package com.abogacia.microservicio_ciudadanos.gestor;

import com.abogacia.microservicio_ciudadanos.didit.DiditVerificadorIdentidad;
import com.abogacia.microservicio_ciudadanos.didit.VerificadorIdentidad;
import com.abogacia.microservicio_ciudadanos.entity.Ciudadano;
import com.abogacia.microservicio_ciudadanos.repository.EstadoRepository;
import org.springframework.stereotype.Service;
import java.time.LocalDate;
import static com.abogacia.microservicio_ciudadanos.didit.VerificadorIdentidad.Estado.*;

@Service
public class VerificarDniCiudadanoGestor {
    private final EstadoRepository estados;

    public VerificarDniCiudadanoGestor(EstadoRepository estados) { this.estados = estados; }

    /** Trusted backend adapter only. Must run inside the transaction that holds the account lock. */
    public String aplicar(Ciudadano c, VerificadorIdentidad.Resultado r) {
        if (r == null || !c.getSesionDidit().equals(r.sesion()) || r.evento() == null || r.evento().isBlank() || r.estado() == null)
            throw new IllegalArgumentException("Resultado de identidad inválido.");
        if (java.util.Set.of("BAJA", "SUSPENDIDO").contains(c.getEstado().getNombreEstado())) return null;
        c.setResultadoDiditId(r.evento());
        var estado = r.estado();
        String motivo = null;
        if (estado == APROBADA) {
            if (!DiditVerificadorIdentidad.coincideDni(c.getDni(), r.dni())) {
                estado = RECHAZADA;
            } else {
                estado = aplicarDatos(c, r.datos());
                if (estado == RECHAZADA) motivo = "MENOR_DE_EDAD";
            }
        }
        c.setVerificacionDni(estado.name());
        actualizarEstado(c);
        return motivo;
    }

    private VerificadorIdentidad.Estado aplicarDatos(Ciudadano ciudadano, VerificadorIdentidad.DatosPersonales datos) {
        if (datos == null) return PENDIENTE;
        var nacimiento = datos.fechaNacimiento();
        var hoy = LocalDate.now();
        if (nacimiento != null && !nacimiento.isAfter(hoy) && nacimiento.isAfter(hoy.minusYears(18))) {
            return RECHAZADA;
        }
        if (datos.nombre() != null) ciudadano.setNombre(datos.nombre());
        if (datos.apellido() != null) ciudadano.setApellido(datos.apellido());
        if (datos.genero() != null) ciudadano.setGenero(datos.genero());
        if (datos.domicilio() != null) ciudadano.setDireccion(datos.domicilio());
        if (nacimiento != null && !nacimiento.isAfter(hoy)) ciudadano.setFechaNacimiento(nacimiento);

        // El alta exige identidad nominal y evidencia de mayor?a de edad del documento.
        return datos.nombre() != null && datos.apellido() != null
                && nacimiento != null && !nacimiento.isAfter(hoy.minusYears(18)) ? APROBADA : PENDIENTE;
    }

    void reactivarBaja(Ciudadano c) {
        c.setEstado(estados.findByNombreEstado("PENDIENTE").orElseThrow());
        c.setAccesoRegistroHash(null);
        c.setAccesoRegistroVence(null);
        actualizarEstado(c);
    }

    /** Correo confirmado + identidad APROBADA pasan a REGISTRADO. BAJA nunca se reactiva. */
    public void actualizarEstado(Ciudadano c) {
        if (!"PENDIENTE".equals(c.getEstado().getNombreEstado())) return;
        if (c.getCorreoConfirmado() && "APROBADA".equals(c.getVerificacionDni())) {
            c.setEstado(estados.findByNombreEstado("REGISTRADO")
                    .orElseThrow(() -> new IllegalStateException("No existe el estado REGISTRADO.")));
        }
    }
}
