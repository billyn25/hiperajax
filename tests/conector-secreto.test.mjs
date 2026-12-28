import test from 'node:test';
import assert from 'node:assert/strict';
import {handler as catalogo} from '../functions/catalogo-remoto.mjs';
import {handler as lupa} from '../functions/visiotech-lupa.mjs';
import {configFrom,makeCookie} from '../lib/ajax-session.mjs';

test('ambos consumidores requieren configuración privada, preservan autenticación y no revelan detalles de credencial',async()=>{
 const raw=JSON.stringify({password:'fixture-only',signingKey:'7f'.repeat(32)});
 const previous=process.env.AJAXCALC_ACCESS,previousUrl=process.env.VISIOTECH_CSV_URL,oldFetch=globalThis.fetch,oldError=console.error;
 const source='https://www.visiotechsecurity.com/fixture?token=FAKE-CREDENTIAL-ONLY';
 const origin='https://ajaxcalc.example'; const logs=[];let calls=0,mode='valid';
 process.env.AJAXCALC_ACCESS=raw; delete process.env.VISIOTECH_CSV_URL;
 console.error=(...args)=>logs.push(args.join(' '));
 globalThis.fetch=async (url)=>{calls++;assert.equal(url.href,source);if(mode==='error')throw new Error('Failure '+source);return new Response('name;brand;pvp;stock;precio_neto_compra;description;related_products\nAJ-HUB2-4G-W;Ajax;381.10;high;120;Central;AJ-MOTIONPROTECT-W',{headers:{'Content-Type':'text/csv'}});};
 try {
  const a={rawUrl:origin+'/.netlify/functions/catalogo-remoto',httpMethod:'GET',headers:{}};
  const b={rawUrl:origin+'/.netlify/functions/visiotech-lupa',httpMethod:'POST',headers:{},body:JSON.stringify({q:'AJ-HUB2-4G-W'})};
  assert.equal((await catalogo(a)).statusCode,401);assert.equal((await lupa(b)).statusCode,401);assert.equal(calls,0);
  const c=await makeCookie(configFrom(raw),origin,Math.floor(Date.now()/1000));a.headers.cookie=b.headers.cookie=c.split(';')[0];
  assert.equal((await catalogo(a)).statusCode,503);assert.equal((await lupa(b)).statusCode,503);assert.equal(calls,0);
  process.env.VISIOTECH_CSV_URL='https://unrelated.invalid/secret';assert.equal((await catalogo(a)).statusCode,503);assert.equal((await lupa(b)).statusCode,503);assert.equal(calls,0);
  process.env.VISIOTECH_CSV_URL=source;mode='error';
  const failA=await catalogo(a),failB=await lupa(b);assert.equal(failA.statusCode,502);assert.equal(failB.statusCode,502);assert.equal(calls,2);
  assert.doesNotMatch(JSON.stringify([failA,failB,logs]),/FAKE-CREDENTIAL-ONLY|https:\/\/www\.visiotechsecurity\.com\/fixture/);
  mode='valid';const validA=await catalogo(a),validB=await lupa(b);assert.equal(validA.statusCode,200);assert.equal(validB.statusCode,200);assert.equal(calls,4);
  const product=JSON.parse(validB.body).products[0];assert.equal(product.name,'AJ-HUB2-4G-W');assert.equal(product.pvp,381.10);assert.equal(product.precio_neto_compra,120);assert.doesNotMatch(JSON.stringify([validA.headers,validB,logs]),/FAKE-CREDENTIAL-ONLY/);
 } finally {console.error=oldError;globalThis.fetch=oldFetch;if(previous===undefined)delete process.env.AJAXCALC_ACCESS;else process.env.AJAXCALC_ACCESS=previous;if(previousUrl===undefined)delete process.env.VISIOTECH_CSV_URL;else process.env.VISIOTECH_CSV_URL=previousUrl;}
});
