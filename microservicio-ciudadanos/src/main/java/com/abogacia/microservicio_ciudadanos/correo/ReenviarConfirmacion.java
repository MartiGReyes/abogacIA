package com.abogacia.microservicio_ciudadanos.correo;
@org.springframework.stereotype.Service
public class ReenviarConfirmacion {
 private final com.abogacia.microservicio_ciudadanos.repository.CiudadanoRepository repository;
 private final InterfazCorreo correo;private final org.springframework.security.crypto.password.PasswordEncoder passwords;
 public ReenviarConfirmacion(com.abogacia.microservicio_ciudadanos.repository.CiudadanoRepository r,InterfazCorreo c,org.springframework.security.crypto.password.PasswordEncoder p){repository=r;correo=c;passwords=p;}
 @org.springframework.transaction.annotation.Transactional public void enviar(String mail){
  var found=repository.findByMailForUpdate(mail.trim().toLowerCase(java.util.Locale.ROOT));if(found.isEmpty())return;var a=found.get();
  if(Boolean.TRUE.equals(a.getCorreoConfirmado())||!"PENDIENTE".equals(a.getEstado().getNombreEstado()))return;

  if(a.getCodigoConfirmacion()==null && !"APROBADA".equals(a.getVerificacionDni()))return;
  if(TokenCorreo.leer(a.getCodigoConfirmacion()).filter(token -> token.esperaReenvio(java.time.Instant.now())).isPresent())return;
  String code=TokenCorreo.nuevo();
  a.setCodigoConfirmacion(TokenCorreo.guardar(code,passwords));
  repository.saveAndFlush(a);correo.enviarMailConfirmacion(a.getMail(),code);
 }
}
