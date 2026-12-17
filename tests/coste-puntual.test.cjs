const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
test('acepta un coste unitario explícito, sin interpretar el descuento como coste',()=>{
 const js=fs.readFileSync(require.resolve('../app.js'),'utf8');
 const start=js.indexOf('function hxCostePuntualValido(');
 const end=js.indexOf('function hxRevisarCostePuntual(',start);
 const f=vm.runInNewContext(js.slice(start,end)+'\nhxCostePuntualValido');
 assert.equal(f('31,90'),31.9);
 assert.equal(f('31.90'),31.9);
 for(const input of ['', '0','90%','-3','1.000,25','10e2','10.123','NaN','9999999999']){
   assert.equal(f(input),0,input);
 }
});
