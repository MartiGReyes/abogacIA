package com.abogacia.microservicio_ciudadanos.controller;

import com.abogacia.microservicio_ciudadanos.dto.CiudadanoResponse;
import com.abogacia.microservicio_ciudadanos.dto.ConfirmarRegistroRequest;
import com.abogacia.microservicio_ciudadanos.dto.ModificarCiudadanoRequest;
import com.abogacia.microservicio_ciudadanos.dto.RegistrarCiudadanoRequest;
import com.abogacia.microservicio_ciudadanos.gestor.ConfirmarRegistroGestor;
import com.abogacia.microservicio_ciudadanos.gestor.ConsultarCiudadanoGestor;
import com.abogacia.microservicio_ciudadanos.gestor.ModificarCiudadanoGestor;
import com.abogacia.microservicio_ciudadanos.gestor.RegistrarCiudadanoGestor;
import com.abogacia.microservicio_ciudadanos.gestor.RegistrarBajaCiudadanoGestor;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.CacheControl;
import org.springframework.transaction.annotation.Transactional;
import com.abogacia.microservicio_ciudadanos.correo.CambiarCorreo;
import com.abogacia.microservicio_ciudadanos.repository.CiudadanoRepository;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@CrossOrigin(origins = "http://localhost:5173")
@RequestMapping("/api/ciudadanos")
public class CiudadanosController {

    private final CiudadanoRepository repository;
    @org.springframework.beans.factory.annotation.Autowired private CambiarCorreo cambioCorreo;

    private final RegistrarCiudadanoGestor registrarCiudadanoGestor;
    private final ConfirmarRegistroGestor confirmarRegistroGestor;
    private final ModificarCiudadanoGestor modificarCiudadanoGestor;
        private final ConsultarCiudadanoGestor consultarCiudadanoGestor;
        private final RegistrarBajaCiudadanoGestor registrarBajaCiudadanoGestor;

    public CiudadanosController(
            CiudadanoRepository repository,
            RegistrarCiudadanoGestor registrarCiudadanoGestor,
            ConfirmarRegistroGestor confirmarRegistroGestor,
                        ModificarCiudadanoGestor modificarCiudadanoGestor,
                        ConsultarCiudadanoGestor consultarCiudadanoGestor,
                        RegistrarBajaCiudadanoGestor registrarBajaCiudadanoGestor
    ) {
        this.repository = repository;
        this.registrarCiudadanoGestor = registrarCiudadanoGestor;
        this.confirmarRegistroGestor = confirmarRegistroGestor;
        this.modificarCiudadanoGestor = modificarCiudadanoGestor;
                this.consultarCiudadanoGestor = consultarCiudadanoGestor;
                this.registrarBajaCiudadanoGestor = registrarBajaCiudadanoGestor;
    }

