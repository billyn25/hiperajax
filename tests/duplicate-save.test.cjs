const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
test('duplicating an Ajax budget and saving never overwrites the original', async () => {
 const source = fs.readFileSync(path.join(__dirname, '../app.js'),'utf8');
 const start = source.indexOf('(()=>{\n  const HX_MONGO_ENDPOINT');
 const dstart = source.indexOf('(()=>{\n  const HX_APP_VERSION_DUP_415');
 const dend = source.indexOf('(()=>{\n  const HX_DELETE_416');
 if (start<0 || dstart<0 || dend<0) throw new Error('Production handler not found');
 const mongo = source.slice(start,source.indexOf('\n})();',start)+6);
 const dup = source.slice(dstart,dend);
 const run = Function(
   "return async function(){\n let handler, editor, items=[{id:'A',mongoId:'A',numero:'1',identificador:'Original',lineas:[{qty:2,pvp:30}]}], requests=[], returnOld=false;\n const elem={value:'A'}, winId=()=>window.HX_ACTIVE_BUDGET_ID;\n const document={getElementById:id=>id==='presupuestosGuardados'?elem:null,querySelector:()=>null,createElement:()=>({classList:{add(){},remove(){}},style:{}}),body:{appendChild(){}},addEventListener:(type,fn)=>{handler=fn}};\n const window={HX_ACTIVE_BUDGET_ID:'A',HX_PM_SELECTED_ID:'A',HX_CLOUD_GET_PRESUPUESTO:id=>items.find(x=>x.id===id),HX_CLOUD_UPSERT_PRESUPUESTO:d=>{const i=items.findIndex(x=>x.id===d.id);if(i===-1)items.unshift(d);else items[i]=d;},dispatchEvent(){}};\n let guardar,duplicarPresupuesto,lineas=[{}],hxIdentificadorActual='Original';\n const $=s=>s==='#presupuestosGuardados'?elem:null;\n const setTimeout=()=>{}, requestAnimationFrame=()=>{}, prompt=()=> 'Copia', CustomEvent=class{}, alert=()=>{};\n const console={error:(msg,e)=>{if(!returnOld)throw e;}};\n const aplicarPresupuesto=d=>{editor=JSON.parse(JSON.stringify(d));lineas=editor.lineas;};\n let nuevoPresupuesto=()=>{};\n const leerListaPresupuestos=()=>items, escribirListaPresupuestos=d=>{items=d}, refrescarPresupuestosGuardados=()=>{}, datosPresupuesto=()=>({...editor,lineas});\n const fetch=async (url,o)=>{const a=JSON.parse(o.body);requests.push(a);return {ok:true,json:async()=>({ok:true,mongoId:a.duplicadoDe?returnOld?'A':'B':a.mongoId,numero:a.duplicadoDe?returnOld?'1':'2':'2',operacion:a.duplicadoDe?'creado':'actualizado'})}};\n " + mongo +
   "\n " + dup +
   "\n const click=()=>handler({target:{closest:()=>({})},preventDefault(){},stopImmediatePropagation(){}});\n returnOld=true;click();for(let i=0;i<20;i++)await Promise.resolve();\n if(winId()!=='A'||editor)throw Error('Rejected duplicate should leave original editor unchanged');\n returnOld=false;click();for(let i=0;i<20;i++)await Promise.resolve();\n if(winId()!=='B'||editor.mongoId!=='B')throw Error('Editor not bound to copy');\n const before=JSON.stringify(items.find(x=>x.id==='A'));\n lineas[0].qty=7; elem.value='A';window.HX_PM_SELECTED_ID='A';await guardar();\n if(requests.at(-1).mongoId!=='B'||JSON.stringify(items.find(x=>x.id==='A'))!==before||items.find(x=>x.id==='B').lineas[0].qty!==7)throw Error('Original overwritten or copy failed');\n return ['Duplicate with reused server ID rejected','Editor bound to B','Save targets B even when manager highlights A','Original preserved'];\n};"
 )();
 await run();
});
