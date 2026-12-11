import {test,expect,type Page} from '@playwright/test'
const lawyer={idAbogado:881001,nombre:'Profesional',apellido:'Sintético',mail:'profesional@example.invalid',especialidades:['Derecho Laboral'],contactoHabilitado:true,matriculaVerificada:true,identidadVerificada:true,perfilPrueba:false,cuentaPrueba:false,ubicacion:'Entorno de prueba',nroCelular:null}
const consulta='Me despidieron sin causa.'
const orientacion='Conservá la comunicación del despido para revisar tu situación laboral.'
const evidenceDir=process.env.MEJORAS_EVIDENCE_DIR??'../../.private-mejoras-interfaz-20261115'
async function fixtures(page:Page,rol='CIUDADANO'){
 const writes:{path:string;body:any}[]=[],errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({rol})=>{
  if(rol)sessionStorage.setItem('abogacia.sesion',JSON.stringify({rol,token:'fixture.'+btoa(JSON.stringify({rol,exp:Math.floor(Date.now()/1000)+3600}))+'.synthetic',expiresAt:Date.now()+3600000,idUsuario:'881101'}))
  ;(window as any).preparedUrl=''
  window.open=(()=>({opener:null,closed:false,close(){},location:{replace(url:string){(window as any).preparedUrl=url}}})) as any
 },{rol})
 const origin=new URL(String(test.info().project.use.baseURL??'http://127.0.0.1:5204')).origin
 await page.route(url=>url.origin!==origin,r=>r.abort())
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname
  const body=req.method()==='GET'?null:req.postDataJSON()
  if(req.method()!=='GET')writes.push({path:p,body})
  const json=(v:unknown)=>route.fulfill({json:v})
  if(p==='/api/lexi/orientacion')return json(body.chatInput.includes('divor')?{orientacion:'Por ahora solo puedo orientarte en temas laborales (Ley de Contrato de Trabajo): despidos, indemnizaciones, sueldos, aguinaldo, vacaciones, jornada y licencias. Tu consulta es de otra materia, así que te conviene hablarlo directamente con un abogado',estado:'FUERA_DE_ALCANCE',mostrarAbogados:false}:{orientacion:body.chatInput===consulta?orientacion:'Orientación correspondiente a '+body.chatInput,estado:'RESPONDIDA',mostrarAbogados:true})
  if(p==='/api/ciudadanos/me')return json({idCiudadano:881101,nombre:'Ciudadano',apellido:'Sintético',mail:'ciudadano@example.invalid'})
  if(p==='/api/ciudadanos/me/consultas-lexi')return json([])
  if(p==='/api/abogados/me')return json(lawyer)
  if(['/api/abogados/catalogo','/api/abogados/recomendaciones'].includes(p))return json([lawyer])
  if(p.endsWith('/estadisticas/consultas'))return json({granularidad:'diaria',consultas:[]})
  if(p.endsWith('/estadisticas/ingresos'))return json({granularidad:'diaria',ingresos:[]})
  if(p.endsWith('/estadisticas'))return json({desde:url.searchParams.get('desde'),hasta:url.searchParams.get('hasta'),mes:url.searchParams.get('mes'),indicadores:{recibidas:1,pendientes:1,en_curso:0,finalizadas:0},areas:[{area:'Derecho Laboral',cantidad:1}],valoraciones:{cantidad:0,promedio:null},acumulado:{cantidad:0,total:null},mensual:{cantidad:0,total:null},periodo:{cantidad:0,total:null},consultas:[],ingresos:[],asesoramientos:[],granularidad:'diaria',consultadoEn:'2026-11-15T10:00:00Z'})
  if(p==='/api/abogados/contacto/whatsapp')return json({url:'https://wa.me/5493510000009?text='+encodeURIComponent(body.mensajeConfirmado),aviso:'Mensaje sintético; confirmá su envío en WhatsApp.'})
  if(p.endsWith('/valoracion'))return json({puntuacion:body.puntuacion,comentario:body.comentario})
  if(p.endsWith('/valoraciones'))return json({promedio:null,cantidad:0,valoraciones:[]})
  if(p==='/api/abogados/contactos/mios')return json([{id:881201,abogado:'Profesional Sintético',nombre:'Ciudadano Sintético',telefono:'+5493510000009',resumen:'Consulta sintética',estado:'PENDIENTE',creadoEn:'2026-11-15T10:00:00Z',actualizadoEn:'2026-11-15T10:00:00Z'}])
  if(p==='/api/abogados/contactos/mios/881201')return json({id:881201,abogado:'Profesional Sintético',nombre:'Ciudadano Sintético',telefono:'+5493510000009',resumen:'Consulta sintética',estado:'PENDIENTE',creadoEn:'2026-11-15T10:00:00Z',actualizadoEn:'2026-11-15T10:00:00Z',valoracion:null})
  if(p.startsWith('/api/admin/')){
   if(p.endsWith('/indicadores'))return json({total:1,porEstado:[{estado:'REGISTRADO',cantidad:1}],consultadoEn:'2026-11-15T10:00:00Z'})
   if(p.endsWith('/padron'))return json({matriculasAlmacenadas:1,filas:1,versiones:['Sintética']})
   if(p.endsWith('/identidad'))return json({id:881001,estadoCuenta:'REGISTRADO',estadoIdentidad:'SIN_RESULTADO',estadoSesion:'SIN_SESION',inicio:null,ultimaConsulta:null,consentimientoFecha:null})
   return json({contenido:[{id:881001,nombre:'Cuenta',apellido:'Sintética',estadoCuenta:'REGISTRADO',estadoIdentidad:'SIN_RESULTADO',estadoMatricula:'SIN_RESULTADO',matriculaVerificada:false,fechaRegistro:'2026-11-15'}],total:1,pagina:0,paginas:1,tamano:20})
  }
  if(p.includes('/casos')||p.endsWith('/contactos'))return json([])
  return route.fulfill({status:404,json:{error:'API no simulada: '+p}})
 })
 return {writes,errors}
}
async function ask(page:Page,text:string){await page.getByLabel('Tu consulta para Lexi').fill(text);await page.getByRole('button',{name:'Enviar mensaje a Lexi'}).click();await expect(page.locator('.typing-indicator')).toHaveCount(0)}
async function choose(page:Page){await page.getByRole('button',{name:'Sí, ver abogados',exact:true}).click();await page.locator('.recommendation').getByRole('button',{name:/^(Contactar|Consultar)$/}).click()}
const close=(page:Page)=>page.getByRole('dialog').last().getByRole('button',{name:'Cerrar ventana'}).click()
async function noOverflow(page:Page){expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true)}

