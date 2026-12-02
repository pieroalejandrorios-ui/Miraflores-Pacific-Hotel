const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
test('el acceso conserva la habitación elegida y rechaza destinos externos',async()=>{
  const source=fs.readFileSync(path.join(__dirname,'../assets/js/auth-destination.js'),'utf8');
  const {authDestination}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  for(const type of ['matrimonial-170','matrimonial-200','cuadruple-280']){
    const target='/pages/reservar.html?tipo='+type;
    assert.equal(authDestination(target),target);
  }
  for(const target of ['https://other.example','//other.example','/\\other.example','/pages/admin.html',null]){
    assert.equal(authDestination(target),'/pages/mi-cuenta.html');
  }
  assert.equal(authDestination('/pages/reservar.html?tipo=invalid&next=https://other.example'),'/pages/reservar.html');
});
