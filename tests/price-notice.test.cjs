const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const s=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
function slice(start,end){
 const a=s.indexOf(start),b=s.indexOf(end,a+start.length);
 assert.ok(a>=0 && b>a,'production block not found: '+start);
 return s.slice(a,b);
}
const checks=slice("const HX_CATALOG_DIAG_VERSION", "const aplicarPresupuesto_BASE_DIAGNOSTICO");
const cloud=slice("(()=>{\n  const HX_LISTAR_ENDPOINT_413", "(()=>{\n  const HX_GUARDAR_414");
const simulate=Function('assert','catalogFirst',`
 return (async()=>{
 const events={},shown=[]; let productsLoaded=false,productos=[],lineas=[],leerListaPresupuestos,requests=0,resolveCloud;
 const el=()=>({hidden:true,textContent:'',innerHTML:'',attrs:{},classList:{add(){},remove(){}},removeAttribute(k){delete this.attrs[k]},setAttribute(k,v){this.attrs[k]=v}});
 const nodes={catalogHealth:el(),catalogDiagnosticBody:el(),catalogDiagnosticSubtitle:el(),catalogDiagnosticModal:el()};
 const window={addEventListener:(name,fn)=>(events[name]??=[]).push(fn),dispatchEvent:e=>{for(const cb of events[e.type]||[])cb(e)}};
 const document={getElementById:id=>nodes[id],addEventListener(){},body:el()};
 const CustomEvent=class {constructor(type){this.type=type;}};
 const setTimeout=f=>f();
 const fmt=new Intl.NumberFormat('es-ES');
 const escapeHtml=x=>String(x);
 const localStorage={getItem:()=>null,setItem(){}};
 const sessionStorage={getItem:()=>null,setItem(){}};
 const refrescarPresupuestosGuardados=()=>{};
 const hxToastGlobal=msg=>shown.push(msg);
 const fetch=url=>{assert.equal(url,'/.netlify/functions/listar-presupuestos');requests++;return new Promise(resolve=>{resolveCloud=resolve})};
 ${checks}
 ${cloud}

 const hydrate=()=>{productos=[{name:'POE-PRUEBA',pvp:25}];productsLoaded=true;window.dispatchEvent(new CustomEvent('hx:price-catalog-ready'));};
 const boot=hxInitPriceControl();
 assert.equal(requests,1);
 assert.equal(productsLoaded,false);
 if(catalogFirst)hydrate();
 resolveCloud({ok:true,json:async()=>({ok:true,presupuestos:[{mongoId:'P1',numero:'P1',lineas:[{name:'POE-PRUEBA',pvp:20,qty:1}]}]})});
 await boot;
 if(!catalogFirst)hydrate();
 assert.ok(nodes.catalogHealth.innerHTML.includes('>1</span>'));
 assert.equal(nodes.catalogHealth.attrs['aria-label'],'Ver 1 aviso de precios');
 assert.equal(nodes.catalogHealth.hidden,false);
 assert.equal(shown.length,1);
 assert.equal(nodes.catalogDiagnosticModal.hidden,true);
 assert.match(nodes.catalogDiagnosticBody.innerHTML,/POE-PRUEBA/);
 await window.HX_RECARGAR_PRESUPUESTOS({silencioso:true});
 assert.equal(requests,1,'the folder must reuse the freshness already obtained at startup');
 })()
`);
test('warns from the landing screen: catalog first',()=>simulate(assert,true));
test('warns from the landing screen: budgets first',()=>simulate(assert,false));
test('the startup refresh replaces, rather than adds to, the folder refresh',()=>{
 assert.match(s,/DOMContentLoaded', hxInitPriceControl/);
 assert.doesNotMatch(s,/HX_RECARGAR_PRESUPUESTOS\?\.\(\{silencioso:true,forzar:true\}\)/);
});
