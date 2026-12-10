package com.abogacia.microservicio_abogados.controller;

import com.abogacia.microservicio_abogados.gestor.AdministrarCuentaGestor;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;

@RestController
@RequestMapping("/api/admin/abogados")
@Profile("!admin-readonly-test & !abogados-dev")
public class AdminGestionController {
    private final AdministrarCuentaGestor cuentas;
    public AdminGestionController(AdministrarCuentaGestor cuentas) { this.cuentas = cuentas; }
    public record Confirmacion(@NotNull Boolean confirmacion) {}
    @PostMapping("/{id}/suspender")
    public ResponseEntity<AdministrarCuentaGestor.Resultado> suspender(@PathVariable Long id, @Valid @RequestBody Confirmacion request, @AuthenticationPrincipal Jwt jwt) {
        return cambiar(id, request, true, jwt);
    }
    @PostMapping("/{id}/rehabilitar")
    public ResponseEntity<AdministrarCuentaGestor.Resultado> rehabilitar(@PathVariable Long id, @Valid @RequestBody Confirmacion request, @AuthenticationPrincipal Jwt jwt) {
        return cambiar(id, request, false, jwt);
    }
    private ResponseEntity<AdministrarCuentaGestor.Resultado> cambiar(Long id, Confirmacion request, boolean suspender, Jwt jwt) {
        if (!Boolean.TRUE.equals(request.confirmacion())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Confirmá la operación.");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(cuentas.cambiar(id, suspender, administrador(jwt)));
    }
    /** Responsable registrado en la auditoría: correo del claim firmado, o el sujeto del token. */
    static String administrador(Jwt jwt) {
        if (jwt == null) return null;
        String correo = jwt.getClaimAsString("correo");
        return correo != null && !correo.isBlank() ? correo : jwt.getSubject();
    }
}
