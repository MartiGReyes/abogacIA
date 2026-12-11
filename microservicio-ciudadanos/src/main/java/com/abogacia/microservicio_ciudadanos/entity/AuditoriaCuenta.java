package com.abogacia.microservicio_ciudadanos.entity;

import jakarta.persistence.*;
import java.time.Instant;

/** US35/US36: registro interno de suspensiones y rehabilitaciones. Solo se insertan filas; no se editan. */
@Entity
@Table(name = "auditoria_cuenta", indexes = @Index(name = "ix_auditoria_cuenta_cuenta", columnList = "id_cuenta, fecha"))
public class AuditoriaCuenta {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_auditoria")
    private Long id;
    @Column(name = "id_cuenta", nullable = false)
    private Long idCuenta;
    @Column(nullable = false, length = 20)
    private String accion;
    @Column(name = "estado_anterior", length = 40)
    private String estadoAnterior;
    @Column(name = "estado_resultante", nullable = false, length = 40)
    private String estadoResultante;
    @Column(nullable = false)
    private Instant fecha;
    @Column(nullable = false, length = 254)
    private String administrador;
    /** Motivo informado por el administrador (por ejemplo, el de un rechazo de matrícula). */
    @Column(length = 500)
    private String detalle;

    protected AuditoriaCuenta() {}

    public AuditoriaCuenta(Long idCuenta, String accion, String estadoAnterior, String estadoResultante, Instant fecha, String administrador) {
        this.idCuenta = idCuenta; this.accion = accion; this.estadoAnterior = estadoAnterior;
        this.estadoResultante = estadoResultante; this.fecha = fecha; this.administrador = administrador;
    }

    public AuditoriaCuenta(Long idCuenta, String accion, String estadoAnterior, String estadoResultante, Instant fecha, String administrador, String detalle) {
        this(idCuenta, accion, estadoAnterior, estadoResultante, fecha, administrador);
        this.detalle = detalle;
    }

    public Long getId() { return id; }
    public Long getIdCuenta() { return idCuenta; }
    public String getAccion() { return accion; }
    public String getEstadoAnterior() { return estadoAnterior; }
    public String getEstadoResultante() { return estadoResultante; }
    public Instant getFecha() { return fecha; }
    public String getAdministrador() { return administrador; }
    public String getDetalle() { return detalle; }
}
