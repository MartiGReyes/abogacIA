package com.abogacia.microservicio_ciudadanos.repository;

import com.abogacia.microservicio_ciudadanos.entity.AuditoriaCuenta;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AuditoriaCuentaRepository extends JpaRepository<AuditoriaCuenta, Long> {
    List<AuditoriaCuenta> findTop50ByIdCuentaOrderByFechaDescIdDesc(Long idCuenta);
}
