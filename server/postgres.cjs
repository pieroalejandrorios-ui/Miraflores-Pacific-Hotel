const fs=require('node:fs');
const path=require('node:path');
const {AsyncLocalStorage}=require('node:async_hooks');
const {Pool}=require('pg');

function openPostgresDatabase(connectionString){
  const url=new URL(connectionString);
  for(const key of ['sslmode','sslcert','sslkey','sslrootcert'])if(url.searchParams.has(key))throw new Error('Configura TLS con HOTEL_DB_CA; no incluyas opciones SSL en DATABASE_URL.');
  const ca=fs.readFileSync(process.env.HOTEL_DB_CA || path.join(__dirname,'certs/supabase-ca.crt'),'utf8');
  const pool=new Pool({connectionString,ssl:{ca,rejectUnauthorized:true,minVersion:'TLSv1.2'},max:process.env.VERCEL==='1'?1:5,idleTimeoutMillis:10000,connectionTimeoutMillis:10000,options:'-c search_path=hotel_private,pg_catalog -c statement_timeout=15000',application_name:'miraflores_hotel'});
  const transaction=new AsyncLocalStorage();
  const query=(sql,args=[])=>{
    let index=0;
    const statement=sql.replace(/\?/g,()=>'$'+(++index));
    return (transaction.getStore() || pool).query(statement,args);
  };
  const db={
    dialect:'postgres',
    prepare(sql){return{
      async get(...args){return (await query(sql,args)).rows[0];},
      async all(...args){return (await query(sql,args)).rows;},
      async run(...args){return {changes:(await query(sql,args)).rowCount};}
    };},
    async transaction(callback,userId){
      if(transaction.getStore()){
        await query('SELECT pg_advisory_xact_lock(63117,?::integer)',[userId]);
        return callback();
      }
      const client=await pool.connect();
      try{
        await client.query('BEGIN');
        return await transaction.run(client,async()=>{
          await client.query('SELECT pg_advisory_xact_lock(63117,$1::integer)',[userId]);
          const value=await callback();await client.query('COMMIT');return value;
        });
      }catch(error){await client.query('ROLLBACK');throw error;}
      finally{client.release();}
    },
    async ping(){return (await query('SELECT current_database() AS database, current_user AS role, (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS ssl')).rows[0];},
    async close(){await pool.end();}
  };
  pool.on('error',error=>console.error('Conexión PostgreSQL:',error.code || error.name));
  return db;
}
module.exports={openPostgresDatabase};