test('Buscar abogados queda activo en amarillo y se desmarca al volver a Inicio',async({page,isMobile})=>{
 await fixtures(page)
 await page.goto('/mis-consultas')
 const nav=page.getByRole('navigation',{name:'Navegación principal'})
 const abrirMenu=()=>nav.getByRole('button',{name:'Abrir menú de navegación'}).click()
 const buscar=nav.getByRole('button',{name:'Buscar abogados',exact:true})
 const inicio=nav.getByRole('button',{name:'Inicio',exact:true})
 if(isMobile)await abrirMenu()
 await buscar.click()
 await expect(page).toHaveURL(/\/#catalog$/)
 if(isMobile)await abrirMenu()
 await expect(buscar).toHaveAttribute('aria-current','location')
 await expect(buscar).toHaveCSS('color','rgb(240, 214, 159)')
 await expect(inicio).not.toHaveAttribute('aria-current','page')
 await inicio.click()
 await expect(page).toHaveURL(/\/$/)
 if(isMobile)await abrirMenu()
 await expect(inicio).toHaveAttribute('aria-current','page')
 await expect(buscar).not.toHaveAttribute('aria-current','location')
})

test('Contacto autocompleta el celular guardado y conserva la edición del ciudadano',async({page})=>{
 const f=await fixtures(page)
 let mostrarPerfil:()=>void=()=>{}
 const perfilPendiente=new Promise<void>(resolve=>{mostrarPerfil=resolve})
 await page.route('**/api/ciudadanos/me',async route=>{
  await perfilPendiente
  return route.fulfill({json:{idCiudadano:881101,nombre:'Ciudadano',apellido:'Sintético',mail:'ciudadano@example.invalid',nroCelular:'+54 9 351 000 0009'}})
 })
 await page.goto('/')
 const contactar=page.getByRole('button',{name:/^(Contactar|Consultar)$/}).first()
 await contactar.click()
 const telefono=page.getByLabel('Teléfono de contacto')
 await expect(telefono).toHaveValue('')
 try {
  await telefono.fill('93510000008')
 } finally {
  mostrarPerfil()
 }
 await expect(page.getByLabel('Nombre y apellido')).toHaveValue('Ciudadano Sintético')
 await expect(telefono).toHaveValue('93510000008')
 await close(page)
 await contactar.click()
 await expect(telefono).toHaveValue('93510000009')
 await expect(page.getByLabel('Mensaje para WhatsApp')).toHaveValue(/\+5493510000009/)
 await telefono.clear()
 await expect(telefono).toHaveValue('')
 expect(f.writes.filter(x=>x.path==='/api/abogados/contacto/whatsapp')).toHaveLength(0)
})

test('Lexi: resúmenes actuales, rechazo y catálogo sin resumen obligatorio',async({page},info)=>{
 const f=await fixtures(page);await page.goto('/')
 await page.getByRole('button',{name:'Consultar a Lexi',exact:true}).first().click()
 await ask(page,consulta);await choose(page)
 await expect(page.getByLabel('A. Consulta del ciudadano')).toHaveValue(consulta)
 await expect(page.getByLabel('B. Orientación de Lexi')).toHaveValue(orientacion)
 await page.getByLabel('Teléfono de contacto').fill('+5493510000009')
 const dialog=page.getByRole('dialog').last(),send=dialog.getByRole('button',{name:'Abrir WhatsApp',exact:true})
 await expect(send).toBeDisabled();await dialog.getByRole('checkbox').check()
 await page.getByLabel('B. Orientación de Lexi').fill(orientacion+' Texto revisado.')
 await expect(dialog.getByRole('checkbox')).not.toBeChecked()
 const preview=await page.getByLabel('Mensaje para WhatsApp').inputValue()
 expect(preview).toContain('Consulta del ciudadano:\n'+consulta);expect(preview).toContain('Orientación de Lexi:\n'+orientacion)
 await noOverflow(page);await page.screenshot({path:`${evidenceDir}/contacto-${info.project.name}.png`})
 await page.locator('.lexi-contact-excerpts').screenshot({path:`${evidenceDir}/resumenes-${info.project.name}.png`})
 await close(page);await ask(page,'Necesito revisar mis vacaciones laborales.');await choose(page)
 await expect(page.getByLabel('A. Consulta del ciudadano')).toHaveValue('Necesito revisar mis vacaciones laborales.')
 await expect(page.getByLabel('B. Orientación de Lexi')).not.toHaveValue(orientacion)
 await close(page);await ask(page,'Quiero divorciarme')
 await expect(page.getByRole('button',{name:'Sí, ver abogados',exact:true})).toHaveCount(0)
 await expect(page.locator('.recommendation')).toHaveCount(0)
 await close(page);await page.getByRole('button',{name:/^(Contactar|Consultar)$/}).first().click()
 await expect(page.getByRole('textbox',{name:'Resumen de tu consulta',exact:true})).toBeVisible()
 await expect(page.getByLabel('A. Consulta del ciudadano')).toHaveCount(0)
 await expect(page.getByLabel('Mensaje para WhatsApp')).toHaveValue(/Resumen:\s*$/)
 expect(f.writes.filter(x=>x.path==='/api/abogados/contacto/whatsapp')).toHaveLength(0);expect(f.errors).toEqual([])
})

test('WhatsApp preparado contiene ambos apartados y requiere confirmación',async({page})=>{
 const f=await fixtures(page);await page.goto('/');await page.getByRole('button',{name:'Consultar a Lexi',exact:true}).first().click()
 await ask(page,consulta);await choose(page);await page.getByLabel('Teléfono de contacto').fill('+5493510000009')
 const dialog=page.getByRole('dialog').last();await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Abrir WhatsApp',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Tu consulta está lista en WhatsApp'})).toBeVisible()
 const sent=f.writes.find(x=>x.path==='/api/abogados/contacto/whatsapp')!.body
 expect(sent.consentimiento).toBe(true);expect(sent.resumen).toContain(consulta);expect(sent.resumen).toContain(orientacion);expect(sent.resumen.length).toBeLessThanOrEqual(800)
 expect(sent.mensajeConfirmado).toContain('Consulta del ciudadano:');expect(sent.mensajeConfirmado).toContain('Orientación de Lexi:')
 expect(decodeURIComponent(await page.evaluate(()=>(window as any).preparedUrl))).toContain(sent.mensajeConfirmado)
 expect(f.errors).toEqual([])
})

