(function(){
'use strict';
const K=typeof module!=='undefined'&&module.exports?require('./asistente-conocimiento.js'):globalThis.ajaxKnowledge;
function createEngine(rows,ajaxFacetas){
const fold=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
const e=(field,value)=>({field,op:'eq',value});
const byId=new Map(rows.map(r=>[r.ref,r]));
const policy={checkRelation(parent,product){
 const a=parent.sku,b=product.sku;
 if(product.facts.kind?.value==='mount'&&/^AJ-MOUNTCAM-[AB][12]-[BW]$/.test(b)&&(/^AJ-BULLETCAM-(?:5|8)-HLVF-[BW]$/.test(a)||/-HLVF(?:-|$)/.test(a)&&/^AJ-MOUNTCAM-[AB]1-/.test(b)))return 'Relación de CSV en conflicto con validación de modelo HLVF';
 return null;
}};
const cat=K.compile(rows,'supplier',ajaxFacetas,policy);
const numbers={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
// Language adapter maps an omitted connector to the same typed intent. It does not decide the SKU.
const detectorConcepts=['movimiento','apertura','puertas?','ventanas?','cortinas?','humo','calor','inundaci[oó]n','cristal(?:es)?','interior(?:es)?','exterior(?:es)?'];
const omittedConnector=new RegExp(String.raw`\b(detector(?:es)?|sensor(?:es)?)\s+(`+detectorConcepts.join('|')+String.raw`)\b`,'gi');
function normalizeText(text){
 return text.replace(/\b(un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(teras?|terabytes?|gigas?|gigabytes?|megap[ií]xeles?|mpx?|canales?)\b/gi,(_,w,u)=>numbers[fold(w)]+' '+u)
 .replace(/\b(detector(?:es)?|sensor(?:es)?)\s+(?:de\s+)?agua(?=\s*(?:[,;.!?]|$|\by\b|\bblanc[oa]s?\b|\bnegr[oa]s?\b|\bajax\b))/gi,'$1 de inundacion')
 .replace(/\b(un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d{1,2})\s+cortinas?(?=\s+(?:para |de )?(?:fuera|dentro|exterior(?:es)?|interior(?:es)?)\b)/gi,'$1 detectores de cortina')
 .replace(/\b((?:detector(?:es)?|sensor(?:es)?)\s+(?:de |tipo )?cortina)\s+(?:para |de )?(fuera|dentro)\b/gi,(_,head,zone)=>head+' '+(fold(zone)==='fuera'?'exterior':'interior'))
 .replace(omittedConnector,'$1 de $2')
 .replace(/\b(?:foto\s*sensor(?:es)?|sensor(?:es)?\s+foto|detector(?:es)?\s+foto)\b/gi,(match,offset,whole)=>{
  const tail=fold(whole.slice(offset+match.length).split(/[,;.!?]|\s+y\s+/i)[0]);
  return /\b(?:fotocelulas?|barreras?|crepuscular|luz ambiente|hikvision|safire|dahua|hiwatch|x-security|uniview|ezviz|reyee)\b/.test(tail)?match:'detectores con foto';
 })
 .replace(/\b(detector(?:es)?|sensor(?:es)?)(?:\s+(?:de )?movimiento)?(?:\s+con foto)?\s+(?:con\s+)?(?:(?:bajo|a)\s+)?deman(?:da|a)\b/gi,'$1 con foto bajo demanda')
 .replace(/\b(foto(?:s)?|imagen(?:es)?)\s+(?:(?:bajo|a)\s+)?deman(?:da|a)\b/gi,'$1 bajo demanda')
 .replace(/\b(teclados?)\s+con\s+(\d{1,2}|un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(llaveros?|tags?|tarjetas?)(?!\s+(?:micro\s*)?sd\b)\b/gi,(_,head,q,type)=>head+' con lector RFID; '+q+(/tarjet/i.test(type)?' tarjetas de proximidad Ajax':' llaveros de proximidad Ajax'))
 .replace(/\b(teclados?)\s+con\s+sirena\s+(?:integrada|incorporada)\b/gi,'$1 con avisador integrado')
 .replace(/\b(teclados?)\s+con\s+tarjetas?\s+(?!micro\s*sd\b|sd\b)(?=(?:y|de|rfid|sin|blanc|negr|interior|exterior)\b)/gi,'$1 con lector RFID ')
 .replace(/\b(teclados?)\s+con\s+tarjetas?(?=\s*(?:[,;.!?]|$))/gi,'$1 con lector RFID')
 .replace(/\bsolo(?: fotos?)? cuando salta la alarma\b/gi,'sin foto bajo demanda');
}
const motionHead=/^(?:(?:detector(?:es)?|sensor(?:es)?)\s+(?:de\s+)?movimiento|volumetricos?)(?:\s|$)/;
function movementIntent(part){
 const t=fold(part.term);
 if(!motionHead.test(t)&&part.kind!=='movimiento')return null;
 // The basic PIR intent is a different product from a photo, curtain or glass sensor.
 // Existing specialised interpretation remains responsible for those explicit variants.
 if(/\b(?:foto(?:s|sensor(?:es)?)?|phod|camara|cristal|vidrio|cortina|fibra|cablead[oa]s?|dahua|hikvision|safire|uniview|ezviz)\b/.test(t)&&!/\bsin (?:camara|fotos?)\b/.test(t))return null;
 if(!/^(?:(?:detector(?:es)?|sensor(?:es)?) (?:de )?(?:movimiento|interior(?:es)?|exterior(?:es)?)|volumetricos?)(?: (?:de|para|con|sin|camara|fotos?|el|la|ajax|dentro|fuera|interior(?:es)?|exterior(?:es)?|doble|tecnologia|blanc[oa]s?|negr[oa]s?))*$/.test(t))return null;
 const constraints=[e('kind','movement')];
 if(/\b(?:dentro|interior(?:es)?)\b/.test(t))constraints.push(e('zone','indoor'));
 if(/\b(?:fuera|exterior(?:es)?)\b/.test(t))constraints.push(e('zone','outdoor'));
 if(/\bdoble tecnologia\b/.test(t))constraints.push(e('dual',true));
 return constraints;
}

function annotate(p,source){
 if(!Number.isInteger(p.qty)||p.qty<1||p.scope)return p;
 const t=fold(p.term);let constraints=[],full=false;
 // A relational phrase cannot turn the requested accessory into the detector it is for.
 // Keep the user's requested head product and request the selected parent model if necessary.
 const accessoryHead=/^(pilas?|baterias?|soportes?|lentes?|carcasas?|repuestos?|fuentes?|adaptadores?)\b/.exec(t);
 if(accessoryHead&&['movimiento','foto','apertura','combi-alarma','humo','cortina','cristal','inundacion','detector-ambiguo'].includes(p.kind)){
   return {...p,kind:'accesorio-pendiente',title:'Accesorio por concretar',choices:[],recommend:false,pending:'Indica la referencia del detector para comprobar qué '+accessoryHead[1]+' admite. No se añade el detector.',semanticNote:'Motor común: el producto solicitado es un accesorio.'};
 }

 if(accessoryHead&&/^pilas?$|^baterias?$/.test(accessoryHead[1])&&p.kind==='general'){
   const choices=(p.choices??[]).filter(r=>cat.get(r.ref)?.facts.kind?.value==='battery');
   return {...p,title:'Pilas y baterías',choices,recommend:choices.length===1,pending:choices.length?'':'Indica el tipo o referencia de la pila.',semanticNote:'Motor común: familia de pilas y baterías comprobada.'};
 }
 // A typed intent (product kind and features) is absolute; existing parser still understands mixed clauses.
 // For selections with unhandled qualifiers, retain the old set instead of making broader claims.
 // Explicit credential units are not microSD cards or ten-unit packs.
 if(/^(?:llaveros?|tags?|tarjetas?) de proximidad ajax\b/.test(t)){
  const tag=/^(?:llaveros?|tags?)/.test(t);
  const choices=source.filter(r=>(tag?/^AJ-TAG-[BW]$/:/^AJ-PASS-[BW]$/).test(r.ref)&&r.stock!=='unavailable'&&Number.isFinite(r.pvp)&&r.pvp>0).sort((a,b)=>Number(!/-W$/.test(a.ref))-Number(!/-W$/.test(b.ref)));
  return {...p,kind:'credencial-alarma',title:tag?'Llaveros Tag Ajax':'Tarjetas Pass Ajax',choices,recommend:choices.length>0,approximate:false,pending:choices.length?'':'No hay unidades individuales verificadas; no se añade un pack automáticamente.'};
 }
 const keypad=/^(?:teclados?\b|key\s*pad(?:\s*(?:plus|combi|touchscreen|outdoor))?\b)/.test(t);
 if(keypad){
  const requirements=[e('kind','keypad')];
  const model=/\bkey\s*pad\s*(plus|combi|touchscreen|outdoor)\b/.exec(t)?.[1];
  const brandConflict=/\b(?:hikvision|dahua|safire|uniview|ezviz|nivi[a-z]+)\b/.test(t);
  const wantsReader=/\b(?:rfid|desfire|tags?|llaveros?|tarjetas?|lector)\b/.test(t)&&!/\bsin\s+(?:lector|rfid|tags?|llaveros?|tarjetas?)\b/.test(t);
  const noReader=/\bsin\s+(?:lector|rfid|tags?|llaveros?|tarjetas?)\b/.test(t);
  const wantsSiren=/\b(?:avisador integrado|sirena (?:incorporada|integrada))\b/.test(t);
  if(!brandConflict&&(wantsReader||noReader||wantsSiren||model)){
   if(wantsReader||noReader)requirements.push(e('contactless',!noReader));
   if(wantsSiren)requirements.push(e('integratedSiren',true));
   if(/\b(?:exterior|outdoor)\b/.test(t))requirements.push(e('zone','outdoor'));
   else if(/\binterior\b/.test(t))requirements.push(e('zone','indoor'));
   if(/\bnegr[oa]s?\b/.test(t)&&!/\bsin (?:color )?negr[oa]s?\b/.test(t))requirements.push(e('color','black'));
   if(/\bblanc[oa]s?\b/.test(t)&&!/\bsin (?:color )?blanc[oa]s?\b/.test(t))requirements.push(e('color','white'));
   const rows=source.filter(r=>!model||new RegExp('^AJ-KEYPAD'+model.toUpperCase()+'-(?:W|B|GRA)$').test(r.ref));
   const byRef=new Map(rows.map(r=>[r.ref,r]));
   const result=K.solve(K.compile(rows,'supplier',ajaxFacetas,policy),{qty:p.qty,constraints:requirements});
   const choices=result.accepted.map(x=>byRef.get(x.product.sku)).filter(Boolean);
   // Ordinary indoor keypad with reader first, no extra siren or display unless requested.
   const score=r=>/^AJ-KEYPADPLUS-[BW]$/.test(r.ref)?0:/^AJ-KEYPADCOMBI-[BW]$/.test(r.ref)?1:/^AJ-KEYPADTOUCHSCREEN-[BW]$/.test(r.ref)?2:3;
   const stockRank={available:0,low:1,unknown:2,unavailable:3};
   choices.sort((a,b)=>score(a)-score(b)||(stockRank[a.stock]??2)-(stockRank[b.stock]??2)||Number(!/-W$/.test(a.ref))-Number(!/-W$/.test(b.ref))||a.ref.localeCompare(b.ref));
   return {...p,kind:'teclado-alarma',title:wantsSiren?'Teclado con sirena integrada':wantsReader?'Teclado con lector de llaveros / RFID':'Teclado de alarma',choices,recommend:choices.length>0,approximate:false,pending:choices.length?'':'No hay una referencia de teclado con esas funciones en el catálogo filtrado.',semanticNote:'Motor común: tipo de teclado y funciones comprobados en catálogo.'};
  }
 }
 const motion=movementIntent(p);
 if(motion){constraints=motion;full=true;p={...p,kind:'movimiento',title:'Detector de movimiento',recommend:true};}
 else if(p.kind==='apertura'&&/^(?:detector(?:es)?|sensor(?:es)?|contacto(?:s)? magnetico(?:s)?)\s*(?:(?:de|para)\s+)?(?:las?\s+)?(?:apertura|puertas?|ventanas?)?(?:\s+con (?:vibracion|golpes?|impactos?|inclinacion))?(?:\s+(?:ajax|blanc[oa]s?|negr[oa]s?))*$/.test(t)){
  constraints=[e('kind','door')];if(/\b(vibracion|golpes?|impactos?|inclinacion)\b/.test(t))constraints.push(e('vibration',true));full=true;
 } else if(p.kind==='central'&&/^central(?: de alarma)?(?: ajax)? 4g(?: (?:blanc[oa]|negr[oa]|ajax))*$/.test(t)){
  constraints=[e('kind','panel'),e('mobile','4g'),e('autonomous',false)];full=true;
 } else if(p.kind==='cortina'&&/^(?:detector(?:es)?|sensor(?:es)?) (?:de |tipo )?cortina(?: (?:para|de|exterior(?:es)?|interior(?:es)?|fuera|dentro|outdoor|indoor|sin|camara|foto(?:s)?|ajax|blanc[oa]s?|negr[oa]s?|doble|tecnologia))*$/.test(t)){
  constraints=[e('kind','curtain')];full=true;
  const outside=/\b(?:fuera|exterior(?:es)?|outdoor)\b/.test(t),inside=/\b(?:dentro|interior(?:es)?|indoor)\b/.test(t);
  if(outside&&inside)return {...p,choices:[],recommend:false,pending:'¿Detector de cortina de interior o de exterior?'};
  if(outside)constraints.push(e('zone','outdoor'));
  if(inside)constraints.push(e('zone','indoor'));
  if(/\bdoble tecnologia\b/.test(t)){
   // The two directions of DualCurtain are not two detection technologies.
   if(/\bsin doble tecnologia\b/.test(t))return {...p,choices:[],recommend:false,pending:'No tengo confirmada una alternativa de cortina sin doble tecnología. Indica el modelo.'};
   constraints.push(e('dual',true));
  }
  p={...p,recommend:true};
 } else if(p.kind==='disco'){
  const s=ajaxFacetas.storage(t);
  if(s.capacity&&s.hdd!==s.ssd){constraints=[e('kind','disk'),e('capacityGB',s.capacity),e('diskType',s.hdd?'hdd':'ssd')];}
 } else if(p.kind==='camara'){
  constraints=[e('kind','camera')];
  const mp=t.match(/\b(\d+)\s*(?:mpx?|megapixeles?)\b/);if(mp)constraints.push(e('mp',Number(mp[1])));
  const bullet=/\b(?:bullet|bulletcam)s?\b/.test(t),turret=/\b(?:turret|turretcam)s?\b/.test(t),dome=/\b(?:domos?|domecam)s?\b/.test(t);
  // El parser conserva las alternativas de forma; no se reduce «bullet o domo» a bullet.
  if(bullet&&!turret&&!dome)constraints.push(e('shape','bullet'));
  else if(turret&&!bullet&&!dome)constraints.push(e('shape','turret'));
  else if(/\bdomecam\b/.test(t)&&!bullet&&!turret)constraints.push(e('shape','dome'));
  // "domo" can legitimately show turret alternatives; no hard shape imposed.
  if(/\bvarifocal\b/.test(t))constraints.push(e('lens','varifocal'));
 }
 if(p.kind==='foto'){
   const needed=ajaxFacetas.request(t);
   const photoMatches=(p.choices??[]).filter(r=>{
    const f=ajaxFacetas.item(r),k=cat.get(r.ref)?.facts.kind?.value;
    return f.detector&&f.photo&&!['battery','accessory','spare','panel','box','mount'].includes(k)&&ajaxFacetas.satisfies(f,needed);
   });
   // Curtain cameras are specialised: rank ordinary volumetric photo detectors first unless asked.
   if(!needed.curtain)photoMatches.sort((a,b)=>Number(ajaxFacetas.item(a).curtain)-Number(ajaxFacetas.item(b).curtain));
   return {...p,choices:photoMatches,pending:photoMatches.length?'':p.pending||'No hay un detector con esas prestaciones confirmadas.'};
 }
 if(!constraints.length)return p;
 const negativeColor=/\b(?:sin|no|excepto|menos)\s+(?:color\s+)?(blanc[oa]s?|negr[oa]s?)\b/.exec(t);
 if(full&&negativeColor)constraints.push(e('color',negativeColor[1].startsWith('blanc')?'black':'white'));
 else if(!/\b(?:sin|no|excepto|menos|luz)\s+(?:color\s+)?(?:blanc[oa]s?|negr[oa]s?)\b/.test(t)){
  if(/\bblanc[oa]s?\b/.test(t)||/\b(?:bulletcam|turretcam|domecam) w\b/.test(t))constraints.push(e('color','white'));
  if(/\bnegr[oa]s?\b/.test(t)||/\b(?:bulletcam|turretcam|domecam) b\b/.test(t))constraints.push(e('color','black'));
 }
 const previous=p.choices??[];
 // Do not widen a qualified result: the old parser retains brand, technology, model, lens, etc.
 let candidates=full?source.filter(r=>/^AJ-/i.test(r.ref)&&/^ajax/i.test(r.brand)):previous;
 if(!candidates.length)return p;
 const local=K.compile(candidates,'supplier',ajaxFacetas,policy);
 const outcome=K.solve(local,{qty:p.qty,constraints});
 const accepted=outcome.accepted??[],unknown=outcome.unknown??[];
 if(!accepted.length)return full?{...p,choices:[],recommend:false,pending:'No hay una coincidencia verificada para esos requisitos.',semanticNote:'Motor común: no sustituye un detector por otro producto.'}:p;
 let matches=accepted.map(x=>byId.get(x.product.sku)).filter(Boolean);
 const oldByRef=new Map(previous.map(x=>[x.ref,x]));
 matches=matches.map(r=>oldByRef.get(r.ref)||({...r,label:r.description.split(' · ')[0],match:'Identidad y requisitos comprobados en catálogo'}));
 // For the 4G central choose a standard Hub 2 before optional upgrades, never autonomous by default.
 if(full&&p.kind==='central')matches.sort((a,b)=>Number(!/^AJ-HUB2-4G-[BW]$/.test(a.ref))-Number(!/^AJ-HUB2-4G-[BW]$/.test(b.ref))||Number(!/-W$/.test(a.ref))-Number(!/-W$/.test(b.ref)));
 // Maintain established ranking for known picks; only change when explicit typed requirements reject them.
 else if(full&&p.kind==='apertura'&&constraints.every(c=>c.field!=='vibration'))matches.sort((a,b)=>Number(/DOORPROTECTPLUS/.test(a.ref))-Number(/DOORPROTECTPLUS/.test(b.ref))||Number(!/-W$/.test(a.ref))-Number(!/-W$/.test(b.ref))||a.ref.localeCompare(b.ref));
 else if(full&&p.kind==='cortina'){
  // Prefer standard single-curtain product when zone specified; dual and mini variants remain options.
  const rank=r=>/^AJ-(?:CURTAINPROTECT|CURTAINOUTDOOR)-[BW]$/.test(r.ref)?0:/^AJ-CURTAINOUTDOOR-MINI-/.test(r.ref)?1:2;
  const stockRank={available:0,low:1,unknown:2,unavailable:3};
  matches.sort((a,b)=>rank(a)-rank(b)||(stockRank[a.stock]??2)-(stockRank[b.stock]??2)||Number(!/-W$/.test(a.ref))-Number(!/-W$/.test(b.ref))||a.ref.localeCompare(b.ref));
  if(!constraints.some(c=>c.field==='zone')&&new Set(matches.map(r=>cat.get(r.ref)?.facts.zone?.value).filter(Boolean)).size>1)p={...p,recommend:false};
 }
 else if(motion)matches.sort((a,b)=>Number(!/^AJ-MOTIONPROTECT-[BW]$/.test(a.ref))-Number(!/^AJ-MOTIONPROTECT-[BW]$/.test(b.ref))||Number(!/-W$/.test(a.ref))-Number(!/-W$/.test(b.ref))||a.ref.localeCompare(b.ref));
 else matches.sort((a,b)=>(previous.findIndex(x=>x.ref===a.ref)+10000)%10000-(previous.findIndex(x=>x.ref===b.ref)+10000)%10000||Number(!/-W$/.test(a.ref))-Number(!/-W$/.test(b.ref)));
 // Do not hide a candidate with unknown attributes: keep explicit review, preserving the original candidates.
 if(!full&&unknown.length)return {...p,semanticNote:'Motor común: algunos atributos del catálogo necesitan comprobarse.'};
 return {...p,choices:matches,recommend:p.recommend!==false,pending:'',semanticNote:'Motor común: '+constraints.map(c=>({kind:'familia',mp:'resolución',shape:'formato',lens:'lente',capacityGB:'capacidad',diskType:'tipo',mobile:'comunicación',autonomous:'alimentación',vibration:'vibración',zone:'ubicación',dual:'doble tecnología',color:'color'})[c.field]||c.field).join(' · ')+' verificados'};
}

// Short corrections change attributes of the selected line, not the whole order.
// Recognise the desired *change* before resolving it against the same catalogue.
function refineDetector(previous,answer,selected){
 const prior=fold(previous.term),a=fold(answer).replace(/^(?:mejor|queria|que sea|que sean|ponme|pon|cambialo a|cambialos a|corrige a)\s+/,'').replace(/[.!?]+$/,'').trim();
 if(previous.kind==='humo'&&/^(?:(?:con |de )?(?:pilas? |baterias? )?)?(?:reemplazables?|intercambiables?|cambiables?|recambiables?|sustituibles?|selladas?|integradas?|no (?:reemplazables?|cambiables?)|rb|sb|(?:a )?(?:230|240) v|red electrica|ac)$/.test(a)){
  const base=prior.replace(/\b(?:con |de )?(?:pilas? |baterias? )?(?:no )?(?:reemplazables?|intercambiables?|cambiables?|recambiables?|sustituibles?|selladas?|integradas?|rb|sb)\b|\b(?:a )?(?:230|240) v\b|\b(?:red electrica|corriente alterna|ac)\b/g,' ').replace(/\s+/g,' ').trim();
  const power=/\b(?:selladas?|integradas?|no (?:reemplazables?|cambiables?)|sb)\b/.test(a)?'bateria sellada':/\b(?:(?:230|240) v|red electrica|ac)\b/.test(a)?'red electrica':'pilas reemplazables';
  return {text:base+' '+power};
 }
 const demands=/\b(?:phod|(?:(?:bajo|a) )?deman(?:da|a)|a peticion|cuando (?:yo )?quiera|cuando (?:se lo|lo) pida)\b/;
 const noDemand=/\b(?:sin|no(?: quiero)?) (?:foto(?:s)? )?(?:phod|(?:bajo |a )?deman(?:da|a)|a peticion)\b|\bsolo(?: fotos?)? (?:cuando|si) (?:salta|salte|se dispara|se dispare) la alarma\b/;
 const noPhoto=/\b(?:sin|no(?: quiero)?) (?:foto(?:s)?|camara)\b(?!\s+(?:bajo|a) demanda)/;
 const noVibration=/\b(?:sin|no) (?:vibracion|golpes?|impactos?|inclinacion)\b/;
 const noDual=/\b(?:sin|no) doble tecnologia\b/;
 const features=[
  ['demand',noDemand],['noPhoto',noPhoto],['demand',demands],['photo',/\b(?:con )?(?:foto(?:s)?|camara|fotodetector(?:es)?)\b/],
  ['zone',/\b(?:interior(?:es)?|exterior(?:es)?|dentro|fuera|outdoor|indoor|intemperie)\b/],
  ['color',/\b(?:blanc[oa]s?|negr[oa]s?)\b/],['vibration',noVibration],['vibration',/\b(?:vibracion|golpes?|impactos?|inclinacion)\b/],
  ['dual',noDual],['dual',/\bdoble tecnologia\b/],['glass',/\brotura (?:de )?(?:cristal(?:es)?|vidrio(?:s)?)\b/],
  ['hdr',/\bhdr\b/]
 ];
 let remaining=a,seen=new Set();
 for(const [key,rx] of features){if(rx.test(remaining)){seen.add(key);remaining=remaining.replace(new RegExp(rx.source,'g'),' ');}}
 remaining=remaining.replace(/\b(?:de|del|con|para|el|la|los|las|y|en|color|que|sea|sean|quiero|me|pero)\b/g,'').trim();
 if(!seen.size||remaining)return null; // A complete rewrite is delegated to the normal interpreter.
 const p=ajaxFacetas.request(prior), picked=selected?ajaxFacetas.item(selected):null;
 const outside=/\b(?:exterior(?:es)?|fuera|outdoor|intemperie)\b/.test(a),inside=/\b(?:interior(?:es)?|dentro|indoor)\b/.test(a);
 const white= /\bblanc[oa]s?\b/.test(a),black=/\bnegr[oa]s?\b/.test(a);
 if(outside&&inside||white&&black)return {error:'¿Qué ubicación o color prefieres para esta partida?'};
 const photoChange=seen.has('demand')||seen.has('photo')||seen.has('noPhoto')||seen.has('hdr');
 if(photoChange&&!['foto','movimiento','cortina','detector-ambiguo'].includes(previous.kind))return {error:'¿Quieres sustituir este detector por uno con cámara? Escribe «detector con foto bajo demanda» para cambiar su función.'};
 if(noPhoto.test(a)&&(demands.test(a)||seen.has('hdr')))return {error:'¿Quieres un detector sin cámara o uno con fotos a petición?'};
 if(noDemand.test(a)&&demands.test(a.replace(noDemand,' ')))return {error:'¿Quieres fotos a petición o solo al saltar la alarma?'};
 const isMotion=['movimiento','foto','combi-alarma','detector-ambiguo'].includes(previous.kind);
 if(seen.has('glass')&&!isMotion)return {error:'¿Quieres un detector de rotura de cristal o uno combinado con movimiento?'};
 if(seen.has('vibration')&&previous.kind!=='apertura')return {error:'¿Te refieres a un detector de apertura con vibración o a otro detector?'};
 if(seen.has('dual')&&!isMotion)return {error:'¿Te refieres a un volumétrico de doble tecnología?'};
 const inferZone=['foto','movimiento','cortina'].includes(previous.kind);
 const priorColour=prior.match(/\b(blanc[oa]s?|negr[oa]s?)\b/)?.[0],priorZone=p.outside?'exterior':p.inside?'interior':inferZone&&picked?.outside?'exterior':inferZone&&picked?.inside?'interior':'';
 const zone=outside?'exterior':inside?'interior':priorZone;
 const color=white?'blanco':black?'negro':priorColour||(/-[BW]$/.test(selected?.ref||'')?(selected.ref.endsWith('-W')?'blanco':'negro'):'');
 const wired=/\b(?:fibra|cablead\w*)\b/.test(prior)?'fibra':'';
 const brand=previous.brand||(/\bajax\b/.test(prior)?'ajax':'');
 const motionPhoto=(previous.kind==='foto'||p.photo||picked?.photo||photoChange)&&!noPhoto.test(a);
 const curtain=previous.kind==='cortina'||p.curtain||picked?.curtain;
 const dual=seen.has('dual')?!noDual.test(a):/\bdoble tecnologia\b/.test(prior)||/MOTIONPROTECTPLUS/.test(selected?.ref||'');
 const glass=seen.has('glass')||previous.kind==='combi-alarma';
 if((motionPhoto&&(dual||glass))||(dual&&glass))return {error:'No tengo confirmada esa combinación en un solo detector. ¿Qué función necesitas conservar?'};
 let base;
 if(photoChange||previous.kind==='foto'||seen.has('glass')||seen.has('dual')||seen.has('vibration')){
  if(motionPhoto){
   const demand=seen.has('demand')?!noDemand.test(a):p.demand||(/-PHOD(?:-|$)/.test(selected?.ref||'')&&!p.noDemand);
   const alarmOnly=seen.has('demand')?noDemand.test(a):p.noDemand;
   base=(curtain?'detector de cortina con foto':previous.kind==='movimiento'||/^AJ-MOTIONCAM/i.test(selected?.ref||'')?'motioncam con foto':'detector con foto')+(demand?' bajo demanda':alarmOnly?' sin foto bajo demanda':'');
   if(seen.has('hdr')||/\bhdr\b/.test(prior))base+=' hdr';
  } else if(curtain)base='detector de cortina sin camara';
  else if(previous.kind==='apertura'){
   const vibration=seen.has('vibration')?!noVibration.test(a):/\b(vibracion|golpes?|impactos?|inclinacion)\b/.test(prior)||/DOORPROTECTPLUS/.test(selected?.ref||'');
   base='detector de '+(/\bventana/.test(prior)?'ventana':'puerta')+(vibration?' con vibracion':'');
  } else base='detector de movimiento'+(dual?' doble tecnologia':'')+(glass?' con rotura de cristal':'')+(noPhoto.test(a)?' sin camara':'');
 } else {
  // Attribute-only correction preserves the original product function and qualifiers.
  base=prior.replace(/\b(?:interior(?:es)?|exterior(?:es)?|dentro|fuera|outdoor|indoor|intemperie|blanc[oa]s?|negr[oa]s?)\b/g,'').replace(/\b(?:color|para|de)\s*$/,'').trim();
 }
 if(!base)return null;
 const query=[base,zone,color,wired&&!/\bfibra\b/.test(base)?wired:'',brand&&!base.includes(brand)?brand:''].filter(Boolean).join(' ');
 return {text:query,checks:{photo:motionPhoto&&photoChange,demand:seen.has('demand')&&!noDemand.test(a),noDemand:seen.has('demand')&&noDemand.test(a),noPhoto:noPhoto.test(a),noVibration:seen.has('vibration')&&noVibration.test(a),outside,inside,white:color.startsWith('blanc'),black:color.startsWith('negr')}};
}
function verifyCorrection(part,change) {
 if(!change?.checks)return part;
 const c=change.checks;
 const choices=part.choices.filter(row=>{
  const f=ajaxFacetas.item(row);
  return (!c.photo||f.photo)&&(!c.demand||f.demand)&&(!c.noDemand||f.photo&&!f.demand)&&(!c.noPhoto||!f.photo)&&(!c.noVibration||cat.get(row.ref)?.facts.vibration?.value===false)&&(!c.outside||f.outside)&&(!c.inside||f.inside)&&(!c.white||cat.get(row.ref)?.facts.color?.value==='white')&&(!c.black||cat.get(row.ref)?.facts.color?.value==='black');
 });
 return {...part,choices,pending:choices.length?'':'No hay una referencia que cumpla el cambio y las condiciones conservadas.'};
}
// Cross-product constraint: the original 2G Hub does not support KeyPad Plus/Combi.
// Never change an explicitly requested Hub. For an unspecified 2G central, present Hub 2.
const originalHub=r=>/^AJ-HUB-[BW]$/.test(r?.ref??'');
const newerKeypad=r=>/^AJ-KEYPAD(?:PLUS|COMBI|TOUCHSCREEN|OUTDOOR)-(?:B|W|GRA)$/.test(r?.ref??'');
function resolveBasket(parts){
 const keypads=parts.filter(p=>p.kind==='teclado-alarma'&&p.choices.length&&p.choices.every(newerKeypad));
 const panels=parts.filter(p=>p.kind==='central');
 if(!keypads.length||panels.length!==1)return parts;
 const p=panels[0],t=fold(p.term);
 // Generic 2G request, without a model: select verified Hub 2 in the requested colour.
 if(!/\b(?:2g|gprs)\b/.test(t)||/\bhub\b/.test(t))return parts;
 const options=p.choices.filter(r=>/^AJ-HUB2(?:-2G)?-[BW]$/.test(r.ref));
 return parts.map(x=>x===p?{...x,choices:options,recommend:options.length>0,approximate:false,pending:options.length?'':'No hay Hub 2 2G compatible en el catálogo filtrado.',semanticNote:'Hub 2: necesario para el lector de llaveros.'}:x);
}
function keypadConflict(lines){
 return lines.some(originalHub)&&lines.some(newerKeypad)?'El Hub original 2G no admite este teclado con lector. Elige Hub 2 compatible.':'';
}
return {normalizeText,annotate,refineDetector,verifyCorrection,resolveBasket,keypadConflict,cat};
}
const api={createEngine};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else globalThis.ajaxAssistantEngine=api;
})();
