(function(){
'use strict';
// Datos del catálogo, requisitos y relaciones dirigidas. Sin red ni escrituras de presupuestos.
const norm=v=>String(v??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
const ref=v=>String(v??'').trim().toUpperCase();
const stockRank={available:0,low:1,unknown:2,unavailable:3};
const definitions=[
 ['kind', [
  ['box',/^(?:caja (?:de )?conexiones|junction box)\b/], ['mount',/^(?:soporte|bracket|wall mount)\b/],
  ['battery',/^(?:pila|bateria)\b/],['door',/^(?:contacto magnetico|detector de apertura)\b/],
  ['photo',/^(?:foto\s*detector|detector de movimiento con foto)\b/],['movement',/^detector de movimiento\b/],
  ['disk',/^(?:disco duro|hdd|ssd|disco ssd)\b/],['camera',/^camara(?: ip)?\b/],
  ['panel',/^central (?:de alarma|receptora)\b/],['nvr',/^(?:grabador|nvr)\b/],['switch',/^(?:switch|conmutador)\b/]
 ]],
 ['shape',[['bullet',/^camara(?: ip)? bullet\b/],['turret',/^camara(?: ip)? turret\b/],['dome',/^camara(?: ip)? domo\b/]]],
 ['color',[['white',/\bcolor blanc[oa]\b/],['black',/\bcolor negr[oa]\b/]]],
 ['zone',[['outdoor',/\b(?:detector|camara)\b[^-]{0,40}\bexterior\b/],['indoor',/\b(?:detector|camara)\b[^-]{0,40}\binterior\b/]]],
 ['lens',[['varifocal',/\b(?:lente|optica) varifocal\b/],['fixed',/\b(?:lente|optica) fija\b/]]]
];
const numeric=[
 ['mp',/\b(\d+)\s*(?:mpx?|megapixels?)\b/],['channels',/\b(\d+)\s*canales\b/]
];
const fact=(value,field,evidence)=>Object.freeze({value,field,evidence});
// Evidence shared by discovery, final Add and topology. Input/uplink is not output;
// missing or contradictory evidence remains unknown, never zero.
function poeEvidence(description){
 const d=norm(description).replace(/\s+/g,' ');
 const inputTail=/^\s+(?:de\s+)?(?:entrada\b|in\b|uplink\b)/;
 const outputCounts=[...d.matchAll(/\b(\d{1,2})\s*(?:x\s*)?puertos?\s+(?:rj45\s+)?(?:hi[ -]?)?poe\b\+{0,2}/g)]
  .filter(m=>!inputTail.test(d.slice(m.index+m[0].length))&&!/\b(?:sin|no(?: tiene| admite)?)\s+$/.test(d.slice(0,m.index)));
 const exclusions=[...d.matchAll(/\b(?:sin|no(?: tiene| admite)?)\s+(?:(?:puertos?\s+)?poe)\b\+{0,2}/g)]
  .filter(m=>!inputTail.test(d.slice(m.index+m[0].length)));
 const counts=new Set([...outputCounts.map(m=>Number(m[1])),...exclusions.map(()=>0)]);
 const total=[...d.matchAll(/\b(\d{1,2})\s*(?:x\s*)?puertos?\s+(?:rj45\b|(?:ethernet|gigabit)\b)/g)]
  .filter(m=>!/^\s+(?:poe\b|(?:de\s+)?(?:entrada|uplink)\b)/.test(d.slice(m.index+m[0].length)));
 const totals=new Set(total.map(m=>Number(m[1])));
 const count=counts.size===1?[...counts][0]:null;
 const gigas=outputCounts.filter(m=>/^\s+(?:de\s+)?(?:10\s*\/\s*100\s*\/\s*1000(?:\s*mbps)?|gigabit|1\s*gbps)\b/.test(d.slice(m.index+m[0].length)));
 const tiers=new Set(outputCounts.filter(m=>Number(m[1])===count).map(m=>(m[0].match(/\+{1,2}$/)?.[0].length??0)));
 const totalGigabit=total.filter(m=>/\bgigabit\b/.test(m[0])||/^\s+(?:gigabit|10\s*\/\s*100\s*\/\s*1000|1\s*gbps)\b/.test(d.slice(m.index+m[0].length)));
 return {count,gigabit:count>0&&gigas.some(m=>Number(m[1])===count),tier:count>0&&tiers.size===1?[...tiers][0]:null,
  ethernetGigabit:totals.size===1&&totalGigabit.some(m=>Number(m[1])===[...totals][0]),evidence:[...outputCounts,...exclusions].map(m=>m[0]).join('; '),
  total:totals.size===1?[...totals][0]:null,totalEvidence:total.map(m=>m[0]).join('; ')};
}
const bandwidthNumber=String.raw`\d{1,4}(?:[.,]\d{1,3})?`;
const bandwidthUnit=String.raw`(?:mbps|mbit\s*\/\s*s)`;
const bandwidthQualifier=String.raw`(?:al menos|minimo(?: de)?|mas de|hasta)`;
const inboundRequest=()=>new RegExp(String.raw`\b(?:(?:(?:un|el)\s+)?(?:ancho de banda (?:total )?(?:de entrada|entrante)|entrada\s*:)\s*(?:de\s+|:\s*)?(?:(`+bandwidthQualifier+String.raw`)\s+)?(`+bandwidthNumber+String.raw`)\s*`+bandwidthUnit+String.raw`\b|(?:(`+bandwidthQualifier+String.raw`)\s+)?(`+bandwidthNumber+String.raw`)\s*`+bandwidthUnit+String.raw`\s+(?:de\s+)?(?:entrada|entrantes?|ancho de banda (?:de entrada|entrante))\b)`,'g');
function inboundEvidence(description){
 const d=norm(description).replace(/\s+/g,' ');
 const matches=[...d.matchAll(inboundRequest())];
 const values=new Set(matches.map(m=>Number((m[2]||m[4]).replace(',','.'))));
 const negated=matches.some(m=>/\b(?:sin|no(?: tiene| admite)?|excepto)\s+$/.test(d.slice(0,m.index)));
 return {value:!negated&&values.size===1&&[...values][0]>0?[...values][0]:null,evidence:matches.map(m=>m[0]).join('; ')};
}
const exactLinks=row=>[...new Set(String(row.related_products??'').split(/[,;|]+/).map(ref).filter(Boolean))];
function normalize(row,scope,facets,readLinks=exactLinks) {
 const sku=ref(row.ref??row.name),d=norm(row.description??row.short_description),f={};
 for(const [key,options] of definitions){
   // Product identity is ordered: an accessory that names a camera is still an accessory.
   const hits=options.flatMap(([value,rx])=>{const m=d.match(rx);return m?[fact(value,'description',m[0])]:[]});
   if(key==='kind' && hits.length) f[key]=hits[0]; else if(hits.length===1) f[key]=hits[0];
 }
 // The supplier's own family establishes product identity before description matching.
 const productFamily=norm(row.family);
 const blockedFamily=productFamily==='baterias y pilas'?'battery':productFamily==='repuestos'?'spare':productFamily==='accesorios'&&!['box','mount'].includes(f.kind?.value)?'accessory':null;
 if(blockedFamily)f.kind=fact(blockedFamily,'family',String(row.family));
 const identityProfiles=[
   ['door',/^AJ-DOORPROTECT(?:PLUS)?-[BW]$/],
   ['movement',/^AJ-(?:MOTIONPROTECT(?:PLUS)?|OUTDOORPROTECT)-[BW]$/],
   ['curtain',/^AJ-(?:CURTAINPROTECT|CURTAINOUTDOOR(?:-MINI)?|DUALCURTAINOUTDOOR)-[BW]$/],
   ['glass',/^AJ-GLASSPROTECT-[BW]$/],
   ['water',/^AJ-LEAKSPROTECT-[BW]$/],
   ['fire',/^AJ-FIREPROTECT(?:PLUS|2(?:-[A-Z0-9]+)*)?-[BW]$/],
   ['photo',/^AJ-(?:MOTIONCAM|CURTAINCAM)(?:OUTDOOR)?(?:-HDR)?(?:-PHOD)?-[BW]$/],
   ['combi',/^AJ-COMBIPROTECT-[BW]$/],
   ['panel',/^AJ-HUB(?:2(?:-2G|-4G)?|2PLUS|PLUS|BP(?:-V2)?)?-[BW]$/],
   ['camera',/^AJ-(?:BULLETCAM|TURRETCAM|DOMECAM)-[0-9].*-[BW]$/]
 ];
 for(const [kind,rx] of identityProfiles){
  if(rx.test(sku)&&norm(row.brand).startsWith('ajax')&&!blockedFamily&&!['box','mount','battery','spare','accessory'].includes(f.kind?.value)){
   f.kind=fact(kind,'ref',sku);break;
  }
 }
 // Keypads live in the supplier's Accessory family. Identify the actual product, not
 // a cover, battery, card or another product whose description merely names a keyboard.
 if(productFamily==='accesorios'&&norm(row.brand).startsWith('ajax')&&
    /^AJ-KEYPAD(?:PLUS|COMBI|TOUCHSCREEN|OUTDOOR)?-(?:B|W|GRA)$/.test(sku)&&
    /^(?:ajax )?(?:teclado|keypad)\b/.test(d)){
   f.kind=fact('keypad','ref/description',sku);
   const reader=/\b(?:rfid|desfire|tags?|llaveros?)\b/.test(d);
   if(reader||/^AJ-KEYPAD-[BW]$/.test(sku))f.contactless=fact(reader,'description',reader?'RFID/DESFire/Tag':'código');
   if(/\bsirena (?:incorporada|integrada)\b/.test(d))f.integratedSiren=fact(true,'description','sirena incorporada/integrada');
   if(/\b(?:uso interior|para (?:uso )?interior)\b/.test(d)||/^AJ-KEYPAD(?:PLUS|COMBI|TOUCHSCREEN)?-[BW]$/.test(sku))f.zone=fact('indoor','ref/description',sku);
   if(/^AJ-KEYPADOUTDOOR-/.test(sku))f.zone=fact('outdoor','ref/description',sku);
 }
 if(f.kind?.value==='movement'){
  if(/^AJ-MOTIONPROTECT(?:PLUS)?-[BW]$/.test(sku)){
    f.zone=fact('indoor','ref',sku);
    f.dual=fact(/PLUS-/.test(sku),'ref/description',sku);
  }else if(/^AJ-OUTDOORPROTECT-[BW]$/.test(sku))f.zone=fact('outdoor','ref',sku);
 }
 if(f.kind?.value==='curtain'){
  // Require independent description evidence for the requested form and location.
  if(!/\b(?:detector|sensor)\b/.test(d)||!/\b(?:cortina|curtain(?:protect|outdoor)?)\b/.test(d))delete f.kind;
  else if(/OUTDOOR/.test(sku)&&/\b(?:exterior(?:es)?|outdoor)\b/.test(d))f.zone=fact('outdoor','ref/description',sku);
  else if(/^AJ-CURTAINPROTECT-/.test(sku)&&!/\bexterior(?:es)?\b/.test(d))f.zone=fact('indoor','ref/description',sku);
  if(f.kind?.value==='curtain'&&/\b(?:pir|infrarroj\w*)\b/.test(d)&&/\bmicroondas\b/.test(d))f.dual=fact(true,'description','PIR/infrarrojos + microondas');
 }
 if(f.kind?.value==='panel'&&/^AJ-HUBBP/.test(sku))f.autonomous=fact(true,'ref',sku);
 if(f.kind?.value==='panel'&&/^AJ-HUB(?:2(?:-2G|-4G)?|2PLUS|PLUS)?-[BW]$/.test(sku))f.autonomous=fact(false,'ref',sku);
 if(f.kind?.value==='camera'){
  const shape=/^AJ-(BULLET|TURRET|DOME)CAM/.exec(sku);
  if(shape&&!f.shape)f.shape=fact(({BULLET:'bullet',TURRET:'turret',DOME:'dome'})[shape[1]],'ref',sku);
 }
 if(f.kind?.value==='door'&&/^AJ-DOORPROTECTPLUS-/.test(sku))f.vibration=fact(true,'ref',sku);
 if(f.kind?.value==='door'&&/^AJ-DOORPROTECT-[BW]$/.test(sku))f.vibration=fact(false,'ref',sku);
 for(const [key,rx] of numeric){const m=d.match(rx);if(m) f[key]=fact(Number(m[1]),'description',m[0]);}
 if(/^AJ-/i.test(sku)&&norm(row.brand).startsWith('ajax')&&/-[BW]$/.test(sku)){
   const value=sku.endsWith('-W')?'white':'black';
   if(f.color&&f.color.value!==value) delete f.color;
   else f.color=fact(value,'ref',sku.slice(-2));
 }
 if(f.kind?.value==='disk'&&facets){const info=facets.diskItem(row);if(info.capacity)f.capacityGB=fact(info.capacity,'description',String(row.description));if(info.type)f.diskType=fact(info.type,'description',String(row.description));}
 if(facets){
  const item=facets.item(row);
  if(item.photo&&!blockedFamily&&!['box','mount','battery','spare','accessory'].includes(f.kind?.value))f.kind=fact('photo','ref/description',sku);
  if(['movement','photo','curtain','combi','door','glass','fire','water'].includes(f.kind?.value)){
   if(item.photo)f.photo=fact(true,'ref/description',sku);
   else if(['movement','combi','door','glass','fire','water'].includes(f.kind?.value)||f.kind?.value==='curtain'&&/^AJ-(?:CURTAINPROTECT|CURTAINOUTDOOR|DUALCURTAINOUTDOOR)-/.test(sku))
    f.photo=fact(false,'ref/description',sku);
   if(item.photo&&item.demand)f.photoOnDemand=fact(true,'ref/description','PhOD / foto bajo demanda');
   else if(item.photo&&/^AJ-MOTIONCAM(?:OUTDOOR)?(?:-HDR)?-[BW]$/.test(sku))
    f.photoOnDemand=fact(false,'ref',sku);
   // PhOD by itself is not evidence that a specific arm/disarm scenario works.
   if(item.photo&&/\b(?:foto\w*|imagen(?:es)?)\b[^.;|]{0,40}\b(?:al |por )(?:desarmar|desarmado)\b/.test(d))
    f.photoDisarm=fact(true,'description','foto al desarmar');
   if(item.photo&&/\b(?:foto\w*|imagen(?:es)?)\b[^.;|]{0,40}\b(?:al |por )(?:armar|armado)\b/.test(d))
    f.photoArm=fact(true,'description','foto al armar');
  }
 }
 if(f.kind?.value==='door'){
  const observations=[...d.matchAll(/\b(?:vibracion(?:es)?|impactos?|inclinacion|golpes?)\b/g)].map(m=>!/(?:\bsin|\bno (?:detecta|admite|tiene))\s+(?:(?:sensor|deteccion) de )?$/.test(d.slice(0,m.index)));
  const values=new Set([...(f.vibration?[f.vibration.value]:[]),...observations]);
  if(values.size>1)delete f.vibration;
  else if(values.size===1&&!f.vibration)f.vibration=fact([...values][0],'description','vibración/impacto/inclinación');
 }
 if(['movement','photo','curtain','combi','door','glass','fire','water'].includes(f.kind?.value)){
  f.movement=fact(['movement','photo','curtain','combi'].includes(f.kind.value),'ref/description',sku);
  if(['combi','glass'].includes(f.kind.value))f.glassBreak=fact(true,'ref/description',sku);
  else if(['movement','photo','door','fire','water','curtain'].includes(f.kind.value)&&!(/\brotura (?:de )?(?:cristal|vidrio)/.test(d)))f.glassBreak=fact(false,'ref/description',sku);
 }
 if(['switch','nvr'].includes(f.kind?.value)){
  const proof=poeEvidence(d);
  if(proof.count!==null){
   f.poeOutputs=fact(proof.count,'description',proof.evidence);
   f.poeOutput=fact(proof.count>0,'description',proof.evidence);
   if(proof.gigabit)f.poeGigabit=fact(true,'description','Puertos PoE gigabit documentados');
   if(proof.tier!==null)f.poeTier=fact(proof.tier,'description',proof.evidence);
  }
  const noInput=/\b(?:sin|no admite)\s+(?:entrada\s+poe|puerto\s+poe\+{0,2}\s+(?:de\s+)?entrada)\b/.test(d);
  const input=/\b(?:puerto\s+poe\+{0,2}\s+(?:de\s+)?entrada|poe\+{0,2}\s+in\b|entrada\s+poe\+{0,2}|alimentacion\s+(?:mediante|por)\s+poe\+{0,2})/.test(d);
  if(noInput)f.poeInput=fact(false,'description','sin entrada PoE');
  else if(input)f.poeInput=fact(true,'description','entrada PoE');
  if(proof.total!==null)f.ethernetPorts=fact(proof.total,'description',proof.totalEvidence);
  if(proof.ethernetGigabit)f.ethernetGigabit=fact(true,'description',proof.totalEvidence);
 }
 if(f.kind?.value==='nvr'){
  const bandwidth=inboundEvidence(d);
  if(bandwidth.value!==null)f.inboundMbps=fact(bandwidth.value,'description',bandwidth.evidence);
 }
 if(f.kind?.value==='panel'&&/\b4g\b/.test(d))f.mobile=fact('4g','description','4G');
 else if(f.kind?.value==='panel'&&/\b(?:2g|gprs)\b/.test(d))f.mobile=fact('2g','description','2G/GPRS');
 return Object.freeze({sku,scope,brand:row.brand,pvp:Number(row.pvp),stock:row.stock??'unknown',variant:/^AJ-.*-[BW]$/.test(sku)?sku.slice(0,-2):sku,facts:Object.freeze(f),links:Object.freeze([...new Set(readLinks(row).map(ref).filter(Boolean))])});
}
function compile(rows,scope,facets,policy={}){
 if(!['supplier','explorer'].includes(scope))throw Error('Explicit scope required');
 const index=new Map(),duplicates=new Set();
 for(const r of rows){const p=normalize(r,scope,facets,policy.readLinks);if(!p.sku)continue;if(index.has(p.sku))duplicates.add(p.sku);else index.set(p.sku,p);}
 return Object.freeze({scope,checkRelation:policy.checkRelation??(()=>null),records:Object.freeze([...index.values()].filter(p=>!duplicates.has(p.sku))),get:r=>duplicates.has(ref(r))?null:index.get(ref(r))??null,duplicates:Object.freeze([...duplicates])});
}
const read=(p,key)=>key==='sku'?fact(p.sku,'ref',p.sku):p.facts[key];
function meets(p,c){
 const f=read(p,c.field);if(!f)return {state:'unknown',...c};
 const ok=c.op==='eq'?f.value===c.value:c.op==='neq'?f.value!==c.value:c.op==='gte'?typeof f.value==='number'&&f.value>=c.value:c.op==='lte'?typeof f.value==='number'&&f.value<=c.value:c.op==='gt'?typeof f.value==='number'&&f.value>c.value:c.op==='oneOf'?c.value.includes(f.value):false;
 return {state:ok?'pass':'reject',...c,proof:f};
}
function solve(cat,request){
 if(!Number.isInteger(request.qty)||request.qty<1||request.qty>99)return {state:'question',reason:'cantidad'};
 let unknown=[],accepted=[];
 for(const p of cat.records){
   if(request.ref&&p.sku!==ref(request.ref))continue;
   if(!Number.isFinite(p.pvp)||p.pvp<=0||p.stock==='unavailable')continue;
   const results=(request.constraints??[]).map(c=>meets(p,c));
   if(results.some(r=>r.state==='reject'))continue;
   const candidate={product:p,proof:results};
   (results.some(r=>r.state==='unknown')?unknown:accepted).push(candidate);
 }
 accepted.sort((a,b)=>(stockRank[a.product.stock]??2)-(stockRank[b.product.stock]??2)||a.product.sku.localeCompare(b.product.sku));
 let choice=null;
 if(request.ref&&accepted.length===1)choice=accepted[0];
 else if(accepted.length===1&&!unknown.length)choice=accepted[0];
 else if(accepted.length>1&&!unknown.length&&new Set(accepted.map(a=>a.product.variant)).size===1){
   const bestStock=stockRank[accepted[0].product.stock];
   const sameStock=accepted.filter(a=>stockRank[a.product.stock]===bestStock);
   choice=sameStock.find(a=>a.product.facts.color?.value==='white')??(sameStock.length===1?sameStock[0]:null);
 }
 return {state:choice?'selected':accepted.length||unknown.length?'question':'no-match',choice,accepted,unknown,qty:request.qty};
}
function accessories(cat,cameraRef,role){
 const parent=cat.get(cameraRef);if(!parent||parent.facts.kind?.value!=='camera')return {accepted:[],unresolved:['camera'],conflicts:[]};
 const accepted=[],unresolved=[],conflicts=[];
 for(const sku of parent.links){
   const p=cat.get(sku);if(!p){unresolved.push(sku);continue;}
   const kind=p.facts.kind?.value;
   if(!kind){unresolved.push(sku);continue;}
   if(!['box','mount'].includes(kind)||(role!=='either'&&role!==kind))continue;
   // Model-specific knowledge is an injected policy, not part of the generic link traversal.
   const conflict=cat.checkRelation(parent,p);
   if(conflict){conflicts.push({sku,source:parent.sku,reason:conflict});continue;}
   if(!Number.isFinite(p.pvp)||p.pvp<=0){unresolved.push(sku);continue;}
   accepted.push({product:p,status:p.stock==='unavailable'?'unavailable':'candidate',proof:{field:'related_products',source:parent.sku,target:sku,scope:cat.scope}});
 }
 return {accepted,unresolved,conflicts};
}
function basket(cat,groups){
 if(cat.scope!=='supplier')throw Error('Quoting requires the supplier scope');
 return groups.map(g=>{
  const selected=cat.get(g.camera);
  if(!selected||!Number.isInteger(g.qty)||g.qty<1||g.qty>99||selected.facts.kind?.value!=='camera'||selected.stock==='unavailable'||!Number.isFinite(selected.pvp)||selected.pvp<=0)return {id:g.id,state:'review'};
  const a=accessories(cat,g.camera,g.role??'either');
  const chosen=a.accepted.find(x=>x.product.sku===ref(g.accessory)&&x.status==='candidate');
  return {id:g.id,state:chosen?'ready':'review',qty:g.qty,camera:selected.sku,accessory:chosen?.product.sku??null,options:a.accepted.map(x=>x.product.sku),conflicts:a.conflicts,total:chosen?g.qty*(Math.round(selected.pvp*100)+Math.round(chosen.product.pvp*100))/100:null};
 });
}
const api={compile,normalize,solve,accessories,basket,poeEvidence,inboundRequest,inboundEvidence};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else globalThis.ajaxKnowledge=api;

})();
