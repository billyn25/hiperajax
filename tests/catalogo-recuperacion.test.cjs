const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const s=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const slice=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const loader=slice("const HX_CATALOGO_VERSION", "const descripcionProductoAnterior_175");
const csv='name;brand;pvp;description;related_products;precio_neto_compra;stock;family\nAJ-HUB2-4G-W;Ajax;381.10;Central de alarma;AJ-MOTIONPROTECT-W;100;high;Centrales';
const mixed=csv+'\nAJ-SIN-PVP;Ajax;;Detector;;120;high;Detectores\nAJ-PVP-TEXTO;Ajax;Consultar 8;Detector;;120;high;Detectores\nAJ-PVP-CERO;Ajax;0;Detector;;120;high;Detectores';
const manual='name;brand;pvp;description\nMANUAL-TEST;Ajax;10;Manual';
function harness(mode,stored){
 const source = `
 const console={info(){},warn(){},error(){}};
 const state={calls:[],writes:0,events:[],storage:new Map(stored?[['hx_catalogo_remoto_csv_v8',JSON.stringify(stored)]]:[]),productCount:0,mode};
 const localStorage={getItem:k=>state.storage.get(k)||null,setItem:(k,v)=>state.storage.set(k,v),removeItem:k=>state.storage.delete(k)};
 const prev={textContent:'',title:'',hidden:false},estado={textContent:'',title:'',hidden:false},barra={hidden:true};
 const $=sel=>sel==='#previewProducto'?prev:sel==='#hxCatalogoEstado'?estado:sel==='#hxCatalogoCarga'?barra:null;
 const window={dispatchEvent:e=>state.events.push(e.type)};
 const Event=class{constructor(type){this.type=type}}; const CustomEvent=Event;
 const CSV_URL='./catalogo_ajax.csv';
 const normaliza=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');
 ${slice('function numero(v){','function parseCSV(txt)')}
 ${slice('function parseCSVRobusto175(txt, proveedorFiltrado=false){','// Mantener compatibilidad')}
 let productos=[],hxCatalogoParaAsistente=[],hxCostesVisioCoincidentes=new Map();
 function hxIndexarCostesVisioCoincidentes(rows){return new Map(rows.map(p=>[p.name,p.precio_neto_compra]));}
 function hxUnirCatalogos(base,manual){return [...base,...manual];}
 function cargarSelect(){} function renderRecientes(){} function pintarResultados(){} function prepararIndiceBusqueda175(){}
 async function fetch(url){
  state.calls.push(url);
  if(url.includes('catalogo-remoto')){
    if(['recovered','mixed','backup'].includes(state.mode))return new Response(state.mode==='mixed'?mixed:csv,{headers:{'Content-Type':'text/csv','X-HiperAjax-Generated-At':new Date(Date.now()-10000).toISOString(),'X-HiperAjax-Source':state.mode==='backup'?'fallback':'remote','X-HiperAjax-Backup-Saved':'true'}});
    if(state.mode==='html200')return new Response('<!DOCTYPE html><html>fake</html>');
    return new Response('fail',{status:502});
  }
  if(url.includes('catalogo_ajax.csv'))return new Response('not found',{status:404});
  if(url.includes('catalogo_manual.csv'))return new Response(manual);
  if(url.includes('catalogo-nuevos')){state.writes++;return new Response(JSON.stringify({nuevos:{}}))}
  throw Error('unexpected request '+url);
 }
 ${loader}
 return {state,prev,estado,barra,loading:()=>window.HX_CATALOGO_CARGANDO,load:cargarCatalogo,parse:parseCSVRobusto175,pending:()=>window.HX_CATALOGO_PVP_PENDIENTE,priceRows:()=>productos,assistantRows:()=>hxCatalogoParaAsistente,snapshot:()=>({products:productos.map(p=>p.name),assistant:hxCatalogoParaAsistente.map(p=>p.name),origin:window.HX_CATALOGO_ORIGEN})}
 `;
 return Function('mode','stored','csv','manual','mixed',source)(mode,stored,csv,manual,mixed);
}
test('upstream HTML or 502 keeps manual only, never supplier aliases or writes',async()=>{
 for(const mode of ['html200','failed']){
  const h=harness(mode);await h.load();
  assert.deepEqual(h.snapshot(),{products:['MANUAL-TEST'],assistant:[],origin:'solo manual'});
  assert.equal(h.state.writes,0);assert.match(h.estado.textContent,/Conector Visiotech no disponible/);
  assert.equal(h.state.storage.has('hx_catalogo_remoto_csv_v8'),false);
 }
});
test('recover without reload, with authentic filtered rows only, and coalesce concurrent retries',async()=>{
 const h=harness('failed');await h.load();
 h.state.mode='recovered';const a=h.load(),b=h.load();assert.equal(a,b);await a;
 assert.deepEqual(h.snapshot(),{products:['AJ-HUB2-4G-W','MANUAL-TEST'],assistant:['AJ-HUB2-4G-W'],origin:'remoto + manual'});
 assert.equal(h.state.writes,1);
 assert.equal(JSON.parse(h.state.storage.get('hx_catalogo_remoto_csv_v8')).csv,csv);
});
test('last valid dated local copy is retained on failure, malformed or future copies rejected',async()=>{
 const good=harness('failed',{ts:Date.now()-10000,csv});await good.load();
 assert.deepEqual(good.snapshot().assistant,['AJ-HUB2-4G-W']);
 assert.equal(good.state.calls.filter(x=>x.includes('catalogo-remoto')).length,1);assert.equal(good.state.writes,0);assert.match(good.estado.textContent,/CSV de respaldo/);
 const older=harness('failed',{ts:Date.now()-49*3600000,csv});await older.load();assert.deepEqual(older.snapshot().assistant,['AJ-HUB2-4G-W']);assert.equal(older.state.writes,0);
 for(const bad of [{ts:Date.now(),csv:'<!DOCTYPE html>'},{ts:Date.now()+49*3600000,csv}]){
  const h=harness('failed',bad);await h.load();assert.deepEqual(h.snapshot().assistant,[]);assert.equal(h.state.storage.has('hx_catalogo_remoto_csv_v8'),false);
 }
});