test('Reportes conserva ruta y métricas',async({page},info)=>{
 const f=await fixtures(page,'ABOGADO');await page.goto('/panel/estadisticas')
 await expect(page.getByRole('heading',{name:'Reportes de mi actividad',exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Reportes',exact:true}).last()).toHaveAttribute('aria-current','page')
 await expect(page.getByRole('heading',{name:'Consultas por área jurídica'})).toBeVisible();await expect(page.getByText('Filtros de reportes',{exact:true})).toHaveCount(0)
 await expect(page.getByText('Estadísticas',{exact:true})).toHaveCount(0)
 for(const titulo of ['Ingreso total acumulado','Ingreso mensual']){
  const tarjeta=page.locator('section.kpi').filter({has:page.getByRole('heading',{name:titulo,exact:true})})
  await expect(tarjeta.getByText('$0',{exact:true})).toBeVisible()
 }
 await expect(page.getByRole('heading',{name:'Ingreso del período',exact:true})).toHaveCount(0)
 await noOverflow(page);await page.screenshot({path:`${evidenceDir}/reportes-${info.project.name}.png`});expect(f.errors).toEqual([])
})

test('US21 filtra consultas sin actualizar el resto de los reportes',async({page})=>{
 await fixtures(page,'ABOGADO')
 const pedidos:{desde:string;hasta:string}[]=[]
 let generales=0
 let responderError=false
 await page.route('**/api/abogados/me/estadisticas?*',route=>{generales++;return route.fallback()})
 await page.route('**/api/abogados/me/estadisticas/consultas?*',route=>{
  const filtros=new URL(route.request().url()).searchParams
  const desde=filtros.get('desde')!,hasta=filtros.get('hasta')!
  pedidos.push({desde,hasta})
  if(responderError)return route.fulfill({status:503,json:{error:'Servicio de consultas no disponible'}})
  return route.fulfill({json:{desde,hasta,granularidad:'diaria',consultas:[{periodo:desde,valor:desde==='2020-01-02'?0:2,cantidad:2}]}})
 })
 await page.goto('/panel/estadisticas')
 const hoy=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Cordoba'}).format(new Date())
 const predeterminado={desde:hoy.slice(0,7)+'-01',hasta:hoy}
 const caja=page.getByRole('region',{name:'Consultas recibidas por período'})
 const filtrar=caja.getByRole('button',{name:'Filtrar',exact:true})
 await expect.poll(()=>pedidos.at(-1)).toEqual(predeterminado)
 await expect(caja.getByRole('group',{name:'Cantidad de consultas recibidas por período'})).toBeVisible()
 const pedidosIniciales=pedidos.length
 await expect(page.getByRole('heading',{name:'Ingreso mensual',exact:true})).toBeVisible()
 await filtrar.click()
 await expect(caja.getByRole('alert')).toContainText('Completá')
 const desde=caja.getByRole('textbox',{name:'Fecha desde',exact:true})
 const hasta=caja.getByRole('textbox',{name:'Fecha hasta',exact:true})
 await desde.fill('02/01/2020')
 await hasta.fill('01/01/2020')
 await filtrar.click()
 await expect(caja.getByRole('alert')).toContainText('no puede ser posterior a Fecha hasta')
 await hasta.fill('01/01/2099')
 await filtrar.click()
 await expect(caja.getByRole('alert')).toContainText('posteriores a hoy')
 expect(pedidos).toHaveLength(pedidosIniciales)
 await caja.getByLabel('Calendario para fecha hasta').fill('2020-01-03')
 await expect(hasta).toHaveValue('03/01/2020')
 const antes=generales
 responderError=true
 await filtrar.click()
 await expect(caja.getByRole('alert')).toContainText('Servicio de consultas no disponible')
 responderError=false
 await caja.getByRole('button',{name:'Reintentar consultas'}).click()
 await expect(caja.getByText('No se registraron consultas durante el período seleccionado')).toBeVisible()
 expect(pedidos.at(-1)).toEqual({desde:'2020-01-02',hasta:'2020-01-03'})
 expect(generales).toBe(antes)
 const cantidad=pedidos.length
 await page.getByLabel('Mes y año de ingresos mensuales').fill('2020-01')
 await expect.poll(()=>generales).toBeGreaterThan(antes)
 await expect(caja.getByText('No se registraron consultas durante el período seleccionado')).toBeVisible()
 expect(pedidos).toHaveLength(cantidad)
 await caja.getByRole('button',{name:'Limpiar filtros'}).click()
 await expect.poll(()=>pedidos.at(-1)).toEqual(predeterminado)
 await expect(desde).toHaveValue('')
 await expect(hasta).toHaveValue('')
 await expect(page.getByLabel('Mes y año de ingresos mensuales')).toHaveValue('2020-01')
 await noOverflow(page)
})

test('Evolución de ingresos filtra desde su caja sin actualizar el resumen',async({page})=>{
 await fixtures(page,'ABOGADO')
 const pedidos:{desde:string;hasta:string}[]=[]
 let resumen=0
 await page.route('**/api/abogados/me/estadisticas?*',route=>{resumen++;return route.fallback()})
 await page.route('**/api/abogados/me/estadisticas/ingresos?*',route=>{
  const params=new URL(route.request().url()).searchParams
  const desde=params.get('desde')!,hasta=params.get('hasta')!
  pedidos.push({desde,hasta})
  return route.fulfill({json:{granularidad:'diaria',ingresos:[{periodo:desde,valor:desde==='2020-01-02'?'1500.50':'50.00',cantidad:1}]}})
 })
 await page.goto('/panel/estadisticas')
 const caja=page.getByRole('region',{name:'Evolución de ingresos por período'})
 const grafico=caja.getByRole('group',{name:'Ingresos registrados en pesos argentinos por período'})
 const desde=caja.getByRole('textbox',{name:'Fecha desde',exact:true})
 const hasta=caja.getByRole('textbox',{name:'Fecha hasta',exact:true})
 await expect(grafico).toBeVisible()
 await expect(page.getByRole('heading',{name:'Ingreso mensual'})).toBeVisible()
 expect((await desde.boundingBox())!.y).toBeGreaterThan((await grafico.boundingBox())!.y)
 const inicial=pedidos.at(-1)
 const antes=resumen
 await caja.getByRole('button',{name:'Filtrar',exact:true}).click()
 await expect(caja.getByRole('alert')).toContainText('Completá Fecha desde y Fecha hasta')
 await desde.fill('02/01/2020')
 await caja.getByLabel('Calendario para fecha hasta').fill('2020-01-03')
 await caja.getByRole('button',{name:'Filtrar',exact:true}).click()
 await expect(grafico.getByText(/1\.500,50/)).toBeVisible()
 expect(pedidos.at(-1)).toEqual({desde:'2020-01-02',hasta:'2020-01-03'})
 expect(resumen).toBe(antes)
 await caja.getByRole('button',{name:'Limpiar filtros'}).click()
 await expect.poll(()=>pedidos.at(-1)).toEqual(inicial)
 await expect(desde).toHaveValue('')
 await expect(hasta).toHaveValue('')
 await noOverflow(page)
})

test('US22 consulta el promedio, filtra por un día y despliega reseñas anónimas',async({page})=>{
 await fixtures(page,'ABOGADO')
 let reportes=0
 const fechas:(string|null)[]=[]
 await page.route('**/api/abogados/me/estadisticas?*',route=>{reportes++;return route.fallback()})
 await page.route(url=>url.pathname==='/api/abogados/me/valoraciones',route=>{
  const fecha=new URL(route.request().url()).searchParams.get('fecha')
  fechas.push(fecha)
  if(fecha==='2020-01-03')return route.fulfill({json:{cantidad:0,promedio:0,valoraciones:[]}})
  const dia={puntuacion:5,comentario:'Comentario de prueba',creadoEn:'2020-01-02T18:30:00Z'}
  const anterior={puntuacion:2,comentario:'',creadoEn:'2020-01-01T18:30:00Z'}
  return route.fulfill({json:fecha?{cantidad:1,promedio:5,valoraciones:[dia]}:{cantidad:2,promedio:3.5,valoraciones:[dia,anterior]}})
 })
 await page.goto('/mis-datos')
 await expect(page.getByRole('heading',{name:'Valoraciones recibidas',exact:true})).toHaveCount(0)
 await page.goto('/panel/estadisticas')
 const caja=page.getByRole('region',{name:'Valoración promedio'})
 await expect(caja.getByRole('img',{name:'3,5 de 5 estrellas'})).toBeVisible()
 await expect(caja.getByText(/2 valoraciones/)).toBeVisible()
 await expect(caja.getByRole('textbox',{name:'Fecha',exact:true})).toHaveValue('')
 await expect(caja.getByText('Comentario de prueba')).toHaveCount(0)
 await expect.poll(()=>reportes).toBeGreaterThan(0)
 const antes=reportes
 await caja.getByRole('button',{name:'Ver más'}).click()
 await expect(caja.getByRole('button',{name:'Ver menos'})).toHaveAttribute('aria-expanded','true')
 await expect(caja.getByText('Comentario de prueba')).toBeVisible()
 await expect(caja.getByText(/Registrada:.*15:30/)).toHaveCount(2)
 await caja.getByLabel('Calendario para fecha',{exact:true}).fill('2020-01-02')
 await expect(caja.getByRole('textbox',{name:'Fecha',exact:true})).toHaveValue('02/01/2020')
 await expect(caja.getByText(/1 valoración/)).toBeVisible()
 await expect(caja.locator('.contact-card')).toHaveCount(1)
 expect(fechas.at(-1)).toBe('2020-01-02')
 await caja.getByRole('textbox',{name:'Fecha',exact:true}).fill('01/01/2099')
 await expect(caja.getByRole('alert')).toContainText('posterior a hoy')
 expect(fechas.at(-1)).toBe('2020-01-02')
 await caja.getByLabel('Calendario para fecha',{exact:true}).fill('2020-01-03')
 await expect(caja.getByText('No se registraron valoraciones en la fecha seleccionada')).toBeVisible()
 await expect(caja.getByRole('img',{name:/de 5 estrellas/})).toHaveCount(0)
 await caja.getByRole('button',{name:'Limpiar filtro'}).click()
 await expect(caja.locator('.contact-card')).toHaveCount(2)
 await caja.getByRole('button',{name:'Ver menos'}).click()
 await expect(caja.getByText('Comentario de prueba')).toHaveCount(0)
 expect(fechas.at(-1)).toBeNull()
 expect(reportes).toBe(antes)
 await noOverflow(page)
})

test('Registrar ingreso muestra un signo de pesos fijo y guarda solo el importe',async({page})=>{
 await fixtures(page,'ABOGADO')
 await page.route('**/api/abogados/me/estadisticas?*',route=>{
  const filtros=Object.fromEntries(new URL(route.request().url()).searchParams)
  return route.fulfill({json:{...filtros,indicadores:{recibidas:1,pendientes:0,en_curso:0,finalizadas:1},areas:[],
   valoraciones:{cantidad:0,promedio:null},acumulado:{cantidad:0,total:null},mensual:{cantidad:0,total:null},
   periodo:{cantidad:0,total:null},consultas:[],ingresos:[],consultadoEn:'2026-11-15T10:00:00Z',
   asesoramientos:[{id:17,ciudadano:'Ciudadano sintético',motivo:'Consulta laboral',areaJuridica:'Derecho Laboral',
    finalizadaEn:'2026-11-15T10:00:00Z',registrado:false}]}})
 })
 let enviado: {importe:string;fechaIngreso:string}|undefined
 await page.route('**/api/abogados/me/contactos/17/ingreso',route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{registrado:false}})
  enviado=route.request().postDataJSON()
  return route.fulfill({json:{registrado:true,...enviado}})
 })
 await page.goto('/panel/estadisticas')
 await page.getByRole('button',{name:'Registrar ingreso',exact:true}).click()
 const dialog=page.getByRole('dialog')
 const campo=dialog.getByLabel('Importe en pesos argentinos')
 const signo=dialog.getByText('$',{exact:true})
 await expect(signo).toBeVisible()
 await expect(campo).toHaveValue('')
 await campo.fill('15000,50')
 await expect(signo).toBeVisible()
 await expect(campo).toHaveValue('15000,50')
 await dialog.getByRole('button',{name:'Registrar ingreso',exact:true}).click()
 await expect.poll(()=>enviado?.importe).toBe('15000.50')
})

