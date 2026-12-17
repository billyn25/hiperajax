import assert from 'node:assert/strict';
import test from 'node:test';
import {createHandler} from '../functions/visiotech-lupa.mjs';

const key='fixture-private-access-1234567890-ONE';
const url='https://www.visiotechsecurity.com/fixture';
const env={VISIOTECH_CSV_URL:url,VISIOTECH_LUPA_ACCESS_KEY:key};
const csv='name;brand;precio_venta_cliente_final;precio_neto_compra;category_path;description\nAJ-HOME;Ajax;100,12;80,15;Alarma > Central;Kit\nDVM-4GE-DIN;Otra marca;47,90;22,65;Red > Extensores > PoE;Extensor para carril DIN\nSIN-PVP;Otra marca;;10;Red;Extensor\nDUPE;Marca;20;10;Red;Algo\nDUPE;Marca;21;10;Red;Algo';
const event=(q,secret=key)=>({httpMethod:'POST',headers:{authorization:'Bearer '+secret},body:JSON.stringify({q})});
test('cerrado sin configuración, con URL no autorizada, sin clave o con clave errónea',async()=>{
  let calls=0;
  const fetchCsv=async()=>{calls++;return new Response(csv);};
  assert.equal((await createHandler({env:{},fetchCsv})(event('din'))).statusCode,503);
  assert.equal((await createHandler({env:{...env,VISIOTECH_CSV_URL:'https://visiotechsecurity.com.invalid/f'},fetchCsv})(event('din'))).statusCode,503);
  const h=createHandler({env,fetchCsv});
  assert.equal((await h(event('din',''))).statusCode,401);
  assert.equal((await h(event('din',key.replace('ONE','TWO')))).statusCode,401);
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
  assert.ok(!r.body.includes('22.65')&&!r.body.includes(url)&&!r.body.includes('precio_neto_compra'));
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
  const h=createHandler({env:{VISIOTECH_LUPA_ACCESS_KEY:key},originalCsvUrl:url,fetchCsv:async actual=>{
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
