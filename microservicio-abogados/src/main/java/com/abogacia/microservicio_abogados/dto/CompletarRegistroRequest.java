package com.abogacia.microservicio_abogados.dto;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.List;
/** Pasos 3 y 4 del registro profesional. Nombre, nacimiento, género y domicilio vienen de Didit, no del navegador. */
public record CompletarRegistroRequest(
 @NotEmpty @Size(max=8) List<@NotBlank @Size(max=100) String> especialidades,
 @Min(0) @Max(80) Integer aniosExperiencia,
 @DecimalMin("0") @Digits(integer=10,fraction=2) BigDecimal honorarios,
 @com.fasterxml.jackson.annotation.JsonAlias("ubicacion") @NotBlank @Size(max=255) String localidad,
 @Size(max=255) String direccionProfesional,
 @Size(max=2000) String descripcionProfesional,
 @NotBlank @Pattern(regexp="(?:[0-9]{1,6}|[0-9]{2}-[0-9]{1,5})") String nroMatricula,
 @Size(max=255) String colegioProfesional, @NotBlank @Size(max=100) String provincia,
 @Pattern(regexp="(?:\\+54[0-9]{1,27})?") String nroCelular,
 Boolean mostrarHonorarios, Boolean primeraConsultaGratis,
 @NotBlank @Size(min=8,max=72) String contrasena, @NotBlank @Size(max=72) String confirmarContrasena) {
 @Override public String toString() { return "CompletarRegistroRequest[datos omitidos]"; }
}
