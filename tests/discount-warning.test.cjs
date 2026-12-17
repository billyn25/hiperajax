const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const s=fs.readFileSync(require.resolve('../app.js'),'utf8');
const ctx={normaliza:s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')};
vm.runInNewContext(s.slice(s.indexOf('function hxFamiliaAjax('),s.indexOf('function addProductoObj(')),ctx);

test('solo avisa en productos identificados fuera de la familia Ajax',()=>{
 const f=ctx.hxPuedeAvisarDescuento;
 for(const product of [{brand:'Ajax'},{brand:'Ajax Systems'},{category:'Ajax / Domótica'},{name:'AJ-HUB'}]){
   assert.equal(f({name:'Producto'},product),false);
 }
 assert.equal(f({name:'POEXT',brand:'Safire'}),true);
 assert.equal(f({name:'Producto',es_familia_ajax:false}),true);
 assert.equal(f({name:'Producto',es_familia_ajax:true}),false);
 assert.equal(f({manual:true,brand:'Safire'}),false);
 assert.equal(f({separador:true,brand:'Safire'}),false);
 assert.equal(f({name:'No identificado'}),false);
});
test('el color responde al superar estrictamente el 50 % sin cambiar el valor',()=>{
 const c={classList:{toggle:(name,on)=>{assert.equal(name,'hx-descuento-alto');c.marked=on}},setAttribute:(name,value)=>{c.label=value}};
 for(const [text,other,mark] of [['49.99',true,false],['50',true,false],['50.01',true,true],['90',false,false],['',true,false]]){
   c.value=text;ctx.hxPintarAvisoDescuento(c,other);
   assert.equal(c.marked,mark);assert.equal(c.value,text);
   assert.equal(c.label.includes('superior'),mark);
 }
});
