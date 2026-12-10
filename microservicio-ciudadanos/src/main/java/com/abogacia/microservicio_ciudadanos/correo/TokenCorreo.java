package com.abogacia.microservicio_ciudadanos.correo;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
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
            if (campos.length == 2 && campos[0].matches("[0-9a-f]{64}")) {
                return Optional.of(new TokenCorreo(campos[0], Long.parseLong(campos[1]), 0));
            }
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
        if (!esAnterior()) return codigo.length() == 6 && passwords.matches(codigo, hash);
        if (codigo.length() == 6) return false;
        try {
            byte[] calculado = MessageDigest.getInstance("SHA-256")
                    .digest(("confirmar-ciudadano:" + codigo).getBytes(StandardCharsets.UTF_8));
            return MessageDigest.isEqual(HexFormat.of().parseHex(hash), calculado);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    public String registrarIntento() {
        return new TokenCorreo(hash, vence, intentos + 1).serializar();
    }

    private boolean esAnterior() {
        return hash.matches("[0-9a-f]{64}");
    }

    private String serializar() {
        return hash + ":" + vence + ":" + intentos;
    }
}
