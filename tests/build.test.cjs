const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
test('el armado está sincronizado y los formularios no usan estilos ni scripts en línea',()=>{
  const root=path.resolve(__dirname,'..');
  execFileSync(process.execPath,['scripts/build.cjs','--check'],{cwd:root});
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'src/manifest.json'),'utf8'));
  for(const page of manifest.pages){
    const html=fs.readFileSync(path.join(root,page.output),'utf8');
    assert.ok(!/\sstyle\s*=|<style\b|<script\s*>|\son(?:click|submit|input|invalid)\s*=/i.test(html),page.output);
    const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
    assert.equal(new Set(ids).size,ids.length,`${page.output}: identificadores duplicados`);
    assert.equal(ids.filter(id=>id==='auth-modal').length,1,`${page.output}: acceso flotante compartido`);
    for(const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)){
      const href=match[1];if(/^[a-z]+:/i.test(href))continue;
      const file=href.split(/[?#]/)[0];if(!file)continue;
      const target=file.startsWith('/')?path.join(root,file.slice(1)):path.resolve(root,path.dirname(page.output),decodeURIComponent(file));
      assert.ok(fs.existsSync(target),`${page.output}: ${href}`);
    }
  }
});
