package com.abogacia.microservicio_ciudadanos.gestor;

import com.abogacia.microservicio_ciudadanos.correo.TokenCorreo;
import com.abogacia.microservicio_ciudadanos.dto.CiudadanoResponse;
import com.abogacia.microservicio_ciudadanos.dto.ConfirmarRegistroRequest;
import com.abogacia.microservicio_ciudadanos.repository.CiudadanoRepository;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ConfirmarRegistroGestor {

    private final CiudadanoRepository ciudadanoRepository;
    private final VerificarDniCiudadanoGestor verificarDniCiudadanoGestor;
    private final PasswordEncoder passwords;

    public ConfirmarRegistroGestor(CiudadanoRepository ciudadanoRepository,
                                   VerificarDniCiudadanoGestor verificarDniCiudadanoGestor,
                                   PasswordEncoder passwords) {
        this.ciudadanoRepository = ciudadanoRepository;
        this.verificarDniCiudadanoGestor = verificarDniCiudadanoGestor;
        this.passwords = passwords;
    }

    @Transactional
    public Optional<CiudadanoResponse> confirmar(ConfirmarRegistroRequest request) {
        var encontrado = ciudadanoRepository.findByMailForUpdate(request.getMail());
        if (encontrado.isEmpty()) return Optional.empty();

        var ciudadano = encontrado.get();
        if (ciudadano.getEstado() == null || Set.of("BAJA", "SUSPENDIDO").contains(ciudadano.getEstado().getNombreEstado())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cuenta no habilitada.");
        }
        if (Boolean.TRUE.equals(ciudadano.getCorreoConfirmado())) return Optional.empty();

        var vigente = TokenCorreo.leer(ciudadano.getCodigoConfirmacion())
                .filter(token -> token.admiteIntento(Instant.now()));
        if (vigente.isEmpty()) return Optional.empty();

        var token = vigente.get();
        if (!token.coincide(request.getCodigo(), passwords)) {
            // El controlador responde con error despu?s de confirmar la transacci?n.
            ciudadano.setCodigoConfirmacion(token.registrarIntento());
            return Optional.empty();
        }

        ciudadano.setCorreoConfirmado(true);
        verificarDniCiudadanoGestor.actualizarEstado(ciudadano);
        ciudadano.setCodigoConfirmacion(null);
        ciudadanoRepository.save(ciudadano);
        return Optional.of(new CiudadanoResponse(ciudadano));
    }
}
