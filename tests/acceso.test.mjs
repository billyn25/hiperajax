import test from 'node:test';
import assert from 'node:assert/strict';
import {configFrom,validSession,authFailure,makeCookie} from '../lib/ajax-session.mjs';
import {handleAccess,config} from '../functions/acceso.mjs';
import {createHandler,handler as productionVisio} from '../functions/visiotech-lupa.mjs';

const origin='https://ajaxcalc.example';
const raw=JSON.stringify({password:'fixture-only-123',signingKey:'7f'.repeat(32)});
const cfg=configFrom(raw);
const post=(params,source=origin)=>new Request(origin+'/acceso',{method:'POST',headers:{Origin:source},body:new URLSearchParams(params)});
const api=(headers={})=>({rawUrl:origin+'/.netlify/functions/visiotech-lupa',httpMethod:'POST',headers});
test('clave incorrecta no inicia sesión y configuración ausente cierra acceso',async()=>{
  assert.equal((await handleAccess(post({password:'mala'}),cfg)).status,401);
  assert.equal((await handleAccess(post({password:cfg.password}),null)).status,503);
  assert.equal((await handleAccess(post({password:cfg.password},'https://otro.example'),cfg)).status,403);
  assert.equal(config.rateLimit.windowLimit,12);
});
test('clave válida crea sesión segura vinculada al sitio y permite cerrar sesión',async()=>{
  const r=await handleAccess(post({password:cfg.password}),cfg);
  assert.equal(r.status,303);assert.equal(r.headers.get('Location'),'/');
  const cookie=r.headers.get('Set-Cookie');
  assert.match(cookie,/HttpOnly; Secure; SameSite=Lax/);
  const c=cookie.split(';')[0];
  assert.equal(await validSession(cfg,origin,c),true);
  assert.equal(await validSession(cfg,'https://otro.example',c),false);
  assert.equal(await validSession(cfg,origin,c+'0'),false);
  assert.equal(await validSession(cfg,origin,c+'; '+c),false);
  const expired=await makeCookie(cfg,origin,Math.floor(Date.now()/1000)-28800);
  assert.equal(await validSession(cfg,origin,expired.split(';')[0]),false);
  assert.equal(await authFailure(api({cookie:c,origin}),raw),null);
  assert.equal((await authFailure(api({cookie:c,origin:'https://otro.example'}),raw)).statusCode,401);
  assert.equal((await authFailure(api(),raw)).statusCode,401);
  assert.equal((await handleAccess(post({action:'logout'}),cfg)).headers.get('Location'),'/acceso');
  assert.match((await handleAccess(post({action:'logout'}),cfg)).headers.get('Set-Cookie'),/Max-Age=0/);
});
test('Visiotech productivo no devuelve datos sin sesión y el modo privado conserva el coste fiable',async()=>{
  const prev=process.env.AJAXCALC_ACCESS;
  try {
    process.env.AJAXCALC_ACCESS=raw;
    assert.equal((await productionVisio(api())).statusCode,401);
  } finally { if(prev===undefined)delete process.env.AJAXCALC_ACCESS;else process.env.AJAXCALC_ACCESS=prev; }
  const csv='name;PVP;precio_venta_cliente_final;precio_neto_compra\nTEST-AP;319;290;121,59\nTEST-DUPE;100;95;90\nTEST-DUPE;100;95;93';
  const handler=createHandler({includeNetCost:true,originalCsvUrl:'https://www.visiotechsecurity.com/fixture',fetchCsv:async()=>new Response(csv)});
  const search=async q=>JSON.parse((await handler({...api(),body:JSON.stringify({q})})).body).products[0];
  assert.equal((await search('TEST-AP')).precio_neto_compra,121.59);
  assert.equal((await search('TEST-AP')).pvp,319);
  assert.equal((await search('TEST-DUPE')).precio_neto_compra,undefined);
});
