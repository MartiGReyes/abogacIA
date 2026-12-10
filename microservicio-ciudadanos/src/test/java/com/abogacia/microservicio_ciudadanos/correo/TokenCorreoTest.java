package com.abogacia.microservicio_ciudadanos.correo;

import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import static org.junit.jupiter.api.Assertions.*;

class TokenCorreoTest {
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(4);

    @Test
    void generaSeisDigitosYAlmacenaConBcrypt() {
        assertTrue(TokenCorreo.nuevo().matches("[0-9]{6}"));
        String guardado = TokenCorreo.guardar("012345", passwords);
        assertFalse(guardado.startsWith("012345:"));
        var token = TokenCorreo.leer(guardado).orElseThrow();
        assertTrue(token.coincide("012345", passwords));
        assertFalse(token.coincide("012346", passwords));
        assertTrue(token.admiteIntento(Instant.now()));
        assertTrue(token.esperaReenvio(Instant.now()));
        assertFalse(token.esperaReenvio(Instant.now().plusSeconds(60)));
        assertFalse(token.admiteIntento(Instant.now().plusSeconds(1800)));
    }

    @Test
    void reconoceUnTokenAnteriorVigente() {
        String codigoAnterior = "0123456789".repeat(7) + "01234567";
        String guardado = "910041b19376594a6945efdd01eaa85ebd01d71c4cd6fe4ab0526a301e7e9e5d:"
                + Instant.now().plusSeconds(60).getEpochSecond();
        var token = TokenCorreo.leer(guardado).orElseThrow();
        assertTrue(token.admiteIntento(Instant.now()));
        assertTrue(token.coincide(codigoAnterior, passwords));
    }

    @Test
    void formatoAnteriorSinVencimientoSeRechaza() {
        assertTrue(TokenCorreo.leer("123456").isEmpty());
        assertTrue(TokenCorreo.leer(null).isEmpty());
    }
}
