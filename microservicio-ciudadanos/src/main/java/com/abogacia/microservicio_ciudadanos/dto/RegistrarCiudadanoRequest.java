package com.abogacia.microservicio_ciudadanos.dto;

import com.abogacia.microservicio_ciudadanos.correo.CorreoNormalizado;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegistrarCiudadanoRequest(
        @NotBlank @Pattern(regexp = "[0-9]{7,8}") String dni,
        @NotBlank @Email @Size(max = 254) String mail,
        @NotBlank @Size(min = 8, max = 72) String contrasena,
        @NotBlank @Size(max = 72) String confirmarContrasena) {
    public RegistrarCiudadanoRequest {
        mail = CorreoNormalizado.normalizar(mail);
    }

    @Override
    public String toString() {
        return "RegistrarCiudadanoRequest[datos omitidos]";
    }
}