    @PostMapping
    public ResponseEntity<CiudadanoResponse> registrar(
            @Valid @RequestBody RegistrarCiudadanoRequest request
    ) {

        CiudadanoResponse response =
                registrarCiudadanoGestor.registrar(request);

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    @GetMapping("/me")
    @PreAuthorize("authentication.token.getClaimAsString('rol') == 'CIUDADANO'")
    public CiudadanoResponse misDatos(@AuthenticationPrincipal Jwt jwt) {
        var ciudadano = repository.findById(Long.valueOf(jwt.getSubject()))
                .filter(c -> "REGISTRADO".equals(c.getEstado().getNombreEstado()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN));
        return consultarCiudadanoGestor.consultar(ciudadano.getDni());
    }

    private com.abogacia.microservicio_ciudadanos.entity.Ciudadano titularCorreo(Jwt jwt, boolean bloquear) {
        if (!"CIUDADANO".equals(jwt.getClaimAsString("rol"))) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        long id;
        try { id = Long.parseLong(jwt.getSubject()); }
        catch (NumberFormatException e) { throw new ResponseStatusException(HttpStatus.FORBIDDEN); }
        return (bloquear ? repository.findByIdForUpdate(id) : repository.findById(id))
                .filter(c -> c.getEstado()!=null && "REGISTRADO".equals(c.getEstado().getNombreEstado()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN));
    }

 @GetMapping("/me/correo") @Transactional(readOnly=true)
 public ResponseEntity<CambiarCorreo.Pendiente> estadoCorreo(@AuthenticationPrincipal Jwt jwt) {
  return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(cambioCorreo.estado(titularCorreo(jwt,false)));
 }

 public record NuevoCorreo(@NotBlank @Email @Size(max=254) String mail, @NotBlank @Size(max=72) String contrasena) {
  @Override public String toString(){return "NuevoCorreo[datos omitidos]";}
 }

 @PostMapping("/me/correo") @Transactional
 public CambiarCorreo.Pendiente iniciarCorreo(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody NuevoCorreo r) {
  return cambioCorreo.iniciar(titularCorreo(jwt,true),r.mail(),r.contrasena());
 }

 @PostMapping("/me/correo/reenviar") @Transactional
 public CambiarCorreo.Pendiente reenviarCorreo(@AuthenticationPrincipal Jwt jwt) {
  return cambioCorreo.reenviar(titularCorreo(jwt,true));
 }

 public record CodigoCambioCorreo(@NotBlank @Pattern(regexp="[0-9]{6}") String codigo) {
  @Override public String toString(){return "CodigoCambioCorreo[datos omitidos]";}
 }

 @PostMapping("/me/correo/confirmar") @Transactional
 public ResponseEntity<?> confirmarCorreo(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody CodigoCambioCorreo r) {
  var cuenta=titularCorreo(jwt,true);
  // Devolver el error permite confirmar en la transacción el intento fallido.
  if(!cambioCorreo.confirmar(cuenta,r.codigo())) {
   return ResponseEntity.badRequest().body(java.util.Map.of("error","Código incorrecto, vencido o sin intentos disponibles."));
  }
  return ResponseEntity.ok(new CiudadanoResponse(cuenta));
 }

 @DeleteMapping("/me/correo") @Transactional
 public ResponseEntity<Void> cancelarCorreo(@AuthenticationPrincipal Jwt jwt) {
  cambioCorreo.cancelar(titularCorreo(jwt,true));
  return ResponseEntity.noContent().build();
 }

    @PostMapping("/confirmar")
    public ResponseEntity<CiudadanoResponse> confirmarRegistro(
            @Valid @RequestBody ConfirmarRegistroRequest request
    ) {

        CiudadanoResponse response =
                confirmarRegistroGestor.confirmar(request).orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.BAD_REQUEST, "C?digo inv?lido, vencido o sin intentos disponibles."));

        return ResponseEntity.ok(response);
    }

    @PutMapping("/{dni}")
    @PreAuthorize("@cuentaPropia.permite(authentication, #dni)")
    public ResponseEntity<CiudadanoResponse> modificar(
            @PathVariable String dni,
            @Valid @RequestBody ModificarCiudadanoRequest request
    ) {

        CiudadanoResponse response =
                modificarCiudadanoGestor.modificar(dni, request);

        return ResponseEntity.ok(response);
    }

    @GetMapping("/{dni}")
    @PreAuthorize("@cuentaPropia.permite(authentication, #dni)")
    public ResponseEntity<CiudadanoResponse> consultar(
            @PathVariable String dni
    ) {

        CiudadanoResponse response =
                consultarCiudadanoGestor.consultar(dni);

        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{dni}/baja")
    @PreAuthorize("@cuentaPropia.permite(authentication, #dni)")
    public ResponseEntity<CiudadanoResponse> darDeBaja(
            @PathVariable String dni
    ) {

        CiudadanoResponse response =
                registrarBajaCiudadanoGestor.darDeBaja(dni);

        return ResponseEntity.ok(response);
    }
}
