package com.abogacia.microservicio_abogados.correo;

import com.abogacia.microservicio_abogados.entity.AbogadoRegistrado;
import com.abogacia.microservicio_abogados.repository.AbogadoRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** El controlador mantiene bloqueada la cuenta durante cada operación. */
@Service
public class CambiarCorreo {
    @PersistenceContext private EntityManager em;
    private final InterfazCorreo correo;
    private final AbogadoRepository cuentas;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;

    public CambiarCorreo(InterfazCorreo correo, AbogadoRepository cuentas, JdbcTemplate jdbc, PasswordEncoder passwords) {
        this.correo = correo;
        this.cuentas = cuentas;
        this.jdbc = jdbc;
        this.passwords = passwords;
    }

    public record Pendiente(String correoPendiente) {
        @Override public String toString() { return "Pendiente[datos omitidos]"; }
    }

    public Pendiente estado(AbogadoRegistrado a) {
        return new Pendiente(a.getCorreoPendiente());
    }

    public Pendiente iniciar(AbogadoRegistrado a, String mail, String contrasena) {
        String nuevo = CorreoNormalizado.normalizar(mail);
        if (CorreoNormalizado.normalizar(a.getMail()).equals(nuevo)) return estado(a);
        if (contrasena.getBytes(StandardCharsets.UTF_8).length > 72
                || !passwords.matches(contrasena, a.getContrasenaHash())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "La contraseña actual no es correcta.");
        }
        comprobarDisponible(a, nuevo);
        if (nuevo.equals(a.getCorreoPendiente())
                && TokenCorreo.leer(a.getTokenCorreoPendiente()).filter(t -> t.esperaReenvio(Instant.now())).isPresent()) {
            return estado(a);
        }
        return enviar(a, nuevo);
    }

    public Pendiente reenviar(AbogadoRegistrado a) {
        String nuevo = a.getCorreoPendiente();
        if (nuevo == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "No hay un cambio de correo pendiente.");
        if (TokenCorreo.leer(a.getTokenCorreoPendiente()).filter(t -> t.esperaReenvio(Instant.now())).isPresent()) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Esperá un minuto antes de reenviar el código.");
        }
        comprobarDisponible(a, nuevo);
        return enviar(a, nuevo);
    }

    private Pendiente enviar(AbogadoRegistrado a, String nuevo) {
        String codigo = TokenCorreo.nuevo();
        a.prepararCambioCorreo(nuevo, TokenCorreo.guardar(codigo, passwords));
        em.flush();
        correo.enviarMailConfirmacion(nuevo, codigo);
        return estado(a);
    }

    public boolean confirmar(AbogadoRegistrado a, String codigo) {
        String nuevo = a.getCorreoPendiente();
        var pendiente = TokenCorreo.leer(a.getTokenCorreoPendiente());
        if (nuevo == null || pendiente.isEmpty() || !pendiente.get().admiteIntento(Instant.now())) return false;
        var token = pendiente.get();
        if (!token.coincide(codigo, passwords)) {
            a.prepararCambioCorreo(nuevo, token.registrarIntento());
            return false;
        }
        comprobarDisponible(a, nuevo);
        String anterior = a.getMail();
        revocarRecuperacion(a);
        a.setMail(nuevo);
        a.setCorreoConfirmado(true);
        a.setAccesoRegistroHash(null);
        a.setAccesoRegistroVence(null);
        cancelar(a);
        em.flush();
        correo.enviarAvisoCambio(anterior);
        return true;
    }

    public void cancelar(AbogadoRegistrado a) {
        a.prepararCambioCorreo(null, null);
    }

    private void comprobarDisponible(AbogadoRegistrado a, String mail) {
        if (cuentas.existsByMailIgnoreCaseAndIdAbogadoNot(mail, a.getIdAbogado())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El correo ya pertenece a otra cuenta.");
        }
    }

    private void revocarRecuperacion(AbogadoRegistrado a) {
  jdbc.execute((org.springframework.jdbc.core.ConnectionCallback<Void>)con->{
   boolean table=false;try(var rs=con.getMetaData().getTables(con.getCatalog(),null,null,new String[]{"TABLE"})){while(rs.next())if("recuperacion_cuenta".equalsIgnoreCase(rs.getString("TABLE_NAME"))&&"public".equalsIgnoreCase(rs.getString("TABLE_SCHEM")))table=true;}
   if(table)try(var statement=con.prepareStatement("delete from recuperacion_cuenta where cuenta_id=?")){statement.setLong(1,a.getIdAbogado());statement.executeUpdate();}return null;
  });
    }
}
