package com.abogacia.microservicio_abogados.padron;
import org.springframework.stereotype.Service;
import com.abogacia.microservicio_abogados.repository.PadronEvidenciaRepository;
import com.abogacia.microservicio_abogados.entity.PadronEvidencia;
import java.text.Normalizer;
import java.util.*;
@Service
public class ValidarMatricula {
 /** RECHAZADA solo surge de una revisión administrativa de un caso PENDIENTE_REVISION. */
 public enum Resultado { VALIDADA, INEXISTENTE, INACTIVA, DNI_DISTINTO, PENDIENTE_REVISION, RECHAZADA }
 public static final String COLEGIO="Colegio de Abogados de Río Tercero";
 private final PadronEvidenciaRepository repository;
 public ValidarMatricula(PadronEvidenciaRepository repository){this.repository=repository;}
 public Resultado validar(String matricula,String dni,String colegio,String provincia){
  if(!normalizar(colegio).equals(normalizar(COLEGIO)) || !normalizar(provincia).equals("CORDOBA"))return Resultado.PENDIENTE_REVISION;
  var filas=repository.findByMatricula(matricula);
  if(filas.isEmpty())return repository.count()==0?Resultado.PENDIENTE_REVISION:Resultado.INEXISTENTE;
  Set<String> documentos=new HashSet<>(),estados=new HashSet<>(),nombres=new HashSet<>();
  for(var f:filas){
   if(!f.getDni().isBlank())documentos.add(f.getDni());
   if(!f.getEstado().isBlank())estados.add(f.getEstado());
   if(!f.getNombreCompleto().isBlank())nombres.add(normalizar(f.getNombreCompleto()));
  }
  if(documentos.stream().anyMatch(d->!d.matches("[0-9]{7,8}")))return Resultado.PENDIENTE_REVISION;
  if(documentos.size()>1 || estados.size()>1 || nombres.size()>1)return Resultado.PENDIENTE_REVISION;
  if(documentos.size()==1 && !documentos.contains(dni))return Resultado.DNI_DISTINTO;
  if(documentos.isEmpty() || estados.isEmpty() || nombres.isEmpty())return Resultado.PENDIENTE_REVISION;
  if(estados.contains("ACTIVO"))return Resultado.VALIDADA;
  if(estados.stream().anyMatch(Set.of("INACTIVO","BAJA","FALLECIDO","SUSPENDIDO","CANCELADO","CANCELADA","SUSPENDIDA","SUSPENSIÓN","TRAN/CANCELADA")::contains))return Resultado.INACTIVA;
  return Resultado.PENDIENTE_REVISION;
 }
 /**
  * Resultado efectivo de una cuenta: el padrón vigente y, solo si este es ambiguo (PENDIENTE_REVISION),
  * la decisión registrada por un administrador. Usar este método en login, recomendaciones, contacto y rehabilitación.
  */
 public Resultado validar(com.abogacia.microservicio_abogados.entity.AbogadoRegistrado a){
  var padron=validar(a.getNroMatricula(),a.getDni(),a.getColegioProfesional(),a.getProvincia());
  if(padron!=Resultado.PENDIENTE_REVISION || a.getRevisionMatricula()==null)return padron;
  return switch(a.getRevisionMatricula()){case "APROBADA"->Resultado.VALIDADA;case "RECHAZADA"->Resultado.RECHAZADA;default->padron;};
 }
 /** Motivo legible de un PENDIENTE_REVISION, con las mismas condiciones y en el mismo orden que validar(). */
 public String motivoRevision(String matricula,String dni,String colegio,String provincia){
  if(!normalizar(colegio).equals(normalizar(COLEGIO)) || !normalizar(provincia).equals("CORDOBA"))
   return "El colegio o la provincia no corresponden al padrón cargado (Río Tercero, Córdoba).";
  var filas=repository.findByMatricula(matricula);
  if(filas.isEmpty())return repository.count()==0?"Todavía no hay un padrón cargado para comparar.":null;
  Set<String> documentos=new HashSet<>(),estados=new HashSet<>(),nombres=new HashSet<>();
  for(var f:filas){
   if(!f.getDni().isBlank())documentos.add(f.getDni());
   if(!f.getEstado().isBlank())estados.add(f.getEstado());
   if(!f.getNombreCompleto().isBlank())nombres.add(normalizar(f.getNombreCompleto()));
  }
  if(documentos.stream().anyMatch(d->!d.matches("[0-9]{7,8}")))return "El padrón tiene un DNI con formato inválido para esta matrícula.";
  if(documentos.size()>1 || estados.size()>1 || nombres.size()>1)return "El padrón tiene registros contradictorios para esta matrícula (DNI, estado o nombre distintos).";
  if(documentos.size()==1 && !documentos.contains(dni))return null;
  if(documentos.isEmpty() || estados.isEmpty() || nombres.isEmpty())return "Al registro del padrón le faltan datos (DNI, estado o nombre).";
  if(estados.contains("ACTIVO"))return null;
  return "El estado informado por el padrón no es reconocido: "+String.join(", ",estados)+".";
 }
 static String normalizar(String texto){return Normalizer.normalize(texto == null ? "" : texto,Normalizer.Form.NFD).replaceAll("\\p{M}","").toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9 ]"," ").trim().replaceAll(" +"," ");}
}
