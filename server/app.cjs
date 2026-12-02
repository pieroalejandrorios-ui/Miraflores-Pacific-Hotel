const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { openStore } = require('./database.cjs');
const { createService, HttpError, fail, ROOMS, today } = require('./service.cjs');
const { token, digest, safeEqual } = require('./security.cjs');
const {allowedOrigins,requestOrigin,clientAddress}=require('./origin.cjs');

function createHotelServer(options = {}) {
  const root = path.resolve(__dirname,'..');
  const production = options.production ?? process.env.NODE_ENV === 'production';
  const appOrigin = options.origin || process.env.APP_ORIGIN;
  const origins=allowedOrigins(appOrigin,production);
  const {db,key} = openStore({...options,production});
  const service = createService(db,key);
  const cookieName = production ? '__Host-hotel_sid' : 'hotel_sid';
  const pages = new Set(JSON.parse(fs.readFileSync(path.join(root,'src/manifest.json'),'utf8')).pages.map(p=>'/'+p.output));
  const redirects = { '/login.html':'/index.html?acceso=login', '/pages/login.html':'/index.html?acceso=login', '/registro.html':'/index.html?acceso=register', '/pages/registro.html':'/index.html?acceso=register', '/contacto.html':'/pages/contacto.html', '/libro-reclamaciones.html':'/pages/libro-reclamaciones.html', '/intranet.html':'/pages/admin.html', '/recuperar-contrasena.html':'/pages/contacto.html' };
  const json = (res,status,value) => { res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(value)); };
  async function session(req) {
    const raw = req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    if (!raw || !/^[a-f0-9]{64}$/.test(raw)) return null;
    return (await db.prepare('SELECT * FROM sessions WHERE id=? AND expires_at>?').get(digest(raw),Date.now())) || null;
  }
  async function issueSession(res,userId = null,old = null) {
    const raw=token(), csrf=token();
    if(old)await db.prepare('DELETE FROM sessions WHERE id=?').run(old.id);
    const expires = Date.now()+(userId ? 8*3600e3 : 1800e3);
    await db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(Date.now());
    await db.prepare('INSERT INTO sessions(id,user_id,csrf,expires_at) VALUES(?,?,?,?)').run(digest(raw),userId,csrf,expires);
    res.setHeader('Set-Cookie',`${cookieName}=${raw}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${userId?28800:1800}${production?'; Secure':''}`);
    return {id:digest(raw),user_id:userId,csrf,expires_at:expires};
  }
  async function rateLimit(req,category,limit=20) {
    const bucket=digest(category+':'+clientAddress(req));
    const time=Date.now();
    await db.prepare('DELETE FROM rate_limits WHERE expires_at<=?').run(time);
    const row=await db.prepare('SELECT * FROM rate_limits WHERE bucket=?').get(bucket);
    if(row && row.attempts>=limit)fail('Demasiados intentos. Vuelve a intentarlo en 15 minutos.',429);
    await db.prepare('INSERT INTO rate_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=rate_limits.attempts+1').run(bucket,time+15*60e3);
  }
  async function body(req) {
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail('Envía los datos en formato JSON.',415);
    let chunks=[],length=0;
    for await(const chunk of req){length+=chunk.length;if(length>32000)fail('La solicitud es demasiado grande.',413);chunks.push(chunk);}
    try {const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw new Error();return value;}
    catch { fail('Datos de solicitud inválidos.'); }
  }
  const handler=async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-src https://www.google.com; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
    try {
      const origin=requestOrigin(req,origins);
      if(!origin)fail('Host no permitido.',403);
      const url=new URL(req.url,origin), route=decodeURIComponent(url.pathname);
      // La página de reserva solo contiene el formulario público. Sus datos y
      // solicitudes siguen protegidos por requireRole en /api/reservations.
      const protectedPages=['/pages/admin.html','/pages/mi-cuenta.html'];
      let current=route.startsWith('/api/')||protectedPages.includes(route)?await session(req):null;
      const user=current?.user_id ? service.publicUser(await db.prepare('SELECT * FROM users WHERE id=?').get(current.user_id)) : null;
      function requireRole(role) {
        if(!user)fail('Inicia sesión para continuar.',401);
        if(role && user.role!==role)fail('No tienes acceso a esta sección.',403);
      }
      if(route.startsWith('/api/')){
        res.setHeader('Cache-Control','no-store');
        if(req.method!=='GET'){
          if(req.headers.origin!==origin || !current || !safeEqual(current.csrf,req.headers['x-csrf-token']))fail('La sesión de seguridad venció. Recarga la página.',403);
        }
        if(req.method==='GET' && route==='/api/session'){
          await rateLimit(req,'session',300);
          if(!current)current=await issueSession(res);
          return json(res,200,{user,csrfToken:current.csrf,today:today()});
        }
        if(req.method==='POST' && route==='/api/auth/register'){
          await rateLimit(req,'register',10);
          const input=await body(req);
          // Cualquier role recibido se ignora: el registro público siempre crea usuario.
          const created=await service.createUser(input,'usuario');
          current=await issueSession(res,created.id,current);
          return json(res,201,{user:created,csrfToken:current.csrf});
        }
        if(req.method==='POST' && route==='/api/auth/login'){
          await rateLimit(req,'login');
          const logged=await service.login(await body(req));
          current=await issueSession(res,logged.id,current);
          return json(res,200,{user:logged,csrfToken:current.csrf});
        }
        if(req.method==='POST' && route==='/api/auth/logout'){
          requireRole();
          current=await issueSession(res,null,current);
          return json(res,200,{user:null,csrfToken:current.csrf});
        }
        if(req.method==='GET' && route==='/api/rooms') return json(res,200,{rooms:ROOMS});
        if(route==='/api/reservations'){
          requireRole('usuario');
          if(req.method==='GET')return json(res,200,{reservations:await service.reservations(user),activeQuantity:await service.activeQuantity(user.id)});
          if(req.method==='POST'){await rateLimit(req,'reservations',40);return json(res,201,{reservation:await service.createReservation(user,await body(req))});}
        }
        const reservationId=route.match(/^\/api\/reservations\/([^/]+)\/cancel$/);
        if(req.method==='POST' && reservationId){requireRole('usuario');return json(res,200,{reservation:await service.updateReservation(user,reservationId[1],'cancelada')});}
        if(route==='/api/complaints'){
          requireRole('usuario');
          if(req.method==='GET')return json(res,200,{complaints:await service.complaints(user)});
          if(req.method==='POST'){await rateLimit(req,'complaints',30);return json(res,201,{complaint:await service.createComplaint(user,await body(req))});}
        }
        if(route.startsWith('/api/admin/')){
          requireRole('admin');
          if(req.method==='GET' && route==='/api/admin/reservations')return json(res,200,{reservations:await service.reservations(user,{status:url.searchParams.get('status')||'',q:(url.searchParams.get('q')||'').slice(0,150)})});
          if(req.method==='GET' && route==='/api/admin/complaints')return json(res,200,{complaints:await service.complaints(user)});
          const r=route.match(/^\/api\/admin\/reservations\/([^/]+)$/);
          if(req.method==='PATCH' && r)return json(res,200,{reservation:await service.updateReservation(user,r[1],(await body(req)).status)});
          const c=route.match(/^\/api\/admin\/complaints\/([^/]+)$/);
          if(req.method==='PATCH' && c)return json(res,200,{complaint:await service.updateComplaint(user,c[1],await body(req))});
        }
        fail('Recurso no encontrado.',404);
      }
      if(!['GET','HEAD'].includes(req.method))fail('Método no permitido.',405);
      if(redirects[route]){res.writeHead(302,{Location:redirects[route]});return res.end();}
      if(protectedPages.includes(route)){
        if(!user){res.writeHead(302,{Location:'/index.html?acceso=login','Cache-Control':'no-store'});return res.end();}
        if(user.role!==(route==='/pages/admin.html'?'admin':'usuario'))fail('No tienes acceso a esta sección.',403);
      }
      const name=route==='/'?'/index.html':route;
      const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
      const extension=path.extname(name);
      const file=path.resolve(root,'.'+name);
      if(!mime[extension] || (!pages.has(name) && !/^\/(assets|css|js|img)\//.test(name)) || !file.startsWith(root+path.sep))fail('Recurso no encontrado.',404);
      const data=await fs.promises.readFile(file);
      res.writeHead(200,{'Content-Type':mime[extension],'Cache-Control':extension==='.html'?'no-store':'public, max-age=300'});
      res.end(req.method==='HEAD'?undefined:data);
    } catch(error) {
      if(res.headersSent){res.destroy();return;}
      const status=error instanceof HttpError?error.status:error.code==='ENOENT'?404:500;
      if(status===500)console.error('Error del servidor:',error.code || error.name);
      json(res,status,{error:status===500?'No se pudo completar la operación. Inténtalo de nuevo.':status===404?'Recurso no encontrado.':error.message});
    }
  };
  const server=http.createServer(handler);
  server.requestTimeout=15000;
  server.headersTimeout=10000;
  return {server,handler,db,service,close:()=>!server.listening?Promise.resolve(db.close()):new Promise((resolve,reject)=>server.close(async error=>{try{await db.close();error?reject(error):resolve();}catch(closeError){reject(closeError);}}))};
}
module.exports={createHotelServer};
