(function(){
'use strict';
const key = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const refKey = value => String(value ?? '').trim().toUpperCase();
const text = value => String(value ?? '').replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim();
const money = value => {
  let n=text(value).replace(/[€\s]/g,'');
  if(/^\d+(?:[.,]\d{1,2})?$/.test(n)) n=n.replace(',','.');
  else if(/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(n)) n=n.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(n)) n=n.replace(/,/g,'');
  else return 0;
  return Number.isFinite(Number(n)) ? Number(n) : 0;
};
function cells(source, delimiter){
  const rows=[]; let row=[], field='', quoted=false, after=false;
  for(let i=0;i<source.length;i++){
    const c=source[i];
    if(quoted){
      if(c==='"' && source[i+1]==='"'){field+='"';i++;}
      else if(c==='"'){quoted=false;after=true;}
      else field+=c;
    }else if(c===delimiter){row.push(field);field='';after=false;}
    else if(c==='\n' || c==='\r'){
      if(c==='\r' && source[i+1]==='\n') i++;
      row.push(field); if(row.some(x=>x.trim())) rows.push(row);row=[];field='';after=false;
    }else if(c==='"' && !field.trim() && !after){field='';quoted=true;}
    else if(!after || !/\s/.test(c)) field+=c;
  }
  if(quoted) throw new Error('El CSV tiene una fila con comillas sin cerrar.');
  row.push(field); if(row.some(x=>x.trim())) rows.push(row);
  return rows;
}
function parse(source){
  source=String(source).replace(/^\uFEFF/,'').trim();
  const first=source.split(/\r?\n/,1)[0].replace(/"(?:""|[^"])*"/g,x=>x.slice(1,-1).replace(/[;,\t]/g,''));
  const delimiter=[';','\t',','].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
  const rows=cells(source,delimiter), headers=(rows.shift()||[]).map(key);
  const position=(...names)=>names.map(key).map(n=>headers.indexOf(n)).find(i=>i>=0)??-1;
  const nameAt=position('name','reference','referencia','codigo','sku');
  const finalAt=position('precio_venta_cliente_final');
  const pvpAt=position('pvp','recommended_retail_price','retail_price','precio_venta','tarifa');
  if(nameAt<0||(finalAt<0&&pvpAt<0)) throw new Error('Selecciona el CSV original de Visiotech. Faltan las columnas de referencia o tarifa.');
  const altRefAt=position('reference','referencia','codigo','sku');
  const fields={
    brand:position('brand','marca','manufacturer','fabricante'), description:position('description','descripcion'),
    short_description:position('short_description','short_desc','description_short','descripcion_corta'),
    stock:position('stock_label','stock','quantity','available_stock','stock_available','existencias'),
    related_products:position('related_products','related','productos_relacionados'),
    parent:position('category_parent','parent_category','categoria_padre','category_parent_name','parent_category_name'),
    category:position('category','categoria','category_name','categoria_nombre'),
    family:position('family','familia','product_family','familia_producto'),
    subcategory:position('subcategory','subcategoria','subfamily','subfamilia','subcategory_name'),
    path:position('category_path','categories','categorias','breadcrumb','breadcrumbs','category_tree','category_route','ruta','ruta_categoria')
  };
  const out=new Map(), costAt=headers.indexOf('precionetocompra');
  for(const row of rows){
    if(row.length!==headers.length) throw new Error('Hay filas con columnas incompletas en el CSV. Descarga una copia nueva.');
    const name=String(row[nameAt]||'').trim();
    if(!name||name.length>120) continue;
    const field=Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,text(row[i])]));
    const path=field.path.split(/\s*(?:>|›|»|\/|\||::)\s*/).filter(Boolean);
    let {category,family,subcategory}=field;
    if(path.length>=2){[category,family]=path;subcategory=path.length>2?path.slice(2).join(' › '):subcategory;}
    else if(field.parent&&category&&key(field.parent)!==key(category)){
      subcategory=subcategory||family;family=category;category=field.parent;
    }else if(!category) category=field.parent||path[0]||'';
    const p={name,alias:altRefAt!==nameAt?String(row[altRefAt]||'').trim().slice(0,120):'',brand:field.brand.slice(0,120),pvp:money(String(row[finalAt]??'').trim()?row[finalAt]:row[pvpAt]),description:field.description.slice(0,4000),
      short_description:field.short_description.slice(0,1000),stock:field.stock.slice(0,120),
      related_products:field.related_products.slice(0,4000),category:category.slice(0,100),
      family:family.slice(0,100),subcategory:subcategory.slice(0,100)};
    p.precio_neto_compra=money(row[costAt]);
    const fp=JSON.stringify({...p,name:refKey(name)});
    const ref=refKey(name), prior=out.get(ref);
    if(!prior) out.set(ref,{p,fp});
    else if(prior.fp!==fp) prior.p.conflict=true;
  }
  return [...out.values()].map(({p})=>({...p,needle:key([p.name,p.alias,p.brand,p.description,p.short_description,p.category,p.family].join(' '))}));
}
function find(products,query){
  const parts=String(query??'').trim().split(/\s+/).map(key).filter(Boolean), full=parts.join('');
  if(full.length<2) return [];
  const score=p=>{const refs=[p.name,p.alias].map(key).filter(Boolean);
    return refs.includes(full)?0:refs.some(r=>r.startsWith(full))?1:refs.some(r=>r.includes(full)||parts.every(part=>r.includes(part)))?2:3;
  };
  return products.filter(p=>parts.every(part=>p.needle.includes(part))).sort((a,b)=>score(a)-score(b)||a.name.localeCompare(b.name,'es')).slice(0,25);
}
if(typeof module!=='undefined' && module.exports) module.exports={parse,find};
if(typeof document==='undefined') return;
const $=id=>document.getElementById(id);
const dialog=$('hxlDialog'), file=$('hxlFile'), query=$('hxlQuery'), list=$('hxlResults');
const source=$('hxlSource'), notice=$('hxlNotice'), detail=$('hxlDetail'), save=$('hxlSave');
const remote=$('hxlRemoteForm'), access=$('hxlAccess'), secret=$('hxlKey'), action=$('hxlSearch'), back=$('hxlBackRemote');
let rows=[], selected=null, loadId=0, searchId=0, local=false, searching=false;
const euro=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
function resetSelection(){ selected=null;detail.hidden=true; }
function choose(p){
  selected=p;
  const existing=window.HX_VISIO_BUDGET?.lookup(p.name);
  $('hxlProduct').textContent=p.name+(p.brand?' · '+p.brand:'')+(p.pvp?' · '+euro.format(p.pvp)+' PVP del CSV':'');
  $('hxlDescription').textContent=p.short_description||p.description;
  const family=[p.category,p.family,p.subcategory].filter(Boolean).join(' → ');
  $('hxlFamily').textContent=family?'Familia en Visiotech: '+family:'El CSV no indica familia.';
  $('hxlExisting').textContent=existing?.family?'Ya está en Explorer → '+[existing.category,existing.family].filter(Boolean).join(' → ')+'.':existing?'Ya está en el catálogo de AjaxCalc.':'';
  $('hxlWarning').textContent=p.conflict?'El CSV trae filas distintas para esta referencia. Comprueba el producto antes de añadirlo.':!p.pvp?'La fila no trae un PVP válido y no se puede añadir.':'';
  $('hxlQty').value='1';
  save.disabled=Boolean(p.conflict||!p.pvp);
  detail.hidden=false;
  $('hxlProduct').focus();
}
function render(remoteResults=null){
  resetSelection();notice.textContent='';list.replaceChildren();
  if(key(query.value).length<2){notice.textContent='Escribe al menos dos caracteres de la referencia, marca o descripción.';return;}
  if(!local && remoteResults===null){notice.textContent='Pulsa Buscar en el conector o usa un CSV local.';return;}
  const matches=local?find(rows,query.value):remoteResults;
  notice.textContent=matches.length?(matches.length===25?'Hasta 25 coincidencias. Puedes afinar la búsqueda.':matches.length+' coincidencias.'):'No hay coincidencias en este CSV.';
  for(const p of matches){
    const button=document.createElement('button');button.type='button';button.className='hxl-result';
    const title=document.createElement('strong');title.textContent=p.name+(p.alias&&refKey(p.alias)!==refKey(p.name)?' · '+p.alias:'');
    const desc=document.createElement('span');const existing=window.HX_VISIO_BUDGET?.lookup(p.name);
    desc.textContent=[p.brand,p.short_description||p.description,existing?'Ya está en el catálogo':p.conflict?'Referencia ambigua':''].filter(Boolean).join(' · ');
    button.append(title,desc);button.addEventListener('click',()=>choose(p));list.append(button);
  }
}
$('hxlOpen').addEventListener('click',()=>{dialog.showModal();render();query.focus();});
$('hxlClose').addEventListener('click',()=>dialog.close());
file.addEventListener('change',async()=>{
  const id=++loadId, input=file.files?.[0];if(!input)return;
  ++searchId;searching=false;action.disabled=true;rows=[];list.replaceChildren();resetSelection();query.disabled=true;source.textContent='Leyendo CSV…';
  try{
    if(input.size>40*1024*1024) throw new Error('El CSV supera 40 MB.');
    const bytes=await input.arrayBuffer();
    let data;try{data=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{data=new TextDecoder('windows-1252').decode(bytes);}
    const parsed=parse(data);if(id!==loadId)return;
    if(!parsed.length) throw new Error('No se encontraron referencias en el CSV.');
    rows=parsed;local=true;back.hidden=false;access.hidden=true;action.textContent='Buscar en el archivo';source.textContent=input.name+' · '+rows.length.toLocaleString('es-ES')+' referencias · PVP del archivo';
    query.disabled=false;render();query.focus();
  }catch(e){if(id===loadId){query.disabled=false;local=false;back.hidden=true;access.hidden=false;action.textContent='Buscar en el conector';source.textContent=e.message;notice.textContent='';}}
  finally{if(id===loadId){file.value='';action.disabled=false;}}
});
back.addEventListener('click',()=>{
  ++loadId; ++searchId; local=false; rows=[]; action.disabled=false; action.textContent='Buscar en el conector';
  back.hidden=true; access.hidden=false; source.textContent='Catálogo original de Visiotech.'; render(); query.focus();
});
query.addEventListener('input',()=>{
  if(!local){++searchId;searching=false;action.disabled=false;}
  render();
});
remote.addEventListener('submit',async e=>{
  e.preventDefault();
  if(local){render();return;}
  if(searching || key(query.value).length<2){if(!searching)render();return;}
  const token=secret.value.trim();
  if(!token){access.open=true;secret.focus();notice.textContent='Introduce la clave de acceso de la lupa.';return;}
  const id=++searchId;searching=true;action.disabled=true;
  list.replaceChildren();resetSelection();notice.textContent='Buscando en el conector…';
  try{
    const response=await fetch('/.netlify/functions/visiotech-lupa',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({q:query.value.trim()}),cache:'no-store',credentials:'same-origin'
    });
    const data=await response.json();
    if(id!==searchId)return;
    if(!response.ok){
      if(response.status===401){access.open=true;secret.focus();}
      notice.textContent=data.error||'No se pudo buscar en el conector.';return;
    }
    access.open=false;source.textContent='Conector Visiotech · tarifa del CSV consultado.';
    render(Array.isArray(data.products)?data.products:[]);
  }catch{if(id===searchId)notice.textContent='No se pudo buscar en el conector.';}
  finally{if(id===searchId){searching=false;action.disabled=false;}}
});
detail.addEventListener('submit',e=>{
  e.preventDefault();if(!selected||save.disabled||!detail.reportValidity())return;
  const {name,brand,pvp,description,short_description,stock,precio_neto_compra}=selected;
  const qty=Number($('hxlQty').value);
  const result=window.HX_VISIO_BUDGET.add({name,brand,pvp,description:short_description||description,stock,precio_neto_compra},qty);
  if(!result.ok){$('hxlWarning').textContent=result.message;return;}
  resetSelection();
  dialog.close();
  window.HX_VISIO_BUDGET.confirm(name,qty);
});
})();
