const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
function loadKey(directory, secret, production = false) {
  if (secret && !/^[a-f0-9]{64}$/i.test(secret)) throw new Error('HOTEL_DATA_KEY debe contener 64 caracteres hexadecimales.');
  if(secret)return Buffer.from(secret,'hex');
  if (production && !secret) throw new Error('Configura HOTEL_DATA_KEY antes de iniciar en producción.');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const keyFile = path.join(directory, 'private.key');
  if (!secret && !fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32), { mode: 0o600, flag: 'wx' });
  const key = secret ? Buffer.from(secret, 'hex') : fs.readFileSync(keyFile);
  if (key.length !== 32) throw new Error('Clave de datos inválida.');
  return key;
}
function openDatabase(directory, secret, production = false) {
  const key=loadKey(directory,secret,production);
  const db = new DatabaseSync(path.join(directory, 'hotel.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE, dni_digest TEXT NOT NULL UNIQUE,
      dni_last4 TEXT NOT NULL, password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','usuario')), created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      csrf TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reservations (
      id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      check_in TEXT NOT NULL, check_out TEXT NOT NULL, items TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 2),
      status TEXT NOT NULL CHECK(status IN ('pendiente','confirmada','cancelada','finalizada')),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS reservations_user ON reservations(user_id,status,check_out);
    CREATE TABLE IF NOT EXISTS complaints (
      id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      type TEXT NOT NULL CHECK(type IN ('Reclamo','Queja')), payload TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('recibido','en_revision','atendido')),
      response TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY, actor_id INTEGER NOT NULL REFERENCES users(id),
      action TEXT NOT NULL, resource_id TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rate_limits (
      bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );`);
  let pending=Promise.resolve();
  db.transaction=callback=>{
    const operation=pending.then(async()=>{
      db.exec('BEGIN IMMEDIATE');
      try{const value=await callback();db.exec('COMMIT');return value;}
      catch(error){db.exec('ROLLBACK');throw error;}
    });
    pending=operation.catch(()=>{});return operation;
  };
  return { db, key };
}
function openStore(options={}){
  const production=options.production ?? process.env.NODE_ENV==='production';
  const directory=options.dataDir || path.resolve(__dirname,'..',process.env.HOTEL_DATA_DIR||'.data');
  const secret=options.key || process.env.HOTEL_DATA_KEY;
  const url=options.databaseUrl ?? (options.dataDir ? '' : process.env.DATABASE_URL);
  if(url)return{db:require('./postgres.cjs').openPostgresDatabase(url),key:loadKey(directory,secret,production)};
  if(production)throw new Error('Configura DATABASE_URL de Supabase para iniciar en producción.');
  return openDatabase(directory,secret,production);
}
module.exports = { openDatabase,openStore };