test('Administración conserva navegación, filtros y acciones',async({page},info)=>{
 const f=await fixtures(page,'ADMIN');await page.goto('/admin')
 await expect(page.getByRole('heading',{name:'Administración',exact:true})).toBeVisible()
 const nav=page.getByRole('navigation',{name:'Administración',exact:true})
 await expect(nav.getByRole('link',{name:'Panel de control'})).toHaveAttribute('aria-current','page')
 await nav.getByRole('link',{name:'Abogados registrados'}).click();await expect(page.getByRole('table')).toBeVisible()
 const query=page.getByLabel('Nombre o apellido',{exact:true})
 await query.fill('Sintética')
 if(info.project.name==='celular')await query.press('Enter')
 else await page.getByRole('button',{name:'Buscar',exact:true}).click()
 await nav.getByRole('link',{name:'Gestionar usuarios'}).click();await expect(page.getByRole('button',{name:'Suspender cuenta'})).toBeVisible()
 await page.getByRole('button',{name:'Suspender cuenta'}).click();await page.getByRole('button',{name:'Cancelar',exact:true}).click()
 await nav.getByRole('link',{name:'Actualizar padrón'}).click();await expect(page.getByRole('heading',{name:/padrón/i}).last()).toBeVisible()
 await nav.getByRole('link',{name:'Verificación de identidad'}).click();await expect(page.getByRole('button',{name:'Buscar cuentas'})).toBeVisible()
 await noOverflow(page);await page.screenshot({path:`${evidenceDir}/admin-${info.project.name}.png`})
 expect(f.writes.filter(x=>x.path.startsWith('/api/admin/'))).toHaveLength(0);expect(f.errors).toEqual([])
})

