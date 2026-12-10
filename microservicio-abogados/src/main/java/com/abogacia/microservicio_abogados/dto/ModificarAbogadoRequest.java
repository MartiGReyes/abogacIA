package com.abogacia.microservicio_abogados.dto;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
public record ModificarAbogadoRequest(
 @NotBlank @Size(max=100) String nombre, @NotBlank @Size(max=100) String apellido,
 LocalDate fechaNacimiento, @NotBlank @Email @Size(max=255) String mail,
 @Pattern(regexp="(?:[+0-9() .-]{6,30})?") String nroCelular,
 @Size(max=255) String domicilio,
 @NotEmpty @Size(max=8) List<@NotBlank @Size(max=100) String> especialidades,
 @Min(0) @Max(80) Integer aniosExperiencia,
 @DecimalMin("0") @Digits(integer=10,fraction=2) BigDecimal honorarios,
 @Size(max=255) String ubicacion, @Size(max=255) String direccionProfesional,
 @Size(max=100) String provincia, @Size(max=255) String localidad,
 Boolean mostrarHonorarios, Boolean primeraConsultaGratis,
 @Size(max=2000) String descripcionProfesional) {
  public ModificarAbogadoRequest {mail=com.abogacia.microservicio_abogados.correo.CorreoNormalizado.normalizar(mail);}
}
