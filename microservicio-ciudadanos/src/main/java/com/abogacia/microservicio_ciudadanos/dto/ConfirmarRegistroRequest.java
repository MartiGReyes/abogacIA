package com.abogacia.microservicio_ciudadanos.dto;

import com.abogacia.microservicio_ciudadanos.correo.CorreoNormalizado;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public class ConfirmarRegistroRequest {

    @NotBlank
    @Email
    private String mail;

    @NotBlank
    @Pattern(regexp = "[0-9]{6}|[0-9]{78}|[A-Za-z0-9_-]{43}")
    private String codigo;

    public String getMail() {
        return mail;
    }

    public void setMail(String mail) {
        this.mail = CorreoNormalizado.normalizar(mail);
    }

    public String getCodigo() {
        return codigo;
    }

    public void setCodigo(String codigo) {
        this.codigo = codigo;
    }
}