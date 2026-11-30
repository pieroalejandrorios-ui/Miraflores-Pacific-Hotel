const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=fs.realpathSync(path.resolve(__dirname,'..'));
execFileSync(process.execPath,[path.join(__dirname,'build.cjs')],{stdio:'inherit'});
const parent=path.join(root,'.vercel'),output=path.join(parent,'output');
if(fs.existsSync(parent)&&!fs.realpathSync(parent).startsWith(root+path.sep))throw new Error('El directorio .vercel debe estar dentro del proyecto.');
if(path.resolve(output)!==path.join(root,'.vercel','output'))throw new Error('Ruta de salida inválida.');
if(fs.existsSync(output)&&!fs.realpathSync(output).startsWith(root+path.sep))throw new Error('La salida debe estar dentro del proyecto.');
fs.rmSync(output,{recursive:true,force:true});
const bundle=path.join(output,'functions','hotel.func');
fs.mkdirSync(bundle,{recursive:true});
const copy=name=>fs.cpSync(path.join(root,name),path.join(bundle,name),{recursive:true});
for(const name of ['server','assets','css','js','img','node_modules'])copy(name);
fs.mkdirSync(path.join(bundle,'src'),{recursive:true});
fs.copyFileSync(path.join(root,'src/manifest.json'),path.join(bundle,'src/manifest.json'));
const manifest=JSON.parse(fs.readFileSync(path.join(root,'src/manifest.json'),'utf8'));
for(const page of manifest.pages){
  const target=path.join(bundle,page.output);fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.copyFileSync(path.join(root,page.output),target);
}
fs.copyFileSync(path.join(root,'package.json'),path.join(bundle,'package.json'));
fs.writeFileSync(path.join(bundle,'entry.js'),"module.exports = require('./server/vercel.cjs');\n");
fs.writeFileSync(path.join(bundle,'.vc-config.json'),JSON.stringify({runtime:'nodejs24.x',handler:'entry.js',launcherType:'Nodejs',maxDuration:30,shouldAddHelpers:false},null,2));
fs.writeFileSync(path.join(output,'config.json'),JSON.stringify({version:3,routes:[{src:'/(.*)',dest:'/hotel'}]},null,2));
console.log('Vercel: aplicación empaquetada; todas las rutas pasan por el servidor. No se publican archivos privados como contenido estático.');
