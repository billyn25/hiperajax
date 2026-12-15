const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const s=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
test('price notification appears only once without requesting data or opening the modal',()=>{
 const start=s.indexOf('let hxPriceToastShown');
 const end=s.indexOf('function hxDiagnosticarCatalogo',start);
 const toasts=[];
 const notify=Function('hxToastGlobal',s.slice(start,end)+';return hxNotifyPriceAlerts;')((message)=>toasts.push(message));
 assert.equal(notify(0),false);
 assert.equal(notify(3),true);
 assert.equal(notify(3),false);
 assert.deepEqual(toasts,['3 avisos de precios para revisar']);
 const wrap=s.slice(s.indexOf('const cargarCatalogo_BASE_DIAGNOSTICO'),s.indexOf('const aplicarPresupuesto_BASE_DIAGNOSTICO'));
 assert.equal((wrap.match(/await window.HX_RECARGAR_PRESUPUESTOS/g)||[]).length,1);
 assert.doesNotMatch(wrap,/fetch\(/);
 assert.match(wrap,/hxDiagnosticarCatalogo\(\{abrirSiHayAvisos:false,avisarToast:true\}\)/);
 assert.match(s,/budgetHeading\.appendChild\(status\)/);
});
