const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {allowedOrigins,requestOrigin,clientAddress}=require('../server/origin.cjs');
test('solo acepta los dominios exactos configurados para Vercel',()=>{
  const original=process.env.VERCEL_URL;
  try{
    process.env.VERCEL_URL='miraflores-preview.vercel.app';
    const origins=allowedOrigins('https://hotel.example.test',true,true);
    const req=host=>({headers:{host},socket:{localPort:4180}});
    assert.equal(requestOrigin(req('miraflores-preview.vercel.app'),origins),'https://miraflores-preview.vercel.app');
    assert.equal(requestOrigin(req('hotel.example.test'),origins),'https://hotel.example.test');
    assert.equal(requestOrigin(req('otro.vercel.app'),origins),null);
    assert.equal(requestOrigin(req('hotel.example.test.attacker.test'),origins),null);
  }finally{if(original===undefined)delete process.env.VERCEL_URL;else process.env.VERCEL_URL=original;}
});
test('solo utiliza la IP de proxy cuando se ejecuta en Vercel',()=>{
  const request={headers:{'x-forwarded-for':'198.51.100.24'},socket:{remoteAddress:'127.0.0.1'}};
  assert.equal(clientAddress(request,false),'127.0.0.1');
  assert.equal(clientAddress(request,true),'198.51.100.24');
});
test('la configuración de producción no intenta escribir en el disco de la función',async()=>{
  const {openStore}=require('../server/database.cjs');
  const directory=path.join(os.tmpdir(),'hotel-no-files-'+require('node:crypto').randomUUID());
  const store=openStore({production:true,dataDir:directory,key:'11'.repeat(32),databaseUrl:'postgresql://unused:unused@localhost:5432/unused'});
  assert.equal(fs.existsSync(directory),false);
  await store.db.close();
});
test('el paquete de Vercel no publica páginas privadas ni secretos como archivos estáticos',()=>{
  const root=path.resolve(__dirname,'..');
  execFileSync(process.execPath,['scripts/build-vercel.cjs'],{cwd:root});
  const output=path.join(root,'.vercel/output'),bundle=path.join(output,'functions/hotel.func');
  const config=JSON.parse(fs.readFileSync(path.join(output,'config.json'),'utf8'));
  assert.deepEqual(config.routes,[{src:'/(.*)',dest:'/hotel'}]);
  assert.equal(fs.existsSync(path.join(output,'static/pages/admin.html')),false);
  for(const name of ['.env','.env.vercel','.data','.git'])assert.equal(fs.existsSync(path.join(bundle,name)),false,name);
  for(const name of ['pages/admin.html','assets/js/auth.js','assets/css/auth-modal.css','src/manifest.json','server/certs/supabase-ca.crt','server/vercel.cjs','node_modules/pg/package.json'])assert.equal(fs.existsSync(path.join(bundle,name)),true,name);
  for(const name of ['pages/login.html','pages/registro.html'])assert.equal(fs.existsSync(path.join(bundle,name)),false,name);
  assert.equal(JSON.parse(fs.readFileSync(path.join(bundle,'.vc-config.json'),'utf8')).runtime,'nodejs24.x');
});
