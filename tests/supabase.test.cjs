const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
test('Supabase real: TLS, privilegios, registro, reservas, límite SQL y reclamos', {skip:process.env.HOTEL_TEST_SUPABASE!=='1'}, async()=>{
  const env=path.resolve(__dirname,'../.env');if(fs.existsSync(env))process.loadEnvFile(env);
  const {openStore}=require('../server/database.cjs');
  const {createService,today}=require('../server/service.cjs');
  const {db,key}=openStore();
  const service=createService(db,key);
  const suffix=crypto.randomBytes(5).toString('hex');
  const rollback=new Error('QA_ROLLBACK');
  try{
    const connection=await db.ping();assert.equal(connection.ssl,true);assert.equal(connection.role,'miraflores_app');
    const privileges=await db.prepare("SELECT has_schema_privilege(current_user,'auth','USAGE') AS auth_access, has_schema_privilege('anon','hotel_private','USAGE') AS anon_access").get();
    assert.equal(privileges.auth_access,false);assert.equal(privileges.anon_access,false);
    try{
      await db.transaction(async()=>{
        const user=await service.createUser({username:'qa_'+suffix,dni:'00000021',email:'qa_'+suffix+'@example.test',password:'Solo-Prueba-Supabase-2026!'});
        assert.equal(user.role,'usuario');
        assert.equal((await service.login({identity:user.email,password:'Solo-Prueba-Supabase-2026!'})).id,user.id);
        const future=n=>{const d=new Date(today()+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
        const input={checkIn:future(2),checkOut:future(4),items:[{roomType:'matrimonial-200',quantity:2}]};
        const reservation=await service.createReservation(user,input);
        assert.equal(reservation.quantity,2);assert.equal(await service.activeQuantity(user.id),2);
        await assert.rejects(service.createReservation(user,{...input,items:[{roomType:'matrimonial-170',quantity:1}]}),error=>error.status===409);
        await db.prepare('SAVEPOINT qa_limit').run();
        await assert.rejects(db.prepare('INSERT INTO reservations(id,user_id,check_in,check_out,items,quantity,status,created_at) VALUES(?,?,?,?,?,?,?,?)').run('QA-'+suffix,user.id,future(2),future(4),'[]',1,'pendiente',new Date().toISOString()),error=>error.code==='23514');
        await db.prepare('ROLLBACK TO SAVEPOINT qa_limit').run();
        await db.prepare('RELEASE SAVEPOINT qa_limit').run();
        const claim=await service.createComplaint(user,{fecha:today(),nombres:'Persona ficticia de QA',tipoDocumento:'DNI',numeroDocumento:'00000021',domicilio:'Dirección sintética',email:user.email,servicioContratado:'Prueba de Supabase',tipoReclamo:'Reclamo',detalle:'Prueba técnica sintética, no es una reclamación real.',pedido:'Comprobar persistencia dentro de una transacción revertida.',declaracion:true});
        assert.equal((await service.complaints(user))[0].id,claim.id);
        assert.equal((await service.complaints(user))[0].payload.numeroDocumento,'****0021');
        assert.equal((await service.reservations(user)).length,1);
        throw rollback;
      },2147483000);
    }catch(error){if(error!==rollback)throw error;}
    const leftovers=await db.prepare('SELECT count(*)::int AS total FROM users WHERE username=?').get('qa_'+suffix);assert.equal(leftovers.total,0);
  }finally{await db.close();}
});
