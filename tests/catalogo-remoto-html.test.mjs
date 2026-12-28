import test from 'node:test';
import assert from 'node:assert/strict';
import {handler} from '../functions/catalogo-remoto.mjs';
import {configFrom,makeCookie} from '../lib/ajax-session.mjs';
test('rejects HTML from supplier, authentication and real filtering unchanged',async()=>{
 const raw=JSON.stringify({password:'fixture-only',signingKey:'7f'.repeat(32)});
 const previous=process.env.AJAXCALC_ACCESS,oldFetch=globalThis.fetch,previousUrl=process.env.VISIOTECH_CSV_URL;
 process.env.AJAXCALC_ACCESS=raw;
 process.env.VISIOTECH_CSV_URL="https://www.visiotechsecurity.com/test-fixture?token=fixture-only";
 const origin='https://ajaxcalc.example';
 const event={rawUrl:origin+'/.netlify/functions/catalogo-remoto',httpMethod:'GET',headers:{}};
 try{
  let calls=0;globalThis.fetch=async()=>{calls++;return new Response('<!DOCTYPE html><html>home</html>',{headers:{'Content-Type':'text/html; charset=utf-8'}});};
  assert.equal((await handler(event)).statusCode,401);assert.equal(calls,0);
  const c=await makeCookie(configFrom(raw),origin,Math.floor(Date.now()/1000));
  event.headers.cookie=c.split(';')[0];
  const r=await handler(event);
  assert.equal(r.statusCode,502);assert.equal(calls,1);
  assert.equal(JSON.parse(r.body).detalle,'Visiotech devolvió HTML en lugar del CSV');
  globalThis.fetch=async()=>new Response('name;brand;PVP;description;related_products;precio_neto_compra;stock;category;family\nAJ-HUB2-4G-W;Ajax;381.10;Central de alarma;AJ-MOTIONPROTECT-W;100;high;Ajax;Centrales\nZZ-UNRELATED;Other;10;Item;;4;high;Unknown;Other',{headers:{'Content-Type':'text/csv'}});
  const valid=await handler(event);
  assert.equal(valid.statusCode,200);assert.equal(valid.headers['X-HiperAjax-Products'],'1');
  assert.match(valid.body,/AJ-HUB2-4G-W/);assert.doesNotMatch(valid.body,/ZZ-UNRELATED/);
  assert.match(valid.body,/AJ-MOTIONPROTECT-W/);
  globalThis.fetch=async()=>new Response('name;brand;PVP;precio_venta;precio_neto_compra;channels;description;related_products\nAJ-VALID;Ajax;990,50;606.15;120;8;OK;AJ-SIN-PVP\nAJ-SIN-PVP;Ajax;;606.15;120;8;NO;AJ-VALID',{headers:{'Content-Type':'text/csv'}});
  const mixed=await handler(event);assert.equal(mixed.statusCode,200);
  const rows=mixed.body.split('\n');const names=rows[0].split(';');
  const unpriced=rows.find(x=>x.startsWith('AJ-SIN-PVP;')).split(';');
  assert.equal(unpriced[names.indexOf('pvp')],'');
  assert.equal(unpriced[names.indexOf('precio_neto_compra')],'120');
  const priced=rows.find(x=>x.startsWith('AJ-VALID;')).split(';');
  assert.equal(priced[names.indexOf('pvp')],'990,50');
  globalThis.fetch=async()=>new Response('name;brand;precio_venta;precio_neto_compra\nAJ-NO-PVP;Ajax;606;120',{headers:{'Content-Type':'text/csv'}});
  const absent=await handler(event);assert.equal(absent.statusCode,502);assert.match(JSON.parse(absent.body).detalle,/campo PVP/);

 }finally{globalThis.fetch=oldFetch;if(previous===undefined)delete process.env.AJAXCALC_ACCESS;else process.env.AJAXCALC_ACCESS=previous; if(previousUrl===undefined)delete process.env.VISIOTECH_CSV_URL;else process.env.VISIOTECH_CSV_URL=previousUrl;}
});
