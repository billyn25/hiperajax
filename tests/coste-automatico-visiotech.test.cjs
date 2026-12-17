const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
test('un producto puntual solo usa su coste fiable o una coincidencia exacta del CSV remoto ya cargado',()=>{
 const js=fs.readFileSync(require.resolve('../app.js'),'utf8');
 const start=js.indexOf('let hxCostesVisioCoincidentes=');
 const end=js.indexOf('function render(){',start);
 const context={numero:Number,hxRefProducto:x=>String(x??'').trim().toUpperCase()};
 vm.runInNewContext(js.slice(start,end)+`
  hxCostesVisioCoincidentes=hxIndexarCostesVisioCoincidentes([
    {name:'ABC',precio_neto_compra:100},{name:'abc',precio_neto_compra:100},
    {name:'DUP',precio_neto_compra:25},{name:'dup',precio_neto_compra:35},
    {name:'MIX',precio_neto_compra:0},{name:'mix',precio_neto_compra:35}
  ]);
 `,context);
 assert.equal(context.hxCosteLineaVisio({name:'abc'}),100);
 assert.equal(context.hxCosteLineaVisio({name:'ABC(ALT)'}),0);
 assert.equal(context.hxCosteLineaVisio({name:'DUP'}),0);
 assert.equal(context.hxCosteLineaVisio({name:'MIX'}),0);
 assert.equal(context.hxCosteLineaVisio({name:'ABC',precio_neto_compra:88}),88);
});
