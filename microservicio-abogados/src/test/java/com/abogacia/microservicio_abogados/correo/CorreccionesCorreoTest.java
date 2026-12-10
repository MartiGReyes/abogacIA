package com.abogacia.microservicio_abogados.correo;

import com.abogacia.microservicio_abogados.entity.AbogadoRegistrado;
import com.abogacia.microservicio_abogados.repository.AbogadoRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CorreccionesCorreoTest {
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(4);
    private final InterfazCorreo mail = mock(InterfazCorreo.class);
    private final AbogadoRepository cuentas = mock(AbogadoRepository.class);
    private final CambiarCorreo service = new CambiarCorreo(mail, cuentas, mock(JdbcTemplate.class), passwords);

    private AbogadoRegistrado cuenta() {
        ReflectionTestUtils.setField(service,"em",mock(jakarta.persistence.EntityManager.class));
        var a = new AbogadoRegistrado();
        a.setMail("old@fixture.invalid");
        a.setCorreoConfirmado(true);
        a.setContrasenaHash(passwords.encode("clave-actual"));
        return a;
    }

    @Test void mantieneCorreoAnteriorHastaValidarCodigoYNotificaElCambio() {
        var a = cuenta();
        assertThrows(ResponseStatusException.class, () -> service.iniciar(a,"new@fixture.invalid","incorrecta"));
        verifyNoInteractions(mail);
        assertEquals("new@fixture.invalid",service.iniciar(a," NEW@fixture.invalid ","clave-actual").correoPendiente());
        assertEquals("old@fixture.invalid",a.getMail());
        assertTrue(a.getCorreoConfirmado());
        var codigo = ArgumentCaptor.forClass(String.class);
        verify(mail).enviarMailConfirmacion(eq("new@fixture.invalid"),codigo.capture());
        assertTrue(codigo.getValue().matches("[0-9]{6}"));
        String incorrecto = codigo.getValue().equals("000000") ? "000001" : "000000";
        assertFalse(service.confirmar(a,incorrecto));
        assertEquals(1,TokenCorreo.leer(a.getTokenCorreoPendiente()).orElseThrow().intentos());
        assertTrue(service.confirmar(a,codigo.getValue()));
        assertEquals("new@fixture.invalid",a.getMail());
        assertNull(a.getCorreoPendiente());
        assertFalse(service.confirmar(a,codigo.getValue()));
        verify(mail).enviarAvisoCambio("old@fixture.invalid");
    }

    @Test void mismaDireccionNoEnviaYCancelarInvalidaElCodigo() {
        var a = cuenta();
        assertNull(service.iniciar(a," OLD@fixture.invalid ","irrelevante").correoPendiente());
        verifyNoInteractions(mail);
        service.iniciar(a,"new@fixture.invalid","clave-actual");
        service.cancelar(a);
        assertEquals("old@fixture.invalid",a.getMail());
        assertFalse(service.confirmar(a,"012345"));
    }

    @Test void codigoVencidoYLimiteDeIntentosExigenReenvio() {
        var a = cuenta();
        service.iniciar(a,"new@fixture.invalid","clave-actual");
        assertThrows(ResponseStatusException.class, () -> service.reenviar(a));
        a.prepararCambioCorreo("new@fixture.invalid",passwords.encode("012345")+":1:0");
        assertFalse(service.confirmar(a,"012345"));
        service.reenviar(a);
        a.prepararCambioCorreo("new@fixture.invalid",TokenCorreo.guardar("012345",passwords));
        for (int i=0;i<5;i++) assertFalse(service.confirmar(a,"000000"));
        assertFalse(service.confirmar(a,"012345"));
        assertEquals("old@fixture.invalid",a.getMail());
    }

 @Test void normalizaSinEliminarAlias(){assertEquals("usuario+alias@gmail.com",CorreoNormalizado.normalizar(" Usuario+Alias@Gmail.COM "));}
 @Test void cuotaNoSeEludeConMayusculasNiEspacios(){var q=new CuotaCorreo();q.reservar("Usuario@fixture.invalid");q.reservar(" usuario@fixture.invalid ");q.reservar("USUARIO@fixture.invalid");var ex=assertThrows(org.springframework.web.server.ResponseStatusException.class,()->q.reservar("usuario@fixture.invalid"));assertEquals(429,ex.getStatusCode().value());}
 @Test void altaLimitadaSinBloquearConfirmacionNormal()throws Exception{var f=new LimiteCorreo();for(int i=0;i<31;i++){var req=new org.springframework.mock.web.MockHttpServletRequest("POST","/api/abogados");var res=new org.springframework.mock.web.MockHttpServletResponse();f.doFilter(req,res,(q,r)->{});assertEquals(i==30?429:200,res.getStatus());}}
}
