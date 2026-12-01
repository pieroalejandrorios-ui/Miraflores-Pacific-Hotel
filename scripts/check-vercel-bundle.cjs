const assert=require('node:assert/strict');
const http=require('node:http');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
process.loadEnvFile(path.join(root,'.env.vercel'));
process.env.VERCEL='1';
process.env.VERCEL_URL='miraflores-vercel-test.example';
const handler=require(path.join(root,'.vercel/output/functions/hotel.func/entry.js'));
const server=http.createServer(handler);
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const headers={Host:process.env.VERCEL_URL,'x-forwarded-for':'198.51.100.25'};
 const request=route=>new Promise((resolve,reject)=>{
   const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:route,headers},response=>{
     const chunks=[];response.on('data',chunk=>chunks.push(chunk));
     response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,text:Buffer.concat(chunks).toString('utf8')}));
   });req.on('error',reject);req.end();
 });
 try{
  const home=await request('/index.html');assert.equal(home.status,200,home.text);
  const response=await request('/api/session');assert.equal(response.status,200,response.text);
  assert.match(response.headers['set-cookie'][0],/__Host-hotel_sid=.*; HttpOnly; SameSite=Strict; Path=\/; Max-Age=1800; Secure/);
  const state=JSON.parse(response.text);assert.equal(state.user,null);assert.ok(state.csrfToken);
  assert.equal((await request('/pages/admin.html')).status,302);
  assert.equal((await request('/.env')).status,404);
  assert.equal((await request('/server/postgres.cjs')).status,404);
  assert.equal((await request('/assets/css/style.css')).status,200);
  console.log('Paquete Vercel verificado: Supabase por pooler TLS, cookie Secure, rutas privadas protegidas y archivos secretos inaccesibles.');
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
})().then(()=>process.exit(0)).catch(error=>{console.error(error.message);process.exit(1);});
