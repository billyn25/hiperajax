import test from 'node:test';
import assert from 'node:assert/strict';
import {handler as catalogo} from '../functions/catalogo-remoto.mjs';
import {createHandler} from '../functions/visiotech-lupa.mjs';
import {configFrom,makeCookie} from '../lib/ajax-session.mjs';

test('ambos consumidores siguen solo redirecciones de su origen, incluso con enlaces relativos',async()=>{
 const raw=JSON.stringify({password:'fixture-only',signingKey:'7f'.repeat(32)});
 const previous=process.env.AJAXCALC_ACCESS,previousUrl=process.env.VISIOTECH_CSV_URL,oldFetch=globalThis.fetch,oldError=console.error;
 const source='https://www.visiotechsecurity.com/fixture?token=FAKE-CREDENTIAL-ONLY';const origin='https://ajaxcalc.example';
 const c=await makeCookie(configFrom(raw),origin,Math.floor(Date.now()/1000));
 const get={rawUrl:origin+'/.netlify/functions/catalogo-remoto',httpMethod:'GET',headers:{cookie:c.split(';')[0]}};
 const post={httpMethod:'POST',headers:{},body:JSON.stringify({q:'AJ-HUB2-4G-W'})};
 process.env.AJAXCALC_ACCESS=raw;process.env.VISIOTECH_CSV_URL=source;
 const logs=[];console.error=(...args)=>logs.push(args.join(' '));
 try {
  for(const [locations,want,count] of [
   [['/catalogo.csv'],200,2], [['https://www.visiotechsecurity.com/otro.csv','/catalogo.csv'],200,3],
   [['https://example.invalid/fixture?token=FAKE-CREDENTIAL-ONLY'],502,1],
   [['https://other.visiotechsecurity.com/feed'],502,1], [['http://www.visiotechsecurity.com/feed'],502,1],
   [['https://user:pass@www.visiotechsecurity.com/feed'],502,1], [['//www.visiotechsecurity.com:444/feed'],502,1],
   [[null],502,1], [['/a','/b','/c','/d'],502,4]
  ]){
   for(const kind of ['catalogo','lupa']){
    const calls=[];
    const mock=async (url,options)=>{
     assert.equal(options.redirect,'manual');assert.equal(url.origin,'https://www.visiotechsecurity.com');
     assert.equal(url.username,'');assert.equal(url.password,'');calls.push(url.href);
     const n=calls.length-1;
     if(n<locations.length) return new Response(null,{status:302,headers:locations[n]===null?{}:{Location:locations[n]}});
     return new Response('name;brand;pvp;stock;precio_neto_compra;description;related_products\nAJ-HUB2-4G-W;Ajax;381.10;high;120;Central;AJ-MOTIONPROTECT-W',{headers:{'Content-Type':'text/csv'}});
    };
    globalThis.fetch=mock;
    const response=kind==='catalogo'?await catalogo(get):await createHandler({env:{VISIOTECH_CSV_URL:source},fetchCsv:mock,includeNetCost:true})(post);
    assert.equal(response.statusCode,want,kind+' '+locations);assert.equal(calls.length,count,kind+' '+locations);assert.equal(calls[0],source);
    assert.doesNotMatch(JSON.stringify([response,logs]),/FAKE-CREDENTIAL-ONLY|https:\/\/example\.invalid|user:pass/);
    if(want===200){assert.match(response.body,/AJ-HUB2-4G-W/);if(kind==='lupa')assert.equal(JSON.parse(response.body).products[0].pvp,381.10);}
   }
  }
 } finally {console.error=oldError;globalThis.fetch=oldFetch;if(previous===undefined)delete process.env.AJAXCALC_ACCESS;else process.env.AJAXCALC_ACCESS=previous;if(previousUrl===undefined)delete process.env.VISIOTECH_CSV_URL;else process.env.VISIOTECH_CSV_URL=previousUrl;}
});