test('Administración mantiene rechazo del rol ciudadano',async({page})=>{
 const f=await fixtures(page,'CIUDADANO');await page.goto('/admin');await expect(page.getByRole('alert')).toContainText('Acceso exclusivo para administradores.');expect(f.writes).toHaveLength(0)
})

test('Estrellas: vacío, hover, elección, teclado y toque',async({page,isMobile},info)=>{
 const f=await fixtures(page);await page.goto('/mis-consultas')
 await page.getByRole('button',{name:'Ver detalle y valorar',exact:true}).click()
 const stars=page.locator('.stars-input'),labels=stars.locator('label'),radios=stars.getByRole('radio')
 await expect(labels).toHaveCount(5);await expect(stars.locator('[data-filled="true"]')).toHaveCount(0)
 if(!isMobile){await labels.nth(2).hover();await expect(stars.locator('[data-filled="true"]')).toHaveCount(3);await labels.nth(3).click()}
 else await labels.nth(3).tap()
 await expect(radios.nth(3)).toBeChecked();await expect(stars.locator('[data-filled="true"]')).toHaveCount(4)
 await radios.nth(3).focus();await page.keyboard.press('ArrowLeft');await expect(radios.nth(2)).toBeChecked();await expect(stars.locator('[data-filled="true"]')).toHaveCount(3)
 if(isMobile)await labels.nth(4).tap();else await labels.nth(4).click()
 await expect(radios.nth(4)).toBeChecked();await noOverflow(page)
 await page.screenshot({path:`${evidenceDir}/estrellas-${info.project.name}.png`})
 await page.getByRole('button',{name:'Registrar valoración',exact:true}).click()
 await expect.poll(()=>f.writes.filter(x=>x.path.endsWith('/valoracion')).length).toBe(1)
 expect(f.writes.find(x=>x.path.endsWith('/valoracion'))!.body.puntuacion).toBe(5);expect(f.errors).toEqual([])
})
