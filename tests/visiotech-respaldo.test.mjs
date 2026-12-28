import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadVisiotechSnapshot} from '../lib/visiotech-snapshot.mjs';
import {crearCatalogoAjax} from '../functions/catalogo-remoto.mjs';
import {createHandler} from '../functions/visiotech-lupa.mjs';
const url=new URL('https://www.visiotechsecurity.com/fixture?token=FAKE');
const csv='name;brand;pvp;stock;precio_neto_compra;description;related_products\nAJ-HUB2-4G-W;Ajax;381.10;high;120;Central;AJ-MOTIONPROTECT-W\nAJ-MOTIONPROTECT-W;Ajax;70;high;30;Detector;\nEUFY-TEST;Eufy;990;high;600;Robot;';
const response=(data=csv)=>new Response(data,{headers:{'Content-Type':'text/csv'}});
test('last valid shared snapshot survives HTML, timeout, incomplete data; original date, PVP and relationships preserved across consumers',async()=>{
 let stored=null,reads=0,writes=0,fetches=0,time=Date.parse('2026-12-28T07:00:00Z'),mode='ok';
 const store={read:async needRaw=>{reads++;return stored?{...stored,...(needRaw?{raw:stored.raw}:{raw:undefined})}:null},write:async data=>{writes++;stored=data;return true}};
 const fetchCsv=async()=>{fetches++;if(mode==='html')return new Response('<html>login</html>',{headers:{'Content-Type':'text/html'}});if(mode==='timeout')throw Error('timeout');if(mode==='partial')return response(csv.split('\n').slice(0,2).join('\n'));return response()};
 const get=(needRaw=false)=>loadVisiotechSnapshot({url,parseCatalog:crearCatalogoAjax,store,now:()=>time,fetchCsv,needRaw});
 const first=await get();assert.equal(first.source,'remote');assert.equal(first.backupSaved,true);assert.equal(writes,1);assert.match(first.result.csv,/AJ-MOTIONPROTECT-W/);assert.equal(first.downloadedAt,'2026-12-28T07:00:00.000Z');assert.equal(fetches,1);
 time+=60*60*1000;const cache=await get(true);assert.equal(cache.source,'cache');assert.equal(fetches,1);assert.equal(cache.downloadedAt,first.downloadedAt);
 time+=24*60*60*1000;for(const m of ['html','timeout','partial']){mode=m;const backup=await get();assert.equal(backup.source,'fallback');assert.equal(backup.downloadedAt,first.downloadedAt);assert.equal(writes,1);assert.equal(backup.result.csv,first.result.csv);}
 mode='timeout';const lupa=createHandler({env:{VISIOTECH_CSV_URL:url.href},includeNetCost:true,now:()=>time,loadBackup:()=>get(true)});const out=JSON.parse((await lupa({httpMethod:'POST',body:JSON.stringify({q:'EUFY-TEST'})})).body);assert.equal(out.products[0].pvp,990);assert.equal(out.source,'fallback');assert.equal(out.consultedAt,first.downloadedAt);assert.equal(writes,1);
 mode='ok';time+=3600000;const updated=await get();assert.equal(updated.source,'remote');assert.notEqual(updated.downloadedAt,first.downloadedAt);assert.equal(writes,2);
});
test('no valid backup and invalid provider cannot return a false success',async()=>{await assert.rejects(loadVisiotechSnapshot({url,parseCatalog:crearCatalogoAjax,store:{read:async()=>null,write:async()=>{throw Error('should not write')}},fetchCsv:async()=>new Response('<html>login</html>',{headers:{'Content-Type':'text/html'}})}));});
