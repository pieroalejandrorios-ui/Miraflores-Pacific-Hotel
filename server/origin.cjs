const {isIP}=require('node:net');

function allowedOrigins(origin,production,vercel=process.env.VERCEL==='1'){
  const values=[origin];
  if(vercel)for(const host of [process.env.VERCEL_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL])if(host)values.push('https://'+host);
  const origins=[...new Set(values.filter(Boolean))];
  for(const value of origins){
    const url=new URL(value);
    if(url.origin!==value || (production && url.protocol!=='https:'))throw new Error('Configura un origen HTTPS válido y sin ruta.');
  }
  if(production&&!origins.length)throw new Error('Configura APP_ORIGIN o las variables de dominio de Vercel.');
  return origins;
}

function requestOrigin(req,origins){
  const host=req.headers.host;
  if(origins.length)return origins.find(value=>new URL(value).host===host)||null;
  return new RegExp('^(127\\.0\\.0\\.1|localhost):'+req.socket.localPort+'$').test(host||'')?'http://'+host:null;
}

function clientAddress(req,vercel=process.env.VERCEL==='1'){
  if(vercel){
    const forwarded=req.headers['x-forwarded-for'];
    const ip=typeof forwarded==='string'?forwarded.split(',')[0].trim():'';
    if(isIP(ip))return ip;
  }
  return req.socket.remoteAddress||'unknown';
}
module.exports={allowedOrigins,requestOrigin,clientAddress};
