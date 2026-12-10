package com.abogacia.microservicio_ciudadanos.gestor;

import com.abogacia.microservicio_ciudadanos.correo.CorreoNormalizado;
import com.abogacia.microservicio_ciudadanos.dto.CiudadanoResponse;
import com.abogacia.microservicio_ciudadanos.dto.RegistrarCiudadanoRequest;
import com.abogacia.microservicio_ciudadanos.entity.Ciudadano;
import com.abogacia.microservicio_ciudadanos.entity.Estado;
import com.abogacia.microservicio_ciudadanos.repository.CiudadanoRepository;
import com.abogacia.microservicio_ciudadanos.repository.EstadoRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

@Service
public class RegistrarCiudadanoGestor {

    private final CiudadanoRepository ciudadanoRepository;
    private final EstadoRepository estadoRepository;
    private final PasswordEncoder passwordEncoder;

    public RegistrarCiudadanoGestor(
            CiudadanoRepository ciudadanoRepository,
            EstadoRepository estadoRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.ciudadanoRepository = ciudadanoRepository;
        this.estadoRepository = estadoRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public CiudadanoResponse registrar(RegistrarCiudadanoRequest request) {

        if (!request.contrasena().equals(request.confirmarContrasena())) {
            throw new IllegalArgumentException("Las contraseñas no coinciden.");
        }
        if (request.contrasena().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("La contraseña excede el límite de 72 bytes de BCrypt.");
        }

        var existente = ciudadanoRepository.findByDni(request.dni());
        if (existente.isPresent()) {
            var cuenta = existente.get();
            if ("BAJA".equals(cuenta.getEstado().getNombreEstado())
                    && request.mail().equals(CorreoNormalizado.normalizar(cuenta.getMail()))) {
                throw new IllegalArgumentException("Reactivar cuenta");
            }
            throw new IllegalArgumentException(
                    "Ya existe un ciudadano registrado con ese DNI."
            );
        }

        if (ciudadanoRepository.existsByMail(request.mail())) {
            throw new IllegalArgumentException(
                    "Ya existe un ciudadano registrado con ese correo."
            );
        }

        Estado estadoPendiente = estadoRepository
                .findByNombreEstado("PENDIENTE")
                .orElseThrow(() ->
                        new IllegalStateException(
                                "No existe el estado PENDIENTE."
                        )
                );

        Ciudadano ciudadano = new Ciudadano();

        ciudadano.setDni(request.dni());
        ciudadano.setMail(request.mail());

        ciudadano.setContrasenaHash(
                passwordEncoder.encode(request.contrasena())
        );

        ciudadano.setEstado(estadoPendiente);

        return new CiudadanoResponse(ciudadanoRepository.saveAndFlush(ciudadano));
    }

}
