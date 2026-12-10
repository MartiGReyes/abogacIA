package com.abogacia.microservicio_ciudadanos.gestor;

import com.abogacia.microservicio_ciudadanos.correo.TokenCorreo;
import com.abogacia.microservicio_ciudadanos.dto.CiudadanoResponse;
import com.abogacia.microservicio_ciudadanos.dto.ConfirmarRegistroRequest;
import com.abogacia.microservicio_ciudadanos.dto.RegistrarCiudadanoRequest;
import com.abogacia.microservicio_ciudadanos.entity.Ciudadano;
import com.abogacia.microservicio_ciudadanos.entity.Estado;
import com.abogacia.microservicio_ciudadanos.repository.CiudadanoRepository;
import com.abogacia.microservicio_ciudadanos.repository.EstadoRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RegistroYConfirmacionGestorTest {

    private CiudadanoRepository ciudadanoRepository;
    private EstadoRepository estadoRepository;
    private PasswordEncoder passwordEncoder;
    private RegistrarCiudadanoGestor registrarGestor;
    private ConfirmarRegistroGestor confirmarGestor;

    @BeforeEach
    void setUp() {
        ciudadanoRepository = mock(CiudadanoRepository.class);
        estadoRepository = mock(EstadoRepository.class);
        passwordEncoder = org.mockito.Mockito.spy(new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(4));
        registrarGestor = new RegistrarCiudadanoGestor(
                ciudadanoRepository,
                estadoRepository,
                passwordEncoder
        );
        confirmarGestor = new ConfirmarRegistroGestor(
                ciudadanoRepository,
                new VerificarDniCiudadanoGestor(estadoRepository), passwordEncoder
        );

        when(ciudadanoRepository.saveAndFlush(any(Ciudadano.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void registroCorrectoCreaCiudadanoPendienteSinDatosPersonales() {
        RegistrarCiudadanoRequest request = solicitudValida();
        when(ciudadanoRepository.existsByMail(request.mail()))
                .thenReturn(false);
        when(estadoRepository.findByNombreEstado("PENDIENTE"))
                .thenReturn(Optional.of(new Estado("PENDIENTE")));

        CiudadanoResponse response = registrarGestor.registrar(request);

        assertEquals("PENDIENTE", response.getEstado());
        assertEquals(request.dni(), response.getDni());
        assertNull(response.getNroCelular());
        assertNull(response.getNombre());
        assertNull(response.getApellido());
        assertNull(response.getFechaNacimiento());
        verify(passwordEncoder).encode("clave-segura");
    }

    @Test
    void registroRechazaDniDuplicado() {
        RegistrarCiudadanoRequest request = solicitudValida();
        var existente = new Ciudadano();
        existente.setEstado(new Estado("REGISTRADO"));
        existente.setMail(request.mail());
        when(ciudadanoRepository.findByDni(request.dni())).thenReturn(Optional.of(existente));

        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class,
                () -> registrarGestor.registrar(request)
        );

        assertEquals(
                "Ya existe un ciudadano registrado con ese DNI.",
                exception.getMessage()
        );
        verify(ciudadanoRepository, never()).saveAndFlush(any(Ciudadano.class));
    }

    @Test
    void registroDeCuentaDadaDeBajaOfreceReactivarSoloConElMismoCorreo() {
        var request = solicitudValida();
        var existente = new Ciudadano();
        existente.setEstado(new Estado("BAJA"));
        existente.setMail(" ANA@example.com ");
        when(ciudadanoRepository.findByDni(request.dni())).thenReturn(Optional.of(existente));

        assertEquals("Reactivar cuenta", assertThrows(IllegalArgumentException.class,
                () -> registrarGestor.registrar(request)).getMessage());
        var otroCorreo = new RegistrarCiudadanoRequest(request.dni(), "otro@example.com",
                request.contrasena(), request.confirmarContrasena());
        assertEquals("Ya existe un ciudadano registrado con ese DNI.", assertThrows(IllegalArgumentException.class,
                () -> registrarGestor.registrar(otroCorreo)).getMessage());
        assertEquals("BAJA", existente.getEstado().getNombreEstado());
        verify(ciudadanoRepository, never()).saveAndFlush(any(Ciudadano.class));
    }

    @Test
    void registroRechazaMailDuplicado() {
        RegistrarCiudadanoRequest request = solicitudValida();
        when(ciudadanoRepository.existsByMail(request.mail()))
                .thenReturn(true);

        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class,
                () -> registrarGestor.registrar(request)
        );

        assertEquals(
                "Ya existe un ciudadano registrado con ese correo.",
                exception.getMessage()
        );
        verify(ciudadanoRepository, never()).saveAndFlush(any(Ciudadano.class));
    }

    @Test
    void registroRechazaContrasenasDistintas() {
        var request = new RegistrarCiudadanoRequest("12345678", "ana@example.com", "clave-segura", "otra-clave");
        assertThrows(IllegalArgumentException.class, () -> registrarGestor.registrar(request));
        verify(ciudadanoRepository, never()).saveAndFlush(any(Ciudadano.class));
    }

    @Test
    void confirmacionCorrectaConfirmaCorreoPeroQuedaPendienteHastaDidit() {
        String codigo = "012345";
        Ciudadano ciudadano = ciudadanoPendiente(codigo);
        ConfirmarRegistroRequest request = solicitudConfirmacion(codigo);
        when(ciudadanoRepository.findByMailForUpdate(ciudadano.getMail()))
                .thenReturn(Optional.of(ciudadano));

        CiudadanoResponse response = confirmarGestor.confirmar(request).orElseThrow();

        assertEquals("PENDIENTE", response.getEstado());
        assertTrue(response.getCorreoConfirmado());
        assertEquals("PENDIENTE", response.getVerificacionDni());
        assertNull(ciudadano.getCodigoConfirmacion());
        verify(estadoRepository, never()).findByNombreEstado("REGISTRADO");
        verify(ciudadanoRepository).save(ciudadano);
    }

    @Test
    void confirmarCorreoNoPuedeQuitarUnaSuspension() {
        Ciudadano ciudadano = ciudadanoPendiente("123456");
        ciudadano.setEstado(new Estado("SUSPENDIDO"));
        when(ciudadanoRepository.findByMailForUpdate(ciudadano.getMail()))
                .thenReturn(Optional.of(ciudadano));
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> confirmarGestor.confirmar(solicitudConfirmacion("123456")));
        assertEquals("SUSPENDIDO", ciudadano.getEstado().getNombreEstado());
        verify(ciudadanoRepository, never()).save(any(Ciudadano.class));
    }

    @Test
    void confirmacionRechazaCodigoIncorrecto() {
        Ciudadano ciudadano = ciudadanoPendiente("012345");
        when(ciudadanoRepository.findByMailForUpdate(ciudadano.getMail())).thenReturn(Optional.of(ciudadano));

        assertTrue(confirmarGestor.confirmar(solicitudConfirmacion("000000")).isEmpty());
        assertEquals(1, TokenCorreo.leer(ciudadano.getCodigoConfirmacion()).orElseThrow().intentos());
        verify(estadoRepository, never())
                .findByNombreEstado("REGISTRADO");
        verify(ciudadanoRepository, never()).save(any(Ciudadano.class));
    }

    @Test
    void confirmacionRechazaCodigoVencido() {
        String codigo = TokenCorreo.nuevo();
        Ciudadano ciudadano = ciudadanoPendiente(codigo);
        ciudadano.setCodigoConfirmacion(passwordEncoder.encode(codigo) + ":1:0");
        when(ciudadanoRepository.findByMailForUpdate(ciudadano.getMail())).thenReturn(Optional.of(ciudadano));

        assertTrue(confirmarGestor.confirmar(solicitudConfirmacion(codigo)).isEmpty());
        verify(ciudadanoRepository, never()).save(any(Ciudadano.class));
    }

    private RegistrarCiudadanoRequest solicitudValida() {
        return new RegistrarCiudadanoRequest("12345678", "ana@example.com", "clave-segura", "clave-segura");
    }

    private Ciudadano ciudadanoPendiente(String codigo) {
        Ciudadano ciudadano = new Ciudadano();
        ciudadano.setNombre("Ana");
        ciudadano.setApellido("Gomez");
        ciudadano.setDni("12345678");
        ciudadano.setFechaNacimiento(LocalDate.now().minusYears(30));
        ciudadano.setMail("ana@example.com");
        ciudadano.setEstado(new Estado("PENDIENTE"));
        ciudadano.setCodigoConfirmacion(TokenCorreo.guardar(codigo, passwordEncoder));
        return ciudadano;
    }

    private ConfirmarRegistroRequest solicitudConfirmacion(String codigo) {
        ConfirmarRegistroRequest request = new ConfirmarRegistroRequest();
        request.setMail("ana@example.com");
        request.setCodigo(codigo);
        return request;
    }
}
