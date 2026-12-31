(function(){
'use strict';
const K=typeof module!=='undefined'&&module.exports?require('./asistente-conocimiento.js'):globalThis.ajaxKnowledge;
// Network constraints apply to a device role, not every mention of PoE.
// A request for powered output is distinct from a request about its upstream feed.
function inboundIntent(term){
 const t=String(term??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
 const matches=[...t.matchAll(K.inboundRequest())];
 let conflict=false;const requirements=[],phrases=[];
 for(const m of matches){
  const qualifier=m[1]||m[3]||'',value=Number((m[2]||m[4]).replace(',','.'));
  if(!value||/\b(?:sin|no quiero|no necesito|no hace falta|en vez de)\s+$/.test(t.slice(0,m.index)))conflict=true;
  const op=qualifier==='mas de'?'gt':'gte';
  requirements.push({field:'inboundMbps',op,value});
  phrases.push((qualifier?qualifier+' ':'')+value+' mbps de entrada');
 }
 return {matches,requirements,phrases,conflict};
}
function networkIntent(term,kind){
 const t=String(term??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
 if(!['switch-poe','grabador'].includes(kind)||!/\bpoe\b/.test(t))return {requirements:[],conflict:false};
 const requirements=[{field:'kind',op:'eq',value:kind==='grabador'?'nvr':'switch'}];
 const countRx=/\b(?:(al menos|minimo(?: de)?|como minimo|mas de|maximo(?: de)?|como maximo|hasta|no mas de|menos de)\s+)?(\d{1,2})\s+puertos?\b(?:\s+(?:rj45\s+)?poe\b\+{0,2})?/g;
 const counts=[...t.matchAll(countRx)].filter(m=>!/^\s+(?:de\s+)?(?:entrada|in\b|uplink\b)/.test(t.slice(m.index+m[0].length)));
 const negative=/\b(?:sin|no(?: quiero| necesito| debe tener| tiene| admite)?)\s+(?:puertos?\s+)?poe\b\+{0,2}(?!\s+(?:de\s+)?(?:entrada|in\b|uplink\b))/g;
 const exclusions=[...t.matchAll(negative)];
 const ambiguous=/\b(?:no necesito|no hace falta|no es necesario)\s+(?:el\s+)?poe\b|\b(?:sin|no)\s+(?:entrada\s+poe|(?:puertos?\s+)?poe\b\+{0,2}\s+(?:de\s+)?entrada)\b/.test(t);
 const cleaned=t.replace(negative,' ').replace(/\b(?:alimentad[oa]s? (?:por|mediante|desde)|entrada|alimentacion)\s+poe\b\+{0,2}/g,' ').replace(/\bpoe\b\+{0,2}\s+(?:de\s+)?(?:entrada|in\b|uplink\b)/g,' ');
 const positive=/\bpoe\b/.test(cleaned), excluded=exclusions.length>0;
 if(excluded&&positive||ambiguous)return {requirements,conflict:true};
 // A PoE-fed switch still needs explicit output count, not just an input port.
 if(excluded||positive||kind==='switch-poe')requirements.push({field:'poeOutput',op:'eq',value:!excluded});
 const explicitFeed=/\b(?:entrada\s+poe|(?:puerto\s+)?poe\b\+{0,2}\s+(?:de\s+)?entrada|alimentad[oa]s? (?:por|mediante|desde)\s+poe)\b/.test(t);
 if(explicitFeed)requirements.push({field:'poeInput',op:'eq',value:true});
 if(kind==='switch-poe'&&/\b(?:gigas?|gigabit|1\s*gbps|1000\s*mbps)\b/.test(t))requirements.push({field:excluded?'ethernetGigabit':'poeGigabit',op:'eq',value:true});
 const tier=/\b(?:\d{1,2}\s+puertos?\s+(?:rj45\s+)?|(?:switch|conmutador)\s+(?:de\s+)?)poe(\+{1,2})(?!\+)(?!\s+(?:de\s+)?entrada\b)/.exec(t)?.[1];
 if(tier)requirements.push({field:'poeTier',op:'gte',value:tier.length});
 let min=excluded?0:1,max=99;
 for(const m of counts){
  if(kind==='grabador'&&!/\bpoe\b/.test(m[0]))continue;
  const n=Number(m[2]),modifier=m[1]||'';
  const field=excluded&&!/\bpoe\b/.test(m[0])?'ethernetPorts':'poeOutputs';
  const op=/^(?:al menos|minimo|como minimo|mas de)/.test(modifier)?'gte':/^(?:maximo|como maximo|hasta|no mas de|menos de)/.test(modifier)?'lte':'eq';
  const value=n+(modifier==='mas de'?1:modifier==='menos de'?-1:0);
  requirements.push({field,value,op});
  if(field==='poeOutputs'){if(op!=='lte')min=Math.max(min,value);if(op!=='gte')max=Math.min(max,value);}
 }
 if(excluded&&counts.some(m=>/\bpoe\b/.test(m[0])))return {requirements,conflict:true};
 return {requirements,conflict:min>max||counts.length>1&&counts.some(m=>!m[1])};
}
// Commercial scope is resolved before quantities and catalogue roles. A
// mentioned product can be ordered, explicitly excluded, or already owned.
// Technical negations remain in their product clause for the typed solver.
function orderScope(text,ownedOnly=false){
 const role=String.raw`(?:discos?(?: duros?)?|hdd|ssd|grabador(?:es)?|nvr|dvr|domos?|turrets?|bullets?|camaras?|detector(?:es)?|sensor(?:es)?|centrales?|hubs?|alarmas?|sirenas?|teclados?|keypads?|llaveros?|tags?|tarjetas?|soportes?|cajas?|cajitas?|switch(?:es)?|conmutador(?:es)?|baterias?|pilas?|fuentes?|inyectores?|routers?|extensor(?:es)?|sai|[a-z0-9]{2,9}-[a-z0-9-]+)`;
 const prefix=String.raw`(?:(?:el|la|los|las|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d{1,3})\s+)?`;
 const starts=new RegExp(String.raw`(^|[;,.!?]\s*|\s+(?:(?:y|pero)\s+)?)(no quiero|no necesito|no hace falta|ya tengo|ya tenemos)\s+(?=`+prefix+role+String.raw`\b)`,'g');
 const head=new RegExp('^'+prefix+'('+role+')\\b');
 const end=/(?:[;!?]|(?<!\d),|,(?!\d)|\.(?=\s+|$)|\s+(?:pero\s+(?:si\b|quiero\b|necesito\b)|y\s+(?:si\s+)?(?:quiero|necesito|anadir|ponme|mete)\b))/g;
 let out='',cursor=0,skipUntil=0;const owned=[],excluded=[],issues=[];
 for(const m of text.matchAll(starts)){
  if(m.index<skipUntil)continue;
  const mode=m[2].startsWith('ya ')?'owned':'excluded';
  if(ownedOnly&&mode!=='owned')continue;
  const bodyStart=m.index+m[0].length;
  end.lastIndex=bodyStart;let stop=end.exec(text);
  // A comma before an installed recorder's free/occupied channel count
  // continues the same equipment description, not a quotation line.
  while(stop&&(/^,$/.test(stop[0])&&(
   /^\s*ni\b/.test(text.slice(stop.index+1))||
   mode==='owned'&&/^\s*(?:\d{1,3}|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(?:(?:canales?\s+)?(?:ocupados?|libres?)|camaras?\s+(?:conectadas?|instaladas?))\b/.test(text.slice(stop.index+1))
  )))stop=end.exec(text);
  let stopIndex=stop?.index??text.length;
  const body=text.slice(bodyStart,stopIndex).trim();
  const noun=head.exec(body)?.[1];
  if(!noun)continue;
  const prior=text.slice(cursor,m.index).split(/[;,.!?]/).at(-1)?.trim()||'';
  const amount=body.slice(0,body.indexOf(noun)).trim();
  // A camera negation attached to a detector is a technical feature, not
  // a purchase exclusion. Likewise, a camera shape is an attribute of a
  // requested camera group; retain its polarity for the common solver.
  if(mode==='excluded'&&!amount&&/^(?:camaras?|domos?|turrets?|bullets?)$/.test(noun)){
   if(/^camaras?$/.test(noun)&&/\b(?:detector(?:es)?|sensor(?:es)?|volumetricos?|motioncam|doorprotect)\b/.test(prior)&&!/(?:\bdomos?|\bbullets?|\bturrets?)\b/.test(prior))continue;
   if(/\b(?:camaras?|domos?|turrets?|bullets?)\b/.test(prior)){
    if(/^camaras?$/.test(noun))issues.push('Confirma si quieres mantener o excluir el grupo de cámaras.');
    else if(body===noun){
     out+=text.slice(cursor,m.index)+' sin '+noun;
     cursor=stopIndex;skipUntil=cursor;continue;
    }else issues.push('Confirma qué tipo de cámara quieres excluir.');
   }
  }
  if(mode==='excluded'&&!ownedOnly&&!/^(?:camaras?|domos?|turrets?|bullets?)$/.test(noun)){
   // If the same material was positively mentioned already, discarding the
   // later exclusion could incorrectly charge it. Keep the positive part
   // visible but require clarification, except for explicit distinct disks.
   const before=out+text.slice(cursor,m.index);
   const canonical=[
    [/^(?:discos?(?: duros?)?|hdd|ssd)$/,/\b(?:discos?(?: duros?)?|hdd|ssd)\b/],
    [/^(?:soportes?|cajas?|cajitas?)$/,/\b(?:soportes?|cajas?|cajitas?)\b/],
    [/^(?:detector(?:es)?|sensor(?:es)?)$/,/\b(?:detector(?:es)?|sensor(?:es)?)\b/],
    [/^(?:grabador(?:es)?|nvr|dvr)$/,/\b(?:grabador(?:es)?|nvr|dvr)\b/],
    [/^(?:centrales?|hubs?|alarmas?)$/,/\b(?:centrales?|hubs?|alarmas?)\b/],
    [/^sirenas?$/,/\bsirenas?\b/],
    [/^(?:switch(?:es)?|conmutador(?:es)?)$/,/\b(?:switch(?:es)?|conmutador(?:es)?)\b/],
    [/^(?:teclados?|keypads?)$/,/\b(?:teclados?|keypads?)\b/]
   ].find(([test])=>test.test(noun));
   if(canonical?.[1].test(before)){
    const storage=/^(?:discos?|hdd|ssd)/.test(noun);
    const capacity=/\b(\d+(?:[.,]\d+)?)\s*(tb|teras?|terabytes?|gb|gigas?|gigabytes?)\b/;
    const value=part=>{const m=capacity.exec(part);return m?Number(m[1].replace(',','.'))*(/^(?:tb|tera)/.test(m[2])?1000:1):null;};
    const oldDisk=before.split(/[;,]|\s+y\s+/).filter(x=>canonical[1].test(x));
    const distinct=storage&&value(body)!==null&&oldDisk.length>0&&oldDisk.every(x=>value(x)!==null&&value(x)!==value(body));
    if(!distinct)issues.push('Has pedido y excluido material de la misma familia. Confirma cuál quieres presupuestar.');
   }
  }
  const scope={mode,text:m[2]+' '+body,head:noun};
  (mode==='owned'?owned:excluded).push(scope);
  if(!ownedOnly&&mode==='excluded'){
   const multiple=new RegExp(String.raw`\s+ni\s+`+prefix+role+String.raw`\b`).test(body);
   const uncertain=new RegExp(String.raw`\s+y\s+`+prefix+role+String.raw`\b`).test(body);
   if(uncertain)issues.push('Confirma si también quieres excluir los otros productos unidos por «y».');
   const next=text.slice(stopIndex).match(/^(?:(?:[;,]\s*|\s+pero\s+)si\s+(?:(?:quiero|necesito)\s+)?|\s+y\s+(?:si\s+)?(?:quiero|necesito)\s+)(un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d{1,3})\s+(de\s+[^;,.!?]+)(?=[;,.!?]|$)/);
   if(next&&!multiple&&!uncertain){
    out+=text.slice(cursor,m.index)+' ; '+next[1]+' '+noun+' '+next[2]+' ; ';
    cursor=stopIndex+next[0].length;skipUntil=cursor;continue;
   }
  }
  out+=text.slice(cursor,m.index)+' ; ';
  // Preserve the explicit positive transition, but not its adversative word.
  if(stop&&/^\s+(?:pero|y)\s+/.test(stop[0])){
   stopIndex+=/^\s+(?:pero|y)\s+/.exec(stop[0])[0].length;
   if(/^si\s+(?:quiero|necesito)\b/.test(text.slice(stopIndex)))stopIndex+=3;
  }
  cursor=stopIndex;skipUntil=cursor;
 }
 out+=text.slice(cursor);
 return {text:out,owned,excluded,issues};
}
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
 return text.replace(/\b(un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(teras?|terabytes?|gigas?|gigabytes?|megap[ií]xeles?|mpx?|canales?|puertos?)\b/gi,(_,w,u)=>numbers[fold(w)]+' '+u)
 .replace(/\b(detector(?:es)?|sensor(?:es)?)\s+(?:de\s+)?agua(?=\s*(?:[,;.!?]|$|\by\b|\bblanc[oa]s?\b|\bnegr[oa]s?\b|\bajax\b))/gi,'$1 de inundacion')
 .replace(/\b(un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d{1,2})\s+cortinas?(?=\s+(?:para |de )?(?:fuera|dentro|exterior(?:es)?|interior(?:es)?)\b)/gi,'$1 detectores de cortina')
 .replace(/\b((?:detector(?:es)?|sensor(?:es)?)\s+(?:de |tipo )?cortina)\s+(?:para |de )?(fuera|dentro)\b/gi,(_,head,zone)=>head+' '+(fold(zone)==='fuera'?'exterior':'interior'))
 .replace(omittedConnector,'$1 de $2')
 .replace(/\b((?:detector(?:es)?|sensor(?:es)?|volum[eé]tricos?)(?:\s+(?:(?:de )?(?:movimiento|interior(?:es)?|exterior(?:es)?)))?)\s+que\s+(?:fotograf[ií]en?|(?:saquen?|hagan?|tomen?|capturen?)\s+fotos?)\b/gi,(_,head)=>head.replace(/^volum[eé]tricos?/i,'detectores de movimiento')+' con foto')
 .replace(/\b(fotos?|imagenes?)\s+(?:(?:cuando (?:yo )?quiera|si (?:se lo|lo) pido)|cuando (?:se lo|lo) pida)\b/gi,'$1 bajo demanda')
 .replace(/\b(?:no(?: quiero| necesito)?|sin)\s+(?:a petici[oó]n|(?:bajo|a) demanda)\b/gi,'sin foto bajo demanda')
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
// A purchase head, its mounting role, the target group, and its units are
// independent dimensions. Target words never become another purchased camera.
function cameraAccessoryIntent(term, explicitQty){
 const t=fold(term);
 const canonical=/^(caja|soporte(?: de (?:pared|poste|techo))?) (?:asociada|asociado)$/.exec(t);
 if(canonical)return {term:t,quantityMode:explicitQty?'explicit':'per-camera',target:'any'};
 const head=/^(?:(?:sus?|los?|las?) )?(cajas?|cajitas?|soportes?)\b/.exec(t);
 if(!head)return null;
 const remainder=t.slice(head[0].length).trim();
 const targetPattern=/^(?:de|para|con) (?:(?:las?|los?) )?(?:camaras? )?(camaras?|domos?|domecam|turrets?|turretcam|bullets?|bulletcam|ellas?)$/;
 const match=/^(?:(?:de )?(conexion(?:es)?|pared|poste|techo)(?: |$))?(?:(?:compatible|compatibles)(?: |$))?(.*)$/.exec(remainder);
 const mount=match?.[1]||'',tail=match?.[2]?.trim()||'';
 const destination=tail?targetPattern.exec(tail)?.[1]:'';
 const mentionsCamera=/\b(?:camaras?|domos?|domecam|turrets?|turretcam|bullets?|bulletcam)\b/.test(remainder);
 // Do not repurpose other sorts of boxes or supports or discard unknown qualifiers.
 if(tail&&!destination)return mentionsCamera?{unresolved:true,quantityMode:explicitQty?'explicit':'per-camera'}:null;
 if(!destination&&!mount&&!explicitQty&&!/^(?:sus?|los?|las?) /.test(t)&&!/^compatibles?$/.test(remainder))return null;
 const type=head[1].startsWith('caj')||mount.startsWith('conexion')?'caja asociada':mount?'soporte de '+mount+' asociado':'soporte asociado';
 const target=destination&&/^(?:domo|domecam)/.test(destination)?'domo':destination&&/^turret/.test(destination)?'turret':destination&&/^bullet/.test(destination)?'bullet':'any';
 return {term:type,quantityMode:explicitQty?'explicit':'per-camera',target};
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
  constraints=[e('kind','door')];full=true;
 } else if(p.kind==='central'&&/^central(?: de alarma)?(?: ajax)? 4g(?: (?:blanc[oa]|negr[oa]|ajax))*$/.test(t)){
  constraints=[e('kind','panel'),e('mobile','4g'),e('autonomous',false)];full=true;
 } else if(p.kind==='cortina'&&/^(?:detector(?:es)?|sensor(?:es)?) (?:de |tipo )?cortina(?: (?:para|de|exterior(?:es)?|interior(?:es)?|fuera|dentro|outdoor|indoor|sin|camara|foto(?:s)?|ajax|blanc[oa]s?|negr[oa]s?|doble|tecnologia))*$/.test(t)){
  constraints=[e('kind','curtain')];full=true;
  const outside=/\b(?:fuera|exterior(?:es)?|outdoor)\b/.test(t),inside=/\b(?:dentro|interior(?:es)?|indoor)\b/.test(t);
  if(outside&&inside)return {...p,choices:[],recommend:false,pending:'¿Detector de cortina de interior o de exterior?'};
  if(outside)constraints.push(e('zone','outdoor'));
  if(inside)constraints.push(e('zone','indoor'));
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
 if(seen.has('dual')&&!isMotion&&previous.kind!=='cortina')return {error:'¿Te refieres a un volumétrico de doble tecnología?'};
 const inferZone=['foto','movimiento','cortina'].includes(previous.kind);
 const priorColour=prior.match(/\b(blanc[oa]s?|negr[oa]s?)\b/)?.[0],priorZone=p.outside?'exterior':p.inside?'interior':inferZone&&picked?.outside?'exterior':inferZone&&picked?.inside?'interior':'';
 const zone=outside?'exterior':inside?'interior':priorZone;
 const color=white?'blanco':black?'negro':priorColour||(/-[BW]$/.test(selected?.ref||'')?(selected.ref.endsWith('-W')?'blanco':'negro'):'');
 const wired=/\b(?:fibra|cablead\w*)\b/.test(prior)?'fibra':'';
 const brand=previous.brand||(/\bajax\b/.test(prior)?'ajax':'');
 const motionPhoto=(previous.kind==='foto'||p.photo||picked?.photo||photoChange)&&!noPhoto.test(a);
 const curtain=previous.kind==='cortina'||p.curtain||picked?.curtain;
 const priorNoDual=noDual.test(prior);
 const dual=seen.has('dual')?!noDual.test(a):!priorNoDual&&(/\bdoble tecnologia\b/.test(prior)||/MOTIONPROTECTPLUS/.test(selected?.ref||''));
 const glass=seen.has('glass')||previous.kind==='combi-alarma';
 if((motionPhoto&&(dual||glass))||(dual&&glass))return {error:'No tengo confirmada esa combinación en un solo detector. ¿Qué función necesitas conservar?'};
 let base;
 if(photoChange||previous.kind==='foto'||seen.has('glass')||seen.has('dual')||seen.has('vibration')){
  if(motionPhoto){
   const demand=seen.has('demand')?!noDemand.test(a):p.demand||(/-PHOD(?:-|$)/.test(selected?.ref||'')&&!p.noDemand);
   const alarmOnly=seen.has('demand')?noDemand.test(a):p.noDemand;
   base=(curtain?'detector de cortina con foto':previous.kind==='movimiento'||/^AJ-MOTIONCAM/i.test(selected?.ref||'')?'motioncam con foto':'detector con foto')+(demand?' bajo demanda':alarmOnly?' sin foto bajo demanda':'');
   if(seen.has('hdr')||/\bhdr\b/.test(prior))base+=' hdr';
  } else if(curtain)base='detector de cortina sin camara'+(dual?' doble tecnologia':seen.has('dual')||priorNoDual?' sin doble tecnologia':'');
  else if(previous.kind==='apertura'){
   const priorNoVibration=noVibration.test(prior);
   const vibration=seen.has('vibration')?!noVibration.test(a):!priorNoVibration&&(/\b(vibracion|golpes?|impactos?|inclinacion)\b/.test(prior)||/DOORPROTECTPLUS/.test(selected?.ref||''));
   base='detector de '+(/\bventana/.test(prior)?'ventana':'puerta')+(vibration?' con vibracion':seen.has('vibration')||priorNoVibration?' sin vibracion':'');
  } else base='detector de movimiento'+(dual?' doble tecnologia':seen.has('dual')||priorNoDual?' sin doble tecnologia':'')+(glass?' con rotura de cristal':'')+(noPhoto.test(a)?' sin camara':'');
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
// Canonical requirement vocabulary: the same field has positive, negative and
// unknown states. Negative words change polarity, not the product family.
// Extraction and final resolution share this representation; no per-sentence SKU map.
const negativePrefix=/(?:\bsin|\bexcepto|\bmenos|\bni|\bno(?: quiero| necesito| debe(?:n)? tener)?|\bque no (?:sea|sean|tenga|tengan))\s+(?:(?:sensor(?:es)?|deteccion|tipo|formato|modelo)\s+(?:de\s+)?)?$/;
const detectorKinds=new Set(['movimiento','foto','apertura','cortina','cristal','combi-alarma','humo','inundacion','detector-ambiguo']);
function intentFor(part){
 const t=fold(part.term);const reqs=[],removals=[];let conflict=false;
 const detector=detectorKinds.has(part.kind)||/^(?:detector(?:es)?|sensor(?:es)?|contacto(?:s)? magnetico(?:s)?|volumetricos?)\b/.test(t);
 const camera=part.kind==='camara'||/^(?:camaras?|bulletcam|turretcam|domecam|bullets?|domos?|turrets?)\b/.test(t);
 const add=(field,value,op='eq')=>reqs.push({field,value,op});
 function tokens(field,rx,value,removeNegative=false){
  for(const m of t.matchAll(rx)){
   const prefix=t.slice(0,m.index),negative=negativePrefix.exec(prefix);
   const v=typeof value==='function'?value(m[0]):value;
   if(negative){
    add(field,typeof v==='boolean'?!v:v,typeof v==='boolean'?'eq':'neq');
    if(removeNegative)removals.push([negative.index,m.index+m[0].length]);
   }else add(field,v);
  }
 }
 if(detector){
  // These functions are orthogonal; a combined detector may satisfy both.
  // Exclude a forbidden function even where a supplier description contains it.
  for(const [field,rx] of [['movement',/\b(?:movimiento|volumetricos?|pir)\b/g],['glassBreak',/\brotura (?:de )?(?:cristal(?:es)?|vidrio(?:s)?)\b/g]]){
   for(const m of t.matchAll(rx)){const neg=negativePrefix.exec(t.slice(0,m.index));if(neg){add(field,false);removals.push([neg.index,m.index+m[0].length]);}}
  }
  if(['movimiento','cortina','foto','combi-alarma'].includes(part.kind)||/\b(?:movimiento|volumetricos?|cortina)\b/.test(t))
   tokens('dual',/\bdoble tecnologia\b/g,true,true);
  if(part.kind==='apertura'||/\b(?:puertas?|ventanas?|apertura|contacto magnetico)\b/.test(t))
   tokens('vibration',/\b(?:vibracion(?:es)?|golpes?|impactos?|inclinacion)\b/g,true,true);
  // A negated on-demand mode is not a request for a camera-less detector.
  const access=/\b(?:phod|(?:fotos?|imagenes?)\s+(?:(?:bajo|a) demanda|a peticion)|a peticion|(?:bajo|a) demanda|cuando (?:yo )?quiera|si (?:se lo|lo) pido)\b/g;
  for(const m of t.matchAll(access)){
   const negative=negativePrefix.test(t.slice(0,m.index));
   add('photoOnDemand',!negative);add('photo',true);
  }
  const clean=t.replace(access,' ');
  for(const m of clean.matchAll(/\b(?:fotos?|imagenes?|camara|fotodetectores?|motioncam|curtaincam)\b/g)){
   const negative=negativePrefix.test(clean.slice(0,m.index));
   add('photo',!negative);
  }
  if(/\b(?:solo|unicamente)\s+(?:fotos?\s+)?(?:cuando|si)\s+(?:salta|salte|se dispare|se dispara|hay)\s+(?:la )?alarma\b/.test(t)){
   add('photo',true);add('photoOnDemand',false);
  }
  if(/\b(?:foto\w*|imagen(?:es)?)\b/.test(t)){
   if(/\b(?:al|cuando(?: se)?)\s+desarm(?:ar|a|an|e|en)\b/.test(t)){add('photo',true);add('photoDisarm',true);}
   if(/\b(?:al|cuando(?: se)?)\s+arm(?:ar|a|an|e|en)\b/.test(t)){add('photo',true);add('photoArm',true);}
  }
 }
 if(camera){
  // Shape exclusions may broaden discovery, but all positive model, lens,
  // brand, resolution and colour qualifiers remain in the discovery query.
  for(const m of t.matchAll(/\b(?:bullet(?:cam)?s?|turret(?:cam)?s?|domos?|dome(?:cam)?s?)\b/g)){
   const neg=negativePrefix.exec(t.slice(0,m.index));if(!neg)continue;
   const shape=m[0].startsWith('bullet')?'bullet':m[0].startsWith('turret')?'turret':'dome';
   add('shape',shape,'neq');removals.push([neg.index,m.index+m[0].length]);
  }
 }
 const network=networkIntent(t,part.kind);reqs.push(...network.requirements);conflict=conflict||network.conflict;
 if(part.kind==='grabador'){const inbound=inboundIntent(t);reqs.push(...inbound.requirements);conflict=conflict||inbound.conflict;}
 const unique=[...new Map(reqs.map(r=>[r.field+'|'+r.op+'|'+r.value,r])).values()];
 for(const x of unique)for(const y of unique)if(x.field===y.field&&((x.op==='eq'&&y.op==='eq'&&x.value!==y.value)||(x.op==='eq'&&y.op==='neq'&&x.value===y.value)))conflict=true;
 let relaxed=t;for(const [a,b] of removals.sort((x,y)=>y[0]-x[0]))relaxed=relaxed.slice(0,a)+' '+relaxed.slice(b);
 relaxed=relaxed.replace(/\s+/g,' ').trim();
 return {requirements:unique,conflict,relaxed:removals.length?relaxed:null};
}
function detachedRequirement(previous,fragment){
 const t=fold(fragment),prior=fold(previous);
 if(!/\b(?:detector(?:es)?|sensor(?:es)?|contacto(?:s)? magnetico(?:s)?|volumetricos?|motioncam|doorprotect)\b/.test(prior))return false;
 if(!/^(?:sin|no(?: quiero| necesito)?|ni|excepto|menos)\s+/.test(t))return false;
 return /^(?:sin|no(?: quiero| necesito)?|ni|excepto|menos)\s+(?:(?:sensor(?:es)?|deteccion) de )?(?:movimiento|volumetricos?|pir|rotura (?:de )?(?:cristal(?:es)?|vidrio(?:s)?)|doble tecnologia|vibracion(?:es)?|golpes?|impactos?|inclinacion|camara|fotos?|foto(?:s)? (?:bajo demanda|a peticion)|a peticion|phod)$/.test(t);
}
function resolveIntent(part,interpret,source){
 const intent=intentFor(part);
 const hold=(reason)=>({...part,choices:[],recommend:false,pending:reason,intent});
 if(intent.conflict)return hold(['switch-poe','grabador'].includes(part.kind)&&/\bpoe\b/.test(part.term)?'Confirma si necesitas PoE de salida, un equipo sin PoE o solo una entrada PoE.':'Hay requisitos contradictorios en esta partida. Confirma cuál quieres conservar.');
 // Exact references and duplicates always go through the catalogue identity.
 // Legacy discovery cannot bypass this check, even when it finds a literal SKU.
 const validate=rows=>rows.filter(r=>cat.get(r.ref)&&Number.isFinite(r.pvp)&&r.pvp>0&&r.stock!=='unavailable');
 if(!intent.requirements.length){
  const choices=validate(part.choices??[]);
  return choices.length===(part.choices??[]).length?part:{...part,choices,recommend:false,pending:'Referencia duplicada, no disponible o sin PVP verificado.'};
 }
 let candidate=part;
 if(intent.relaxed&&part.kind!=='referencia'&&!part.approximate){
  const neutral=interpret(part.qty+' '+intent.relaxed);
  if(neutral&&(neutral.kind===part.kind||['general','color-pendiente','detector-ambiguo'].includes(part.kind)&&(detectorKinds.has(neutral.kind)||neutral.kind==='camara')))
   candidate={...part,...neutral,qty:part.qty,scope:part.scope,fragment:part.fragment,term:part.term};
 }
 const candidates=validate(candidate.choices??[]);
 // Canonical requirement evaluation for every candidate. A missing fact is
 // not a match; a contradictory fact is never allowed through legacy ranking.
 const scope=K.compile(candidates,'supplier',ajaxFacetas,policy);
 const outcome=K.solve(scope,{qty:part.qty,constraints:intent.requirements});
 const accepted=new Set((outcome.accepted??[]).map(x=>x.product.sku));
 const choices=candidates.filter(r=>accepted.has(r.ref));
 if(!choices.length)return hold('No hay una referencia con todos los requisitos verificados. Confirma la función o el modelo.');
 return {...candidate,term:part.term,fragment:part.fragment,choices,recommend:candidate.recommend!==false,pending:'',intent,semanticNote:'Requisitos comprobados en catálogo.'};
}

function networkChoices(term,kind){
 const intent=networkIntent(term,kind);
 if(intent.conflict)return [];
 return K.solve(cat,{qty:1,constraints:intent.requirements}).accepted.map(x=>byId.get(x.product.sku)).filter(Boolean);
}
return {networkChoices,normalizeText,cameraAccessoryIntent,annotate,refineDetector,verifyCorrection,resolveBasket,keypadConflict,cat,resolveIntent,detachedRequirement};
}
const api={createEngine,poeEvidence:K.poeEvidence,networkIntent,orderScope,inboundIntent,inboundRequest:K.inboundRequest,inboundEvidence:K.inboundEvidence};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else globalThis.ajaxAssistantEngine=api;
})();
