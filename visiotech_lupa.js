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
  const rows=cells(source,delimiter), index=indexCsv(rows.shift()||[]);
  for(const row of rows)index.add(row);
  return index.finish();
}
function indexCsv(fieldsRow){
  const headers=fieldsRow.map(key);
  const position=(...names)=>names.map(key).map(n=>headers.indexOf(n)).find(i=>i>=0)??-1;
  const nameAt=position('name','reference','referencia','codigo','sku');
  const publishedAt=position('published');
  const pvpAt=position('pvp','recommended_retail_price','retail_price','precio_venta','tarifa');
  if(nameAt<0||pvpAt<0) throw new Error('Selecciona el CSV original de Visiotech. Faltan las columnas de referencia o PVP.');
  const altRefAt=position('reference','referencia','codigo','sku');
  const stockColumns=['stock_label','stock','quantity','available_stock','stock_available','existencias'].map(name=>position(name)).filter(i=>i>=0);
  const fields={
    brand:position('brand','marca','manufacturer','fabricante'), description:position('description','descripcion'),
    short_description:position('short_description','short_desc','description_short','descripcion_corta'),
    related_products:position('related_products','related','productos_relacionados'),
    parent:position('category_parent','parent_category','categoria_padre','category_parent_name','parent_category_name'),
    category:position('category','categoria','category_name','categoria_nombre'),
    family:position('family','familia','product_family','familia_producto'),
    subcategory:position('subcategory','subcategoria','subfamily','subfamilia','subcategory_name'),
    path:position('category_path','categories','categorias','breadcrumb','breadcrumbs','category_tree','category_route','ruta','ruta_categoria')
  };
  const out=new Map(), costAt=headers.indexOf('precionetocompra');
  function add(row){
    // Published=0 is explicitly unpublished in Visiotech's feed.
    if(publishedAt>=0&&String(row[publishedAt]??'').trim()==='0')return;
    if(row.length!==headers.length) throw new Error('Hay filas con columnas incompletas en el CSV. Descarga una copia nueva.');
    const name=String(row[nameAt]||'').trim();
    if(!name||name.length>120) return;
    const field=Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,text(row[i])]));
    const path=field.path.split(/\s*(?:>|›|»|\/|\||::)\s*/).filter(Boolean);
    let {category,family,subcategory}=field;
    if(path.length>=2){[category,family]=path;subcategory=path.length>2?path.slice(2).join(' › '):subcategory;}
    else if(field.parent&&category&&key(field.parent)!==key(category)){
      subcategory=subcategory||family;family=category;category=field.parent;
    }else if(!category) category=field.parent||path[0]||'';
    const p={name,alias:altRefAt!==nameAt?String(row[altRefAt]||'').trim().slice(0,120):'',brand:field.brand.slice(0,120),pvp:money(row[pvpAt]),description:field.description.slice(0,4000),
      short_description:field.short_description.slice(0,1000),stock:(stockColumns.map(i=>text(row[i])).find(Boolean)||'').slice(0,120),
      related_products:field.related_products.slice(0,4000),category:category.slice(0,100),
      family:family.slice(0,100),subcategory:subcategory.slice(0,100)};
    p.precio_neto_compra=money(row[costAt]);
    const fp=JSON.stringify({...p,name:refKey(name)});
    const ref=refKey(name), prior=out.get(ref);
    if(!prior) out.set(ref,{p,fp});
    else if(prior.fp!==fp) prior.p.conflict=true;
  }
  return {add,finish:()=>[...out.values()].map(({p})=>({...p,needle:key([p.name,p.alias,p.brand,p.description,p.short_description,p.category,p.family].join(' '))}))};
}
function find(products,query){
  const parts=String(query??'').trim().split(/\s+/).map(key).filter(Boolean), full=parts.join('');
  if(full.length<2) return [];
  const score=p=>{const refs=[p.name,p.alias].map(key).filter(Boolean);
    return refs.includes(full)?0:refs.some(r=>r.startsWith(full))?1:refs.some(r=>r.includes(full)||parts.every(part=>r.includes(part)))?2:3;
  };
  return products.filter(p=>parts.every(part=>p.needle.includes(part))).sort((a,b)=>score(a)-score(b)||a.name.localeCompare(b.name,'es')).slice(0,25);
}
if(typeof module!=='undefined' && module.exports) module.exports={parse,find,indexCsv};
if(typeof document==='undefined') return;
const $=id=>document.getElementById(id);
const dialog=$('hxlDialog'), query=$('hxlQuery'), list=$('hxlResults');
const notice=$('hxlNotice'), detail=$('hxlDetail'), save=$('hxlSave'), emptyDetail=$('hxlEmptyDetail');
const remote=$('hxlRemoteForm'), action=$('hxlSearch');
const loading=$('hxlLoading'), elapsed=$('hxlElapsed');
let selected=null, selectedButton=null, searchId=0, searching=false, requestController=null, elapsedTimer=null;
function setSearching(active){
  searching=active;action.disabled=active;
  loading.hidden=!active;list.setAttribute('aria-busy',String(active));
  if(elapsedTimer!==null){clearInterval(elapsedTimer);elapsedTimer=null;}
  if(active){
    const started=performance.now();
    const updateTime=()=>{elapsed.textContent=Math.floor((performance.now()-started)/1000)+' s';};
    updateTime();elapsedTimer=setInterval(updateTime,500);
  }
}
function invalidateSearch(){
  ++searchId;
  requestController?.abort();requestController=null;
  setSearching(false);
}
const euro=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
const availability={
  available:['Disponible','available'],
  low:['Poco stock','low'],
  unavailable:['Agotado','unavailable'],
  unknown:['Stock sin confirmar','unknown']
};
function showAvailability(element,status){
  const [label,style]=availability[status]||availability.unknown;
  element.textContent=label;
  element.dataset.stock=style;
}
function resetSelection(){
  selectedButton?.setAttribute('aria-pressed','false');
  selectedButton=null;selected=null;detail.hidden=true;emptyDetail.hidden=false;
  delete dialog.dataset.selection;
}
function choose(p,button){
  resetSelection();
  selected=p;selectedButton=button;
  button.setAttribute('aria-pressed','true');
  const existing=window.HX_VISIO_BUDGET?.lookup(p.name);
  $('hxlBrand').textContent=p.brand||'Visiotech';
  $('hxlProduct').textContent=p.name;
  $('hxlProductPrice').textContent=p.pvp?euro.format(p.pvp)+' PVP':'PVP no disponible';
  showAvailability($('hxlProductAvailability'),p.availability);
  $('hxlDescription').textContent=p.description||p.short_description;
  const family=[p.category,p.family,p.subcategory].filter(Boolean).join(' → ');
  $('hxlFamily').textContent=family?'Familia: '+family:'';
  $('hxlExisting').textContent=existing?.family?'También en Explorer: '+[existing.category,existing.family].filter(Boolean).join(' → '):existing?'También en el catálogo de AjaxCalc.':'';
  $('hxlWarning').textContent=p.conflict?'Esta referencia aparece más de una vez con datos distintos. Revísala antes de añadirla.':!p.pvp?'Sin PVP válido: no se puede añadir.':'';
  $('hxlQty').value='1';
  save.disabled=Boolean(p.conflict||!p.pvp);
  detail.hidden=false;emptyDetail.hidden=true;dialog.dataset.selection='true';
  detail.querySelector('.hxl-detail-scroll').scrollTop=0;
  $('hxlProduct').focus({preventScroll:true});
}
$('hxlBackResults').addEventListener('click',()=>{
  const previous=selectedButton;resetSelection();previous?.focus();
});
function render(remoteResults=null){
  resetSelection();notice.textContent='';list.replaceChildren();
  if(remoteResults===null)return;
  const matches=remoteResults;
  notice.textContent=matches.length?(matches.length===25?'Hasta 25 coincidencias. Puedes afinar la búsqueda.':matches.length+(matches.length===1?' producto encontrado.':' productos encontrados.')):'No hay coincidencias en este CSV.';
  for(const p of matches){
    const button=document.createElement('button');button.type='button';button.className='hxl-result';
    button.setAttribute('aria-pressed','false');
    const main=document.createElement('span');main.className='hxl-result-main';
    const title=document.createElement('strong');title.textContent=p.name+(p.alias&&refKey(p.alias)!==refKey(p.name)?' · '+p.alias:'');
    const desc=document.createElement('span');desc.className='hxl-result-desc';
    desc.textContent=[p.brand,p.short_description||p.description].filter(Boolean).join(' · ');
    const meta=document.createElement('span');meta.className='hxl-result-meta';
    const price=document.createElement('span');price.className='hxl-result-price';price.textContent=p.pvp?euro.format(p.pvp):'Sin PVP';
    const stock=document.createElement('span');stock.className='hxl-availability';showAvailability(stock,p.availability);
    main.append(title,desc);meta.append(price,stock);button.append(main,meta);
    button.addEventListener('click',()=>choose(p,button));list.append(button);
  }
}
$('hxlOpen').addEventListener('click',()=>{
  invalidateSearch();
  dialog.showModal();
  render();
  const touchOrCompact=window.matchMedia('(pointer: coarse), (max-width: 700px)').matches;
  (touchOrCompact ? $('hxlTitle') : query).focus({preventScroll:true});
});
$('hxlClose').addEventListener('click',()=>{invalidateSearch();dialog.close();});
dialog.addEventListener('close',()=>{if(!dialog.open)invalidateSearch();});
query.addEventListener('input',()=>{
  invalidateSearch();
  render();
});
remote.addEventListener('submit',async e=>{
  e.preventDefault();
  if(searching)return;
  if(key(query.value).length<2){
    notice.textContent='Escribe al menos dos caracteres.';
    query.focus({preventScroll:true});
    return;
  }
  const id=++searchId;requestController=new AbortController();setSearching(true);
  list.replaceChildren();resetSelection();notice.textContent='Buscando en Visiotech. La primera consulta puede tardar un poco…';
  try{
    const response=await fetch('/.netlify/functions/visiotech-lupa',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({q:query.value.trim()}),cache:'no-store',credentials:'same-origin',signal:requestController.signal
    });
    const data=await response.json();
    if(id!==searchId)return;
    if(!response.ok){
      notice.textContent=data.error||'No se pudo buscar en el conector.';return;
    }
    render(Array.isArray(data.products)?data.products:[]);
    const ts=Date.parse(data.consultedAt);
    if(Number.isFinite(ts)){const date=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'}).format(new Date(ts));notice.textContent+=(data.source==='fallback'?' · ⚠️ CSV de respaldo: ':' · CSV: ')+date+(data.source==='fallback'?' · precios y stock de esa fecha.':'');}
  }catch{if(id===searchId)notice.textContent='No se pudo buscar en el conector.';}
  finally{if(id===searchId){requestController=null;setSearching(false);}}
});
detail.addEventListener('submit',e=>{
  e.preventDefault();if(!selected||save.disabled||!detail.reportValidity())return;
  const {name,brand,pvp,description,short_description,category,family,subcategory,precio_neto_compra}=selected;
  const stock=({available:'Disponible',low:'Bajo',unavailable:'Agotado'})[selected.availability]||'';
  const qty=Number($('hxlQty').value);
  const result=window.HX_VISIO_BUDGET.add({name,brand,pvp,description:short_description||description,stock,category,family,subcategory,precio_neto_compra},qty);
  if(!result.ok){$('hxlWarning').textContent=result.message;return;}
  resetSelection();
  dialog.close();
  window.HX_VISIO_BUDGET.confirm(name,qty);
});
})();
