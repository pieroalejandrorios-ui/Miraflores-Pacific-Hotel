const path=require('node:path');
const readline=require('node:readline/promises');
const {Writable}=require('node:stream');
const fs=require('node:fs');
const envFile=path.resolve(__dirname,'../.env');
if(fs.existsSync(envFile))process.loadEnvFile(envFile);
const {openStore}=require('./database.cjs');
const {createService}=require('./service.cjs');
(async()=>{
  if(!process.stdin.isTTY)throw new Error('Ejecuta este comando en una terminal interactiva.');
  let hidden=false;
  const output=new Writable({write(chunk,encoding,callback){if(!hidden)process.stdout.write(chunk);callback();}});
  const rl=readline.createInterface({input:process.stdin,output,terminal:true});
  let database;
  try {
    console.log('Crear administrador del hotel (no se publican estos datos).');
    const username=await rl.question('Nombre de usuario: ');
    const dni=await rl.question('DNI: ');
    const email=await rl.question('Correo: ');
    process.stdout.write('Contraseña (mínimo 10 caracteres, entrada oculta): ');
    hidden=true;const password=await rl.question('');hidden=false;process.stdout.write('\n');
    process.stdout.write('Repite la contraseña (entrada oculta): ');
    hidden=true;const repeated=await rl.question('');hidden=false;process.stdout.write('\n');
    if(password!==repeated)throw new Error('Las contraseñas no coinciden.');
    database=openStore();
    await createService(database.db,database.key).createUser({username,dni,email,password},'admin');
    console.log('Administrador creado. Ya puedes iniciar sesión en la web.');
  } finally {rl.close();if(database)await database.db.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
