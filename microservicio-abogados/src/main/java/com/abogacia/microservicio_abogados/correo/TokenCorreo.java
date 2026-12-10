package com.abogacia.microservicio_abogados.correo;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Guarda hash, vencimiento e intentos en el campo de confirmaci?n existente. */
public record TokenCorreo(String hash, long vence, int intentos) {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final long VIGENCIA_SEGUNDOS = 1800;
    private static final long ESPERA_REENVIO_SEGUNDOS = 60;
    private static final int MAX_INTENTOS = 5;

    public static String nuevo() {
        return String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
    }

    public static String guardar(String codigo, PasswordEncoder passwords) {
        return new TokenCorreo(passwords.encode(codigo), Instant.now().getEpochSecond() + VIGENCIA_SEGUNDOS, 0)
                .serializar();
    }

    public static Optional<TokenCorreo> leer(String guardado) {
        if (guardado == null) return Optional.empty();
        String[] campos = guardado.split(":", -1);
        try {
            if (campos.length == 3) {
                return Optional.of(new TokenCorreo(campos[0], Long.parseLong(campos[1]), Integer.parseInt(campos[2])));
            }
        } catch (NumberFormatException ex) {
            return Optional.empty();
        }
        return Optional.empty();
    }

    public boolean admiteIntento(Instant ahora) {
        return vence > ahora.getEpochSecond() && intentos < MAX_INTENTOS;
    }

    public boolean esperaReenvio(Instant ahora) {
        return vence > ahora.getEpochSecond() + VIGENCIA_SEGUNDOS - ESPERA_REENVIO_SEGUNDOS;
    }

    public boolean coincide(String codigo, PasswordEncoder passwords) {
        return passwords.matches(codigo, hash);
    }

    public String registrarIntento() {
        return new TokenCorreo(hash, vence, intentos + 1).serializar();
    }


    private String serializar() {
        return hash + ":" + vence + ":" + intentos;
    }
}
