import assert from 'node:assert/strict';
import test from 'node:test';
import {createHandler,clasificarDisponibilidad} from '../functions/visiotech-lupa.mjs';

const url='https://www.visiotechsecurity.com/fixture';
const env={VISIOTECH_CSV_URL:url};
const csv='name;brand;PVP;precio_venta_cliente_final;precio_neto_compra;category_path;description\nAJ-HOME;Ajax;100,12;110,20;80,15;Alarma > Central;Kit\nDVM-4GE-DIN;Otra marca;47,90;39;22,65;Red > Extensores > PoE;Extensor para carril DIN\nSIN-PVP;Otra marca;;15;10;Red;Extensor\nDUPE;Marca;20;25;10;Red;Algo\nDUPE;Marca;21;25;10;Red;Algo';
const event=q=>({httpMethod:'POST',headers:{},body:JSON.stringify({q})});
test('cerrado sin URL válida o con una búsqueda no válida',async()=>{
  let calls=0;
  const fetchCsv=async()=>{calls++;return new Response(csv);};
  assert.equal((await createHandler({env:{},fetchCsv})(event('din'))).statusCode,503);
  assert.equal((await createHandler({env:{...env,VISIOTECH_CSV_URL:'https://visiotechsecurity.com.invalid/f'},fetchCsv})(event('din'))).statusCode,503);
  const h=createHandler({env,fetchCsv});
  assert.equal((await h({...event('din'),httpMethod:'GET'})).statusCode,405);
  assert.equal((await h(event('d'))).statusCode,400);
  assert.equal(calls,0);
});
test('busca todas las marcas, sin revelar URL, neto ni el CSV completo',async()=>{
  const h=createHandler({env,fetchCsv:async actual=>{assert.equal(actual.href,url);return new Response(csv);}});
  const r=await h(event('4ge din'));
  assert.equal(r.statusCode,200);assert.equal(r.headers['Cache-Control'],'private, no-store');
  const data=JSON.parse(r.body);
  assert.equal(data.products.length,1);
  assert.equal(data.products[0].name,'DVM-4GE-DIN');
  assert.equal(data.products[0].pvp,47.90);
  assert.equal(data.products[0].family,'Extensores');
  assert.ok(!r.body.includes('22.65')&&!r.body.includes(url)&&!r.body.includes('precio_neto_compra')&&!r.body.includes('stock')&&!r.body.includes('related_products'));
  assert.equal(JSON.parse((await h(event('sin pvp'))).body).products[0].pvp,0);
  assert.equal(JSON.parse((await h(event('dupe'))).body).products[0].conflict,true);
});
test('comparte descarga simultánea y reutiliza caché por instancia; renueva tras 48 h',async()=>{
  let calls=0, clock=1;
  const h=createHandler({env,now:()=>clock,fetchCsv:async()=>{calls++;return new Response(csv);}});
  const responses=await Promise.all([h(event('din')),h(event('ajax')),h(event('dupe'))]);
  assert.ok(responses.every(r=>r.statusCode===200));assert.equal(calls,1);
  clock+=48*60*60*1000;
  assert.equal((await h(event('extensor'))).statusCode,200);assert.equal(calls,2);
});
test('si falla el conector no devuelve la URL ni detalles del proveedor',async()=>{
  const h=createHandler({env,fetchCsv:async()=>{throw new Error(url+'?token=valor');}});
  const r=await h(event('din'));assert.equal(r.statusCode,502);
  assert.ok(!r.body.includes(url)&&!r.body.includes('token'));
});


test('reutiliza el origen existente sin pasar por el catálogo filtrado',async()=>{
  const h=createHandler({env:{},originalCsvUrl:url,fetchCsv:async actual=>{
    assert.equal(actual.href,url);return new Response(csv);
  }});
  const result=await h(event('4ge din'));
  assert.equal(result.statusCode,200);
  assert.equal(JSON.parse(result.body).products[0].name,'DVM-4GE-DIN');
});


test('sigue la redirección oficial sin enviar credenciales a otro dominio',async()=>{
  for(const [target,expected,callsExpected] of [['/catalogo.csv',200,2],['https://external.example/feed',502,1]]){
    let calls=0;
    const h=createHandler({env,fetchCsv:async (actual,options)=>{
      assert.equal(options.redirect,'manual');
      assert.equal(actual.origin,'https://www.visiotechsecurity.com');
      return ++calls===1 ? new Response(null,{status:301,headers:{location:target}}) : new Response(csv);
    }});
    assert.equal((await h(event('din'))).statusCode,expected);
    assert.equal(calls,callsExpected);
  }
});

test('stock se convierte en estados y no se devuelve el dato del proveedor',async()=>{
  for(const [raw,want] of [['+99','available'],['7','available'],['0','unavailable'],['Low','low'],['Out of stock','unavailable'],['','unknown'],['pre-order','unknown']]){
    assert.equal(clasificarDisponibilidad(raw),want);
  }
  const h=createHandler({env,now:()=>Date.UTC(2026,0,1),fetchCsv:async()=>new Response('name;brand;pvp;stock;precio_neto_compra\nTEST-POE;Demo;58;177;39')});
  const body=(await h(event('test poe'))).body;
  assert.equal(JSON.parse(body).products[0].availability,'available');
  assert.ok(!body.includes('177')&&!body.includes('39')&&!body.includes('"stock"'));
});

test('no muestra referencias despublicadas ni las mezcla con su versión publicada',async()=>{
  const text='Name;Published;PVP;Stock\nVIGENTE-UNO;1;80;High\nVIGENTE-UNO;0;22;None\nSOLO-RETIRADO;0;41;High\nSIN-MARCA;;50;Medium';
  const h=createHandler({env,fetchCsv:async()=>new Response(text)});
  const published=JSON.parse((await h(event('vigente'))).body).products;
  assert.equal(published.length,1);assert.equal(published[0].pvp,80);
  assert.notEqual(published[0].conflict,true);
  assert.equal(published[0].availability,'available');
  assert.equal(JSON.parse((await h(event('retirado'))).body).products.length,0);
  assert.equal(JSON.parse((await h(event('sin marca'))).body).products.length,1);
});

test('PVP original, precio final distinto y coste separado también en modalidad autenticada',async()=>{
 const csv='name;brand;PVP;precio_venta_cliente_final;precio_neto_compra;stock;published\nEUFY-CLEAN-OMNI-C28;EUFY;990;606.15;450;High;1\nSIN-PVP;EUFY;;606.15;450;High;1';
 const h=createHandler({env,includeNetCost:true,fetchCsv:async()=>new Response(csv)});
 const data=JSON.parse((await h(event('EUFY-CLEAN-OMNI-C28'))).body).products[0];
 assert.equal(data.pvp,990);
 assert.equal(data.precio_neto_compra,450);
 assert.ok(!JSON.stringify(data).includes('606.15'));
 assert.equal(JSON.parse((await h(event('SIN-PVP'))).body).products[0].pvp,0);
});