test('supplier mixed valid/missing price cannot borrow cost or another field; manual stays usable',async()=>{
 const h=harness('mixed');await h.load();
 assert.deepEqual(h.snapshot().products,['AJ-HUB2-4G-W','MANUAL-TEST']);
 assert.deepEqual([...h.pending()].sort(),['AJ-PVP-CERO','AJ-PVP-TEXTO','AJ-SIN-PVP']);
 assert.deepEqual(h.assistantRows().filter(p=>p.name!=='AJ-HUB2-4G-W').map(p=>p.pvp),[0,0,0]);
 assert.equal(h.priceRows().find(p=>p.name==='AJ-HUB2-4G-W').pvp,381.10);
 assert.equal(h.priceRows().find(p=>p.name==='AJ-HUB2-4G-W').precio_neto_compra,100);
 assert.doesNotMatch(h.estado.textContent,/PVP pendiente/);assert.doesNotMatch(h.estado.title,/PVP pendiente/);
 assert.equal(h.state.writes,0,'avoid incomplete catalogue sync');
 const header='name;brand;pvp;description;precio_neto_compra;channels';
 const exact=h.parse(header+'\nAJ-MISSING;Ajax;;x;120;8\nAJ-VALID;Ajax;990,50;x;120;8',true);
 assert.deepEqual(exact.map(p=>p.pvp),[0,990.5]);
 assert.equal(h.parse('MANUAL-SKU 168.00')[0].pvp,168);
});

test('server backup displays original date and never resynchronizes product references',async()=>{const h=harness('backup');await h.load();assert.deepEqual(h.snapshot().assistant,['AJ-HUB2-4G-W']);assert.match(h.estado.textContent,/CSV de respaldo/);assert.match(h.estado.textContent,/Precios y stock de esa fecha/);assert.equal(h.state.writes,0);assert.equal(JSON.parse(h.state.storage.get('hx_catalogo_remoto_csv_v8')).csv,csv);});

test('single load status and visual progress are cleared on success and failures',async()=>{
 for(const mode of ['recovered','mixed','backup','failed']){
  const h=harness(mode),job=h.load();
  assert.equal(h.loading(),true);assert.equal(h.prev.hidden,true);assert.equal(h.barra.hidden,false);
  assert.equal(h.estado.textContent,'Cargando catálogo…');
  assert.doesNotMatch(h.prev.textContent,/cargando|comprobando/i);
  await job;
  assert.equal(h.loading(),false);assert.equal(h.prev.hidden,false);assert.equal(h.barra.hidden,true);
  assert.doesNotMatch(h.estado.textContent,/cargando|comprobando|PVP pendiente/i);
  assert.ok(h.state.events.includes('hx:catalogo-fin-carga'));
 }
});
