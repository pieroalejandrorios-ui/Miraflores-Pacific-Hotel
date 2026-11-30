const fs=require('node:fs'),path=require('node:path');
const env=path.resolve(__dirname,'../.env');
if(fs.existsSync(env))process.loadEnvFile(env);
const {openStore}=require('./database.cjs');
(async()=>{
  const {db}=openStore();
  try{
    if(!db.ping)throw new Error('DATABASE_URL no está configurada para Supabase.');
    const result=await db.ping();
    if(!result.ssl)throw new Error('La conexión no está cifrada con TLS.');
    const tables=await db.prepare("SELECT count(*)::int AS total FROM information_schema.tables WHERE table_schema='hotel_private'").get();
    console.log(JSON.stringify({connected:true,database:result.database,role:result.role,tls:result.ssl,tables:tables.total}));
  }finally{await db.close();}
})().catch(error=>{console.error('No se pudo verificar Supabase:',error.code||error.message);process.exitCode=1;});
