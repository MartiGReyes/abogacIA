package com.abogacia.microservicio_ciudadanos.repository;

import com.abogacia.microservicio_ciudadanos.entity.Ciudadano;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface CiudadanoRepository extends JpaRepository<Ciudadano, Long> {

    @org.springframework.data.jpa.repository.Query(value = """
        select c from Ciudadano c left join fetch c.estado e
        where (:q = '' or lower(coalesce(c.nombre, '')) like :q escape '!'
            or lower(coalesce(c.apellido, '')) like :q escape '!')
        and (:estado = '' or e.nombreEstado = :estado)
        and (:identidad = '' or (:identidad = 'SIN_RESULTADO' and c.verificacionDni is null) or c.verificacionDni = :identidad)
        """, countQuery = """
        select count(c) from Ciudadano c left join c.estado e
        where (:q = '' or lower(coalesce(c.nombre, '')) like :q escape '!'
            or lower(coalesce(c.apellido, '')) like :q escape '!')
        and (:estado = '' or e.nombreEstado = :estado)
        and (:identidad = '' or (:identidad = 'SIN_RESULTADO' and c.verificacionDni is null) or c.verificacionDni = :identidad)
        """)
    org.springframework.data.domain.Page<Ciudadano> buscarAdmin(
        @org.springframework.data.repository.query.Param("q") String q,
        @org.springframework.data.repository.query.Param("estado") String estado,
        @org.springframework.data.repository.query.Param("identidad") String identidad,
        org.springframework.data.domain.Pageable pagina);

    /** US37: verificaciones de identidad registradas localmente (resultado oficial recibido de Didit). */
    interface VerificacionFila {
        Long getId(); String getNombre(); String getApellido(); String getEstadoCuenta();
        String getResultado(); String getEstadoSesion(); java.time.Instant getInicio(); java.time.Instant getUltimaConsulta();
    }
    @org.springframework.data.jpa.repository.Query(value = """
        select c.idCiudadano as id, c.nombre as nombre, c.apellido as apellido, e.nombreEstado as estadoCuenta,
            coalesce(c.verificacionDni, 'PENDIENTE') as resultado, v.estado as estadoSesion,
            v.inicio as inicio, v.ultimaConsulta as ultimaConsulta
        from Ciudadano c left join c.estado e left join VerificacionIdentidad v on v.idCiudadano = c.idCiudadano
        where (c.verificacionDni is not null or v.idCiudadano is not null)
        and (:q = '' or lower(coalesce(c.nombre, '')) like :q escape '!'
            or lower(coalesce(c.apellido, '')) like :q escape '!')
        and (:resultado = '' or coalesce(c.verificacionDni, 'PENDIENTE') = :resultado)
        order by v.ultimaConsulta desc nulls last, c.apellido, c.nombre, c.idCiudadano
        """, countQuery = """
        select count(c) from Ciudadano c left join VerificacionIdentidad v on v.idCiudadano = c.idCiudadano
        where (c.verificacionDni is not null or v.idCiudadano is not null)
        and (:q = '' or lower(coalesce(c.nombre, '')) like :q escape '!'
            or lower(coalesce(c.apellido, '')) like :q escape '!')
        and (:resultado = '' or coalesce(c.verificacionDni, 'PENDIENTE') = :resultado)
        """)
    org.springframework.data.domain.Page<VerificacionFila> buscarVerificacionesAdmin(
        @org.springframework.data.repository.query.Param("q") String q,
        @org.springframework.data.repository.query.Param("resultado") String resultado,
        org.springframework.data.domain.Pageable pagina);

    interface ConteoEstado { String getEstado(); long getCantidad(); }
    @org.springframework.data.jpa.repository.Query("select coalesce(e.nombreEstado, 'SIN_ESTADO') as estado, count(c) as cantidad from Ciudadano c left join c.estado e group by e.nombreEstado")
    java.util.List<ConteoEstado> contarPorEstadoAdmin();

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select c from Ciudadano c where lower(trim(c.mail))=lower(trim(:mail))")
    Optional<Ciudadano> findByMailForUpdate(@org.springframework.data.repository.query.Param("mail") String mail);
    boolean existsByDni(String dni);

    @org.springframework.data.jpa.repository.Query("select (count(c)>0) from Ciudadano c where lower(trim(c.mail))=lower(trim(:mail))")
    boolean existsByMail(@org.springframework.data.repository.query.Param("mail") String mail);

    Optional<Ciudadano> findByDni(String dni);

    @org.springframework.data.jpa.repository.Query("select c from Ciudadano c where lower(trim(c.mail))=lower(trim(:mail))")
    Optional<Ciudadano> findByMail(@org.springframework.data.repository.query.Param("mail") String mail);
    Optional<Ciudadano> findByCodigoConfirmacion(String codigoConfirmacion);

    Optional<Ciudadano> findByAccesoRegistroHash(String hash);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select c from Ciudadano c where c.idCiudadano = :id")
    Optional<Ciudadano> findByIdForUpdate(@org.springframework.data.repository.query.Param("id") Long id);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select c from Ciudadano c where c.dni = :dni")
    Optional<Ciudadano> findByDniForUpdate(@org.springframework.data.repository.query.Param("dni") String dni);

}
