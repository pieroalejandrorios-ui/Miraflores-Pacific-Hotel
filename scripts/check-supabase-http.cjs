const assert=require('node:assert/strict');
(async()=>{
 const base='http://127.0.0.1:4182';
 const response=await fetch(base+'/api/session');
 assert.equal(response.status,200);
 const session=await response.json();
 const cookie=response.headers.get('set-cookie').split(';')[0];
 assert.equal(session.user,null);assert.ok(session.csrfToken);
 const headers={Cookie:cookie,Origin:base,'Content-Type':'application/json','X-CSRF-Token':session.csrfToken};
 const registration=await fetch(base+'/api/auth/register',{method:'POST',headers,body:JSON.stringify({username:'validacion.qa',dni:'123',email:'qa@example.test',password:'Solo-Prueba-Temporal!'})});
 assert.equal(registration.status,400);
 const login=await fetch(base+'/api/auth/login',{method:'POST',headers,body:JSON.stringify({identity:'no-existe@example.test',password:'Solo-Prueba-Temporal!'})});
 assert.equal(login.status,401);
 assert.equal((await fetch(base+'/api/admin/reservations',{headers:{Cookie:cookie}})).status,401);
 console.log('HTTP + Supabase: sesión persistente, validación de registro, login y bloqueo de acceso no autorizado verificados. No se creó ningún usuario.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
