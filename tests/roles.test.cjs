const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createHotelServer}=require('../server/app.cjs');
const {today}=require('../server/service.cjs');

// Todas las identidades y documentos de esta prueba son fixtures sintéticos.
test('roles, sesiones, reservas, reclamos y persistencia',async t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'hotel-roles-'));
  let app=createHotelServer({dataDir:directory,production:false});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  let base='http://127.0.0.1:'+app.server.address().port;
  t.after(async()=>{await app.close();fs.rmSync(directory,{recursive:true,force:true});});
  function client(){
    let cookie='',csrf='';
    return {
      async request(route,method='GET',body,override={}){
        const response=await fetch(base+route,{method,redirect:'manual',headers:{Cookie:cookie,...(method==='GET'?{}:{Origin:base,'Content-Type':'application/json','X-CSRF-Token':csrf}),...override},...(body===undefined?{}:{body:JSON.stringify(body)})});
        const set=response.headers.get('set-cookie');if(set)cookie=set.split(';')[0];
        const data=await response.json().catch(()=>null);if(data?.csrfToken)csrf=data.csrfToken;
        return{status:response.status,data,headers:response.headers};
      },getCookie:()=>cookie
    };
  }
  const anon=client(),user=client(),other=client(),admin=client();
  const fixtures={username:'huesped.prueba',dni:'00000001',email:'huesped@example.test',password:'Solo-Pruebas-2026!'};
  let reservationId,claimId;
  const future=days=>{const date=new Date(today()+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);};
  const booking=quantity=>({checkIn:future(3),checkOut:future(5),items:[{roomType:'matrimonial-170',quantity}]});
  await t.test('anónimos no acceden a panel ni datos privados',async()=>{
    assert.equal((await anon.request('/api/admin/reservations')).status,401);
    const page=await fetch(base+'/pages/admin.html',{redirect:'manual'});assert.equal(page.status,302);
    assert.equal(page.headers.get('location'),'/index.html?acceso=login');
    for(const [route,mode] of [['/login.html','login'],['/pages/login.html','login'],['/registro.html','register'],['/pages/registro.html','register']]){
      const legacy=await fetch(base+route,{redirect:'manual'});
      assert.equal(legacy.status,302);
      assert.equal(legacy.headers.get('location'),'/index.html?acceso='+mode);
    }
    for(const route of ['/server/database.cjs','/.data/hotel.sqlite','/.git/config','/src/manifest.json','/package.json'])assert.equal((await fetch(base+route)).status,404);
    const session=await anon.request('/api/session');assert.equal(session.status,200);assert.equal(session.data.user,null);
    assert.match(session.headers.get('set-cookie'),/HttpOnly/);assert.match(session.headers.get('set-cookie'),/SameSite=Strict/);
    const bookingPage=await fetch(base+'/pages/reservar.html?tipo=matrimonial-200',{redirect:'manual'});
    assert.equal(bookingPage.status,200);
    assert.match(bookingPage.headers.get('content-type'),/text\/html/);
    const html=await bookingPage.text();
    assert.doesNotMatch(html,/data-booking-access/);
    assert.match(html,/<dialog[^>]+id="auth-modal"/);
    assert.match(html,/Iniciar sesión/);
    assert.match(html,/data-booking-form/);
    assert.equal((await anon.request('/api/reservations')).status,401);
    assert.equal((await anon.request('/api/reservations','POST',booking(1))).status,401);
    const photo=await fetch(base+'/img/habitacion-cuadruple-nueva-1.png');
    assert.equal(photo.status,200);assert.equal(photo.headers.get('content-type'),'image/png');
  });
  await t.test('registro validado y rol público fijo',async()=>{
    await user.request('/api/session');
    const invalid=await user.request('/api/auth/register','POST',{...fixtures,dni:'123',role:'admin'});assert.equal(invalid.status,400);
    const result=await user.request('/api/auth/register','POST',{...fixtures,role:'admin'});
    assert.equal(result.status,201);assert.equal(result.data.user.role,'usuario');assert.equal(result.data.user.dniMasked,'****0001');
    assert.ok(!JSON.stringify(result.data).includes('password_hash'));
    const row=app.db.prepare('SELECT * FROM users WHERE username=?').get(fixtures.username);
    assert.notEqual(row.password_hash,fixtures.password);assert.notEqual(row.dni_digest,fixtures.dni);
    assert.equal((await user.request('/api/admin/reservations')).status,403);
    assert.equal((await fetch(base+'/pages/admin.html',{headers:{Cookie:user.getCookie()}})).status,403);
    await other.request('/api/session');
    assert.equal((await other.request('/api/auth/register','POST',fixtures)).status,409);
    assert.equal((await other.request('/api/auth/register','POST',{...fixtures,username:'otro.huesped',dni:'00000002',email:'otro@example.test'})).status,201);
  });
  await t.test('CSRF y acceso exclusivo de administrador',async()=>{
    assert.equal((await user.request('/api/reservations','POST',booking(1),{'X-CSRF-Token':'incorrecto'})).status,403);
    assert.equal((await user.request('/api/reservations','POST',booking(1),{Origin:'https://externo.example'})).status,403);
    await app.service.createUser({username:'admin.prueba',dni:'00000003',email:'admin@example.test',password:'Admin-Solo-Pruebas!'},'admin');
    await admin.request('/api/session');
    assert.equal((await admin.request('/api/auth/login','POST',{identity:'admin.prueba',password:'incorrecta'})).status,401);
    const result=await admin.request('/api/auth/login','POST',{identity:'admin.prueba',password:'Admin-Solo-Pruebas!'});
    assert.equal(result.status,200);assert.equal(result.data.user.role,'admin');
    assert.equal((await admin.request('/api/admin/reservations')).status,200);
    assert.equal((await admin.request('/api/reservations','POST',booking(1))).status,403);
  });
  await t.test('máximo global de dos habitaciones y validación de solicitudes',async()=>{
    for(const invalid of [booking(3),booking(0),booking(1.5),booking('1'),{...booking(1),checkIn:'2026-02-30'},{...booking(1),checkOut:future(1)},{...booking(1),items:[{roomType:'no-existe',quantity:1}]}])assert.equal((await user.request('/api/reservations','POST',invalid)).status,400);
    const first=await user.request('/api/reservations','POST',{...booking(1),userId:9999});assert.equal(first.status,201);reservationId=first.data.reservation.id;
    assert.equal(first.data.reservation.status,'pendiente');
    const second=await user.request('/api/reservations','POST',booking(1));assert.equal(second.status,201);
    assert.equal((await user.request('/api/reservations','POST',booking(1))).status,409);
    assert.equal((await user.request('/api/reservations')).data.activeQuantity,2);
    assert.equal((await other.request('/api/reservations')).data.reservations.length,0);
    assert.equal((await other.request('/api/reservations/'+reservationId+'/cancel','POST')).status,404);
    assert.equal((await user.request('/api/admin/reservations/'+reservationId,'PATCH',{status:'confirmada'})).status,403);
    assert.equal((await admin.request('/api/admin/reservations/'+reservationId,'PATCH',{status:'confirmada'})).status,200);
    assert.equal((await user.request('/api/reservations/'+second.data.reservation.id+'/cancel','POST')).status,200);
    assert.equal((await user.request('/api/reservations','POST',booking(1))).status,201);
  });
  await t.test('solicitudes simultáneas no superan el máximo',async()=>{
    const results=await Promise.all([1,2,3].map(()=>other.request('/api/reservations','POST',booking(1))));
    assert.equal(results.filter(r=>r.status===201).length,2);assert.equal(results.filter(r=>r.status===409).length,1);
    assert.equal((await other.request('/api/reservations')).data.activeQuantity,2);
  });
  await t.test('reclamos cifrados, privados y con seguimiento',async()=>{
    const input={fecha:today(),nombres:'Persona de Prueba',tipoDocumento:'DNI',numeroDocumento:'00000001',domicilio:'Dirección ficticia de pruebas',email:fixtures.email,servicioContratado:'Reserva de prueba',tipoReclamo:'Reclamo',detalle:'Descripción sintética para pruebas de almacenamiento.',pedido:'Solicito una revisión de prueba.',declaracion:true};
    assert.equal((await user.request('/api/complaints','POST',{...input,declaracion:false})).status,400);
    const result=await user.request('/api/complaints','POST',input);assert.equal(result.status,201);claimId=result.data.complaint.id;
    const stored=app.db.prepare('SELECT payload FROM complaints WHERE id=?').get(claimId).payload;
    assert.ok(!stored.includes(input.detalle));assert.ok(!stored.includes(input.numeroDocumento));
    assert.equal((await other.request('/api/complaints')).data.complaints.length,0);
    assert.equal((await user.request('/api/admin/complaints')).status,403);
    const received=(await admin.request('/api/admin/complaints')).data.complaints[0];assert.equal(received.payload.numeroDocumento,'****0001');
    assert.equal((await admin.request('/api/admin/complaints/'+claimId,'PATCH',{status:'atendido',response:''})).status,400);
    assert.equal((await admin.request('/api/admin/complaints/'+claimId,'PATCH',{status:'atendido',response:'Respuesta sintética del hotel.'})).status,200);
    assert.equal((await user.request('/api/complaints')).data.complaints[0].response,'Respuesta sintética del hotel.');
  });
  await t.test('datos y sesiones sobreviven al reinicio; logout invalida la sesión',async()=>{
    await app.close();
    app=createHotelServer({dataDir:directory,production:false});
    await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+app.server.address().port;
    assert.equal((await user.request('/api/reservations')).data.activeQuantity,2);
    assert.equal((await user.request('/api/complaints')).data.complaints[0].id,claimId);
    const oldCookie=user.getCookie();assert.equal((await user.request('/api/auth/logout','POST')).status,200);
    assert.equal((await user.request('/api/reservations')).status,401);
    const old=await fetch(base+'/api/session',{headers:{Cookie:oldCookie}});assert.equal((await old.json()).user,null);
    assert.equal((await app.service.login({identity:fixtures.email,password:fixtures.password})).username,fixtures.username);
  });
});
