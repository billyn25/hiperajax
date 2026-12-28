'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../visiotech_lupa.js'),'utf8');
function fixture(){
 const els=new Map(),pending=[],intervals=new Map();let now=0,timerId=0;
 function el(id){
  if(els.has(id))return els.get(id);
  const x={dataset:{},hidden:true,disabled:false,textContent:'',value:'',open:false,attrs:{},events:{},replaceChildren(){},focus(){},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,f){this.events[k]=f},showModal(){this.open=true},close(){this.open=false;this.events.close?.()}};
  els.set(id,x);return x;
 }
 const ctx={document:{getElementById:el},window:{matchMedia:()=>({matches:false})},performance:{now:()=>now},setInterval:f=>{const id=++timerId;intervals.set(id,f);return id;},clearInterval:id=>intervals.delete(id),AbortController,fetch:(url,opts)=>new Promise(resolve=>pending.push({resolve,opts})),Intl,Date};
 vm.runInNewContext(source,ctx);
 const submit=()=>el('hxlRemoteForm').events.submit({preventDefault(){}});
 const start=ref=>{el('hxlQuery').value=ref;el('hxlQuery').events.input();return submit();};
 const finish=(i,products=[],extra={})=>pending[i].resolve({ok:extra.ok??true,json:async()=>({products,consultedAt:'2026-12-27T06:15:00Z',...extra})});
 const active=()=>({hidden:el('hxlLoading').hidden,disabled:el('hxlSearch').disabled,busy:el('hxlResults').attrs['aria-busy'],timers:intervals.size});
 el('hxlOpen').events.click();
 return {el,pending,intervals,submit,start,finish,active,tick:t=>{now=t;for(const f of intervals.values())f();}};
}
test('loader is indeterminate and displays elapsed seconds until response, including empty result or error',async()=>{
 const f=fixture();assert.deepEqual(f.active(),{hidden:true,disabled:false,busy:'false',timers:0});
 const job=f.start('AA');assert.deepEqual(f.active(),{hidden:false,disabled:true,busy:'true',timers:1});
 f.tick(2100);assert.equal(f.el('hxlElapsed').textContent,'2 s');
 await f.submit();assert.equal(f.pending.length,1);
 f.finish(0,[],{source:'fallback'});await job;
 assert.equal(f.active().hidden,true);assert.equal(f.active().timers,0);
 assert.match(f.el('hxlNotice').textContent,/No hay coincidencias.*CSV de respaldo/);
 const error=f.start('BB');f.finish(1,[],{ok:false,error:'Error de prueba'});await error;
 assert.deepEqual(f.active(),{hidden:true,disabled:false,busy:'false',timers:0});assert.equal(f.el('hxlNotice').textContent,'Error de prueba');
});
test('editing or closing invalidates late responses and clears timers without interfering with a new search',async()=>{
 const f=fixture();const old=f.start('AA');const newer=f.start('BB');
 assert.equal(f.pending[0].opts.signal.aborted,true);assert.deepEqual(f.active(),{hidden:false,disabled:true,busy:'true',timers:1});
 f.finish(0);await old;assert.equal(f.active().hidden,false);
 f.el('hxlDialog').close();assert.equal(f.pending[1].opts.signal.aborted,true);assert.equal(f.active().timers,0);
 f.el('hxlOpen').events.click();f.finish(1);await newer;
 assert.equal(f.el('hxlNotice').textContent,'');assert.deepEqual(f.active(),{hidden:true,disabled:false,busy:'false',timers:0});
});
