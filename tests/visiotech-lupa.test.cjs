const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const {parse,find}=require('../visiotech_lupa.js');
const sample='\uFEFFname;brand;pvp;description;category_path;precio_neto_compra;stock\r\nPOEXT-4GE-DIN;Safire;"1.234,56";"Extensor PoE; montaje\r\nen ""carril"" DIN";Networking > Switches > PoE;935,12;7\r\nPOEXT-8GE;Safire;69,20;Extensor red;;58,20;0';
test('referencia parcial, términos, comillas y salto de línea del CSV original',()=>{
  const results=parse(sample);
  assert.equal(find(results,'4ge din')[0].name,'POEXT-4GE-DIN');
  assert.equal(find(results,'extensor poe')[0].name,'POEXT-4GE-DIN');
  assert.deepEqual(find(results,'no existe'),[]);
  const p=results[0];
  assert.equal(p.description,'Extensor PoE; montaje en "carril" DIN');
  assert.equal(p.pvp,1234.56);
  assert.equal(p.precio_neto_compra,935.12);
  assert.equal(p.stock,'7');
  assert.deepEqual([p.category,p.family,p.subcategory],['Networking','Switches','PoE']);
});
test('filas idénticas se fusionan, variantes contradictorias se bloquean por referencia',()=>{
  const data='reference;brand;PVP;precio_neto_compra\nx;a;15,20;5\nX;a;15,20;5\ny;b;2;1\nY;b;2;1,5\nzz;c;;99';
  const [x,y,z]=parse(data);
  assert.equal(x.conflict,undefined);assert.equal(y.conflict,true);assert.equal(z.pvp,0);
  assert.equal(find(parse(data),'zz')[0].conflict,undefined);
});
test('sale sin importar un formato equivocado ni usar coste/decuento como PVP',()=>{
  assert.throws(()=>parse('name;precio_neto_compra\nTEST;24'),/Faltan/);
  assert.throws(()=>parse('name;pvp;brand\nTEST;4'),/incompletas/);
  assert.equal(parse('name;pvp\nTEST;Bajo consulta')[0].pvp,0);
});
test('alta puntual cambia solo líneas del presupuesto abierto y usa DTO, PVP y coste de la fila',()=>{
  const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
  const src=app.slice(app.indexOf('function hxFamiliaAjax('),app.indexOf('function addProductoObj('))+app.match(/window.HX_VISIO_BUDGET = \{[\s\S]*?\n\};/)[0];
  let rendered=0;
  const productos=[{name:'POEXT',family:'Switches'}];
  const lineas=[{name:'anterior',qty:1,pvp:30}];
  const ctx={window:{}, productos,lineas,descuentoActual:()=>12,numero:Number,normaliza:s=>String(s||'').toLowerCase(),hxRefProducto:x=>x.toUpperCase(),render:()=>rendered++};
  vm.runInNewContext(src,ctx);
  const api=ctx.window.HX_VISIO_BUDGET;
  assert.equal(api.lookup('poext').family,'Switches');
  assert.equal(api.add({name:'POEXT-4GE-DIN',brand:'Safire',description:'Original',pvp:48,precio_neto_compra:38,stock:'7'},2).ok,true);
  assert.equal(api.add({name:'OTRO',pvp:3},1.5).ok,false);
  assert.deepEqual(JSON.parse(JSON.stringify(lineas)),[{name:'anterior',qty:1,pvp:30},{name:'POEXT-4GE-DIN',brand:'Safire',es_familia_ajax:false,pvp:48,qty:2,dto:12,desc:'Original',short_description:'Original',origen_catalogo:'visio-puntual',stock:'7',precio_neto_compra:38}]);
  assert.equal(productos.length,1);assert.equal(rendered,1);
});
test('también puede encontrarse por el SKU alternativo del proveedor',()=>{
  const results=parse('name;sku;pvp;description\nEquipo PoE;SF-4GE-DIN;40;Extensor\nOtro;POE-DIN;50;Compatible con SF-4GE-DIN');
  assert.equal(find(results,'sf 4ge')[0].name,'Equipo PoE');
  assert.equal(find(results,'4ge-din')[0].alias,'SF-4GE-DIN');
});
test('usa PVP del proveedor y nunca el precio final, coste, MSRP ni categoría',()=>{
  const results=parse('name;Pvp;Precio_venta_cliente_final;Precio_neto_compra;Msrp;Category_id\nTEST1;;120,50;70,10;180;147\nTEST2;;;70,10;180;147\nTEST3;99;120,50;70,10;180;147\nTEST4;99;;70,10;180;147');
  assert.deepEqual(results.map(p=>p.pvp),[0,0,99,99]);
});

test('el PVP es el del proveedor para las tres referencias de ejemplo; nunca se confunde con otro precio',()=>{
 const rows=parse('name;PVP;precio_venta_cliente_final;precio_neto_compra;published\nEUFY-CLEAN-OMNI-C28;990;606.15;450;1\nEUFY-CLEAN-ROBOVAC-L35-HYBRID;260;379;100;1\nEUFY-HYDROJET-S2-ROBOT;1780;1039.5;750;1');
 assert.deepEqual(rows.map(p=>p.pvp),[990,260,1780]);
 assert.deepEqual(rows.map(p=>p.precio_neto_compra),[450,100,750]);
 assert.throws(()=>parse('name;precio_venta_cliente_final;precio_neto_compra\nTEST;606.15;449'),/Faltan/);
});
