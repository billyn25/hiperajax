(function(){
'use strict';
const semanticEngine=typeof module!=='undefined'&&module.exports?require('./asistente-motor.js'):globalThis.ajaxAssistantEngine;
const engines=new WeakMap();
function engineFor(source){
 // Each search receives a fresh supplier snapshot; no fixture, merged catalogue or persistent product data.
 let engine=engines.get(source);
 if(!engine){engine=semanticEngine.createEngine(source,globalThis.ajaxFacetas);engines.set(source,engine);}
 return engine;
}
const chemicalNotation=s=>String(s??'').replace(/\bco\s*₂(?![\p{L}\p{N}])/giu,'CO2');
const normalize=s=>chemicalNotation(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
const compact=s=>normalize(s).replace(/[^a-z0-9]/g,'');
const words={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
const number='(?:\\d{1,3}|'+Object.keys(words).join('|')+')';
const start='alarmas?\\b|(?:sistemas?|equipos?)\\s+de\\s+alarma\\b|central|grabador|nvr\\b|camara|detector|sensor|foto\\s*detector|hub|domo|turret|bullet|motion|door|contacto|sirena|teclado|keypad|home\\s*siren|fire\\s*protect|disco|bateria|pila|switch|fuente|inyector|router|sai\\b|tarjeta|caj(?:a|ita)|soporte|extensor|referencia';
const boundary=new RegExp('\\s*(?:(?<!\\bpoe)(?<!\\bpoe\\+)\\+|[;,\\n])\\s*|\\s+(?:y\\s+|con\\s+(?!tarjetas?\\s+(?:micro\\s*)?sd\\b))(?=(?:(?:'+number+')\\s+(?:(?:uds?\\.?|unidades?)\\s+(?:de\\s+)?)?|\\d+\\s*[x×]\\s*)?(?:'+start+')|'+number+'\\s+(?!(?:canales?|mpx?|megapixels?|puertos?|vatios?|mm|dias?|v|w|tb|gb|teras?|terabytes?|gigas?|gigabytes?|mbps|mbit/s|fps|fotogramas?)\\b)[a-z])');
const qtyRx=new RegExp('^('+number+')\\s+');
// Product-list grammar: explicit units followed by a product head are
// independent items even when the writer omits punctuation and conjunctions.
// A numeral followed by a specification (MP, channels, TB, mm ...) is not a
// new item. Alternatives, exclusions and relations retain their own scope.
const implicitRole=String.raw`(?:`+start+String.raw`|volumetricos?\b|(?:de |para )?(?:apertura|puertas?|ventanas?|cortinas?|rotura de cristal)\b)`;
const implicitAmount=String.raw`(?:`+number+String.raw`\s+(?:(?:uds?\.?|unidades?)\s+(?:de\s+)?)?|\d+\s*[x×]\s*)`;
const implicitHead=new RegExp('^(?:'+implicitAmount+')?'+implicitRole);
const implicitBoundary=new RegExp(String.raw`\s+(?=`+implicitAmount+implicitRole+')','g');
function splitAdjacentItems(chunk){
 const cuts=[0];let begin=0;
 for(const m of chunk.matchAll(implicitBoundary)){
  const left=chunk.slice(begin,m.index).trim(),right=chunk.slice(m.index+m[0].length);
  // A lead or a model name alone is not a completed product clause.
  const head=left.replace(requestLead,'').trim();
  if(!implicitHead.test(head)||/^hub$/.test(head.replace(qtyRx,''))&&/^2\s+(?:central|hub)\b/.test(right))continue;
  if(/\b(?:de|para|por|a|en|hasta|entre|o|u|sin|ni|menos|excepto|no(?: quiero| necesito)?|solo|con|compatible con|admite[n]?|soporta[n]?|permite[n]?|incluye[n]?)\s*$/.test(left))continue;
  cuts.push(m.index+m[0].length);begin=cuts.at(-1);
 }
 return cuts.map((start,i)=>chunk.slice(start,cuts[i+1]??chunk.length).trim());
}
const data=[];
const rankStock={available:0,low:1,unknown:2,unavailable:3};
// Ajax colour suffixes identify the actual variant, not another colour mentioned in the description.
const ajaxColour=p=>/^AJ-/i.test(p.ref)&&normalize(p.brand).startsWith('ajax')?/-([BW])$/i.exec(p.ref)?.[1]?.toUpperCase():undefined;
const colourToken=/\b(?:negr[oa]s?|blanc[oa]s?)\b/g;
const colourCode=word=>word.startsWith('negr')?'B':'W';
function colourConstraint(term){
 const tokens=[...term.matchAll(colourToken)].filter(m=>!/\b(?:luz|led|leds)\s+$/.test(term.slice(0,m.index)));
 if(!tokens.length)return {};
 if(new Set(tokens.map(m=>colourCode(m[0]))).size>1)return {ambiguous:true};
 const m=tokens[0],value=colourCode(m[0]);
 const before=term.slice(0,m.index).trimEnd();
 const negative=/\b(?:no|sin|excepto|menos|que no sean?|que no (?:sea|sean) de color|sin que sean?|sin color|no de color|no en color|no en)$/.test(before);
 if(!negative&&/\b(?:no|sin|evitar|excepto|menos|distinto|distinta)\b[^,;]{0,24}$/.test(before))return {ambiguous:true};
 return {value,word:m[0],negative};
}

const format=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
const fmt=n=>format.format(n);
const unitTotal=rows=>rows.reduce((s,p)=>s+Math.round(p.pvp*100)*p.qty,0)/100;
function label(p,kind){
 const sku=p.ref;
 if(kind==='disco'){
  const d=facetas.diskItem(p);
  return [p.brand,facetas.storageText(d.capacity),/\bsata\b/i.test(p.description)?'SATA':'',d.type?.toUpperCase()].filter(Boolean).join(' · ');
 }
 if(kind==='camara'){
  const d=normalize(p.description);
  const lens=d.match(/(?:lente|optica)\s*(?:fija\s*)?(\d+(?:[.,]\d+)?(?:\s*[~–-]\s*\d+(?:[.,]\d+)?)?)\s*mm/)?.[1];
  const mp=d.match(/\b(\d+)\s*(?:mpx?|megapix)/)?.[1];
  return [mp?mp+' MP':'',lens?lens+' mm':'',/luz blanca/.test(d)?'Luz blanca':'',/varifocal/.test(d)?'Varifocal':'',/-B$/i.test(sku)?'Negra':/-W$/i.test(sku)?'Blanca':''].filter(Boolean).join(' · ');
 }
 const known=detectorName[kind]?.(sku);
 if(known)return [known,/-B$/i.test(sku)?'Negro':/-W$/i.test(sku)?'Blanco':''].filter(Boolean).join(' · ');
 const colour=/-B$/i.test(sku)?' · negro':/-W$/i.test(sku)?' · blanco':'';
 if(kind==='central'&&/^AJ-HUB2-/i.test(sku))return 'Hub 2'+(/-4G-/i.test(sku)?' · 4G':/-DC6V-/i.test(sku)?' · 6 V DC':' · GPRS')+colour;
 if(kind==='movimiento')return (/OUTDOOR/i.test(sku)?'OutdoorProtect · exterior':/PLUS/i.test(sku)?'MotionProtect Plus · interior':'MotionProtect · interior')+colour;
 if(kind==='foto'){
 const item=facetas.item(p),model=/CURTAINCAM/i.test(sku)?'CurtainCam':'MotionCam';
 return model+(item.outside?' · exterior':item.inside?' · interior':'')+(/hdr/i.test(sku)?' HDR':'')+(/phod/i.test(sku)?' · foto bajo demanda':'')+colour;
 }
 if(kind==='humo'){
  const f=fireFacts(p);
  if(f)return [f.sensors.map(k=>fireNames[k]).join(' + '),{RB:'pilas reemplazables',SB:'batería sellada',AC:'red eléctrica'}[f.power]].filter(Boolean).join(' · ')+colour;
 }
 return p.description.split(/\s+(?:-|\|)\s+/)[0].slice(0,72)||p.ref;
}
const facetas=globalThis.ajaxFacetas;
const available=p=>p&&p.ref&&Number.isFinite(p.pvp)&&p.pvp>0&&p.stock!=='unavailable';
const isProduct=p=>available(p)&&!(facetas?.item(p).accessory??/(?:-DUMMY\b|DEMOCASE|^AJ-BRACKET|^AJ-HOOD|\bLENS\b)/i.test(p.ref));
const detectorProfiles=[
 {id:'apertura',title:'Detector de apertura',short:'Puerta o ventana',query:'detector de apertura',
  intent:/\b(?:door\s*protect(?:\s*plus)?|contacto(?:s)?\s+magnetico(?:s)?|(?:detector(?:es)?|sensor(?:es)?)\s+(?:de|para)\s+(?:(?:apertura\s+)?(?:de\s+)?(?:las?\s+)?(?:puertas?|ventanas?)|apertura))\b/,
  actual:/^(?:contacto magnetico|detector(?: de)? apertura|sensor(?: de)? apertura)\b/,proof:/\b(?:puerta|ventana)s?\b/},
 {id:'inundacion',title:'Detector de inundación',short:'Fuga de agua',query:'detector de inundación',
  intent:/\b(?:leaks\s*protect|inundacion(?:es)?|fugas?\s+de\s+agua)\b/,
  actual:/^(?:detector|sensor)(?: de)? (?:inundacion|fuga de agua|agua)\b/},
 {id:'cortina',title:'Detector de cortina',short:'Cortina',query:'detector de cortina',
  intent:/\b(?:curtain\w*|detector(?:es)?(?: de| tipo)? cortina)\b/,
  actual:/^(?:detector|fotodetector|sensor)\b/,proof:/\b(?:cortina|curtain\w*)\b/},
 {id:'cristal',title:'Detector de rotura de cristal',short:'Rotura de cristal',query:'detector de rotura de cristal',
  intent:/\bglass\s*protect\b|\brotura\s+(?:de\s+)?(?:cristal(?:es)?|vidrio(?:s)?)\b/,
  actual:/^(?:detector|sensor)\b/,proof:/\brotura\s+(?:de\s+)?(?:cristal(?:es)?|vidrio(?:s)?)\b/}
];
const genericDetector=/^(?:detector(?:es)?|sensor(?:es)?)(?:\s+(?:ajax|interior|exterior|de|negros?|blancos?|inalambricos?|cableados?))*(?:\s+para\s+(?:(?:el|la)\s+)?(?:portal|garaje|entrada|nave|local|casa|vivienda))?$/;
const detectorChoice=[...detectorProfiles.map(({short,query})=>({short,query})),{short:'Movimiento',query:'detector de movimiento'},{short:'Con foto',query:'detector con foto'},{short:'Humo',query:'detector de humo'}];
const detectorName={
 apertura:r=>/DOORPROTECTPLUS/i.test(r)?'DoorProtect Plus':/DOORPROTECT/i.test(r)?'DoorProtect':'',
 inundacion:r=>/LEAKSPROTECT/i.test(r)?'LeaksProtect':'',
 cortina:r=>/DUALCURTAIN/i.test(r)?'DualCurtain Outdoor':/CURTAINOUTDOOR-MINI/i.test(r)?'Curtain Outdoor Mini':/CURTAINOUTDOOR/i.test(r)?'Curtain Outdoor':/CURTAINPROTECT/i.test(r)?'CurtainProtect':'',
 cristal:r=>/GLASSPROTECT/i.test(r)?'GlassProtect':''
};
// Classify the requested equipment role before matching catalogue words.
const alarmSystem=/^(?:(?:sistemas?|equipos?)\s+de\s+(?:seguridad\s+|intrusion\s+)?alarmas?|alarmas?|panel(?:es)?\s+de\s+(?:control|alarma|intrusion)|central(?:es)?\s+(?:receptora(?:s)?|de alarma)|hub(?:\s*2(?:\s*plus)?)?)\b/;
// A plain request for an alarm means its control panel, not every item
// mentioning "alarma". Qualifiers below describe the system, not a sensor.
const genericAlarmPanel=/^(?:alarmas?|(?:sistemas?|equipos?)\s+de\s+(?:seguridad\s+|intrusion\s+)?alarmas?|panel(?:es)?\s+de\s+(?:control|alarma|intrusion))(?:\s+(?:blanc[oa]s?|negr[oa]s?|inalambric[oa]s?|de intrusion))*(?:\s+(?:para|de)\s+(?:(?:el|la|mi|una?|nuestro|nuestra)\s+)?(?:casa|vivienda|piso|local|negocio|garaje|nave|oficina|chalet|apartamento))?$/;
const alarmKit=/^(?:kit(?:s)?|pack(?:s)?)\b.*\b(?:alarma|ajax|hub\s*2)\b/;
const requestLead=/^(?:(?:hola|buenas(?: tardes| dias| noches)?|quiero|querria|necesito|anadir|agregar|ponme|pon|mete|dame|presupuestame|me(?:\s+puedes)?\s+presupuestas?|un presupuesto(?: para| de)?|presupuesto(?: para| de)?|para presupuestar)[,:.!?\s]+)+/;
function pastedRequest(value){
 return String(value??'').replace(/\r/g,'').split('\n').map(line=>line
  .replace(/^\s*>+\s*/,'').replace(/^\s*\[\d{1,2}:\d{2}[^\]\n]{0,40}\]\s*[^:\n]{1,60}:\s*/,'')
  .replace(/^\s*(?:[•*–-]\s+|\d{1,2}[.)]\s+)/,'')
  .replace(/^\s*(?:hola|buen[oa]s(?:\s+d[ií]as|\s+tardes|\s+noches)?)(?:\s+[\p{L}]+)?[,!:]\s*/iu,'').trim()
 ).filter(line=>line&&!/^(?:(?:gracias|muchas gracias|un saludo|saludos|hola|buenas(?: tardes| dias| noches)?)\s*[.!]*$|(?:enviado desde|mensaje reenviado|de:|para:|asunto:|fecha:|from:|subject:|tel[eé]fono:))/i.test(line))
 .join('\n');
}
function readClauseQuantity(clause){
 const head=normalize(clause).replace(requestLead,'').trim();
 const issue={text:head,quantityIssue:true};
 const leading=/^(\d+)\s*[x×]\s*(?=[\p{L}])/u.exec(head);
 const leadingUnits=/^(\d+)\s+(?:uds?\.?|unidades?)\s+(?:de\s+)?(?=[\p{L}])/u.exec(head);
 const trailing=/\s+([x×])\s*(\d+)(?:\s*(?:uds?\.?|unidades?))?$|\s*\(\s*([x×])\s*(\d+)\s*\)$/u.exec(head);
 const trailingUnits=/\s+(\d+)\s*(?:uds?\.?|unidades?)$/u.exec(head);
 const first=leading||leadingUnits, last=trailing||trailingUnits;
 let body=head;
 const counts=[];
 if(first){counts.push(Number(first[1]));body=body.slice(first[0].length).trim();}
 // Opposing markers can overlap on malformed requests; do not strip one and assume a count.
 if(last){
  if(first&&last.index<first[0].length)return issue;
  counts.push(Number(last===trailing?(last[2]??last[4]):last[1]));
  body=head.slice(first?.[0].length??0,last.index).trim();
 }
 const prefix=qtyRx.exec(body);
 if((counts.length||prefix)&&prefix){
  counts.push(words[prefix[1]]??Number(prefix[1]));
  if(first||last)body=body.slice(prefix[0].length).trim();
 }
 const residual=/^\d+\s*[x×]|(?:\s|\()[x×](?:\s|[-+]?\d|$)|(?:^|\s)\d+\s*(?:uds?\.?|unidades?)(?=\s|$)/u;
 if(residual.test(body)||/^(?:[-+]\d|\d+[.,]\d+\s*[x×])/u.test(body))return issue;
 if(trailing&&/\s\d+(?:[.,]\d+)?\s*$/.test(body)&&!/^hub\s*2(?:\s+plus)?$/u.test(body))return issue;
 if((first||last)&&(!body||counts.some(n=>!Number.isInteger(n)||n<1||n>99||n!==counts[0])))return issue;
 return {text:first||last?counts[0]+' '+body:head,quantityIssue:false};
}
// Distinguish powered sockets from upload / total sockets. Unknown is not zero.
function poePortCount(product){
 const description=normalize(product?.description);
 if(/\b(?:sin poe|no poe|sin puertos? poe|0\s+puertos? poe)\b/.test(description))return 0;
 const counts=[...description.matchAll(/\b(\d{1,2})\s*(?:x\s*)?puertos?\s+(?:rj45\s+)?(?:hi[ -]?)?poe\b\+{0,2}/g)].filter(m=>!/^\s+(?:de\s+)?(?:entrada\b|in\b|uplink\b)/.test(description.slice(m.index+m[0].length)));
 const distinct=[...new Set(counts.map(m=>Number(m[1])))];
 return distinct.length===1?distinct[0]:null;
}
// Gigabit on the uplink is not gigabit on the powered ports.
function gigabitPoe(product){
 const text=normalize(product?.description);
 const wanted=poePortCount(product);
 return wanted!==null&&wanted>0&&[...text.matchAll(/\b(\d{1,2})\s*(?:x\s*)?puertos?\s+(?:rj45\s+)?(?:hi[ -]?)?poe\+{0,2}\s+(?:de\s+)?(?:10\s*\/\s*100\s*\/\s*1000(?:\s*mbps)?|gigabit|1\s*gbps)\b/g)].some(m=>Number(m[1])===wanted&&!/^\s+(?:de\s+)?(?:entrada\b|in\b|uplink\b)/.test(text.slice(m.index+m[0].length)));
}
const isPoeSwitch=p=>/^(?:switch|conmutador)\b/.test(normalize(p?.description))&&poePortCount(p)!==0&&/\bpoe\b/.test(normalize(p?.description));

function switchTopology(term){
 const input=/\b(?:sin (?:enchufe|toma de corriente|alimentacion local)|alimentad(?:[oa]s?|or) (?:por|mediante|desde)\s+(?:poe(?:\+{1,2})?|802\.3(?:af|at|bt))|(?:entrada|alimentacion)\s+poe(?:\+{1,2})?)/.test(term);
 const tier=/\b(?:\d{1,2}\s+puertos?\s+(?:rj45\s+)?|switch\s+(?:de\s+)?)poe(\+{1,2})(?!\+)/.exec(term)?.[1];
 const long=/\b(?:a|hasta|de|tiradas? de)\s+(\d{2,4})\s*(?:m\b|metros?\b)/.exec(term)?.[1];
 const longRun=Number(long)>100;
 return {input,tier,longRun,meters:Number(long)||0};
}
function poweredPoeInput(product){
 const d=normalize(product?.description);
 if(/\b(?:sin|no admite)\s+entrada\s+poe\b/.test(d))return false;
 return /\b(?:puerto\s+poe\+{0,2}\s+(?:de\s+)?entrada|poe\+{0,2}\s+in\b|entrada\s+poe\+{0,2}|alimentacion\s+(?:mediante|por)\s+poe\+{0,2})/.test(d);
}
function outputTier(product,tier){
 const d=normalize(product?.description);
 // The number describes output sockets, never a single PoE input or uplink.
 const advertised=/\b(\d{1,2})\s*(?:x\s*)?puertos?\s+(?:rj45\s+)?poe(\+{1,2})(?!\+)(?!\s+(?:de\s+)?(?:entrada|in\b))/.exec(d);
 return Boolean(advertised&&Number(advertised[1])===poePortCount(product)&&advertised[2].length>=tier.length);
}
function switchTopologyHold(part,product){
 if(part.kind!=='switch-poe'||!product)return '';
 const facts=switchTopology(part.term), d=normalize(product.description);
 if(facts.longRun){
  const requiresGiga=/\b(?:gigas?|gigabit|1\s*gbps|1000\s*mbps)\b/.test(part.term);
  const extendSlow=/\b(?:extend|modo extendido)\b[^.;]{0,80}\b10\s*mbps\b/.test(d);
  if(requiresGiga&&extendSlow)return 'El modo extendido de esta referencia baja a 10 Mbps. Confirma si necesitas gigabit en cada tirada de '+facts.meters+' m o solo en el enlace de red.';
  return 'Confirma alcance, velocidad y puertos utilizables en las tiradas de '+facts.meters+' m; no basta con el número de puertos PoE.';
 }
 if(facts.input||poweredPoeInput(product)){
  const feed=/\b(?:alimentad(?:[oa]s?|or) (?:por|mediante|desde)|entrada)\s+(poe\+{1,2}|802\.3(?:af|at|bt))(?!\+)/.exec(part.term)?.[1];
  const need=/\b(\d{1,4}(?:[.,]\d+)?)\s*w\s+(?:de\s+)?salida\b/.exec(part.term)?.[1];
  const type=feed==='poe+'?'at':feed?.startsWith('802.3')?feed.slice(5):null;
  if(need&&['af','at'].includes(type)){
   const exact=new RegExp(String.raw`\bpresupuesto poe de salida con entrada 802\.3`+type+String.raw`\s*:\s*(\d{1,3}(?:[.,]\d+)?)\s*w\b`,'g');
   const values=[...d.matchAll(exact)].map(m=>Number(m[1].replace(',','.'))), watts=Number(need.replace(',','.'));
   if(values.length===1&&values[0]>0&&watts>values[0])return 'No cumple: '+watts+' W solicitados frente a '+values[0]+' W de salida documentados con esa entrada PoE.';
  }
  return 'Confirma el equipo que alimentará el switch por PoE, su estándar y la potencia disponible en las salidas antes de añadir.';
 }
 return '';
}

const fireTerms={humo:/\b(?:humo|smoke)\b/,calor:/\b(?:calor|temperatura|heat|termovelocimetric\w*)\b/,co:/\b(?:co|monoxido(?: de carbono)?)\b/};
const fireNames={humo:'humo',calor:'calor',co:'CO'};
const fireSensors=text=>Object.keys(fireTerms).filter(key=>fireTerms[key].test(text));
const firePower=text=>[
 [/\b(?:reemplazables?|intercambiables?|cambiables?|recambiables?|sustituibles?|rb)\b/,'RB'],
 [/\b(?:selladas?|integradas?|no (?:reemplazables?|cambiables?)|sb)\b/,'SB'],
 [/\b(?:(?:110\s*(?:~|[-–])\s*)?(?:230|240)\s*v|red electrica|corriente alterna|ac)\b/,'AC']
].filter(([rx,k])=>rx.test(k==='RB'?text.replace(/\bno (?:reemplazables?|cambiables?)\b/g,''):text)).map(([,k])=>k);
const co2Token=/\b(?:co2|dioxido de carbono)\b/;
const co2Intent=t=>co2Token.test(t)&&/^(?:(?:detectores?|sensores?|monitores?|medidores?)\b|(?:de )?(?:co2|dioxido de carbono)\b)/.test(t.replace(requestLead,'').replace(qtyRx,''));
const fireIntent=t=>co2Intent(t)||/\bfire\s*protect\w*\b|\bhumo\b/.test(t)||(/\b(?:detector\w*|sensor\w*)\b/.test(t)&&(/\b(?:calor|termovelocimetric\w*|co|monoxido)\b/.test(t)||/\b(?:incendio|fuego)\b/.test(t)));
function fireFacts(p){
 const d=normalize(p.description);
 const v=/^AJ-FIREPROTECT2-(HSC|HS|HC|H|C|CO)-(RB|SB|AC)-[BW]$/i.exec(p.ref);
 // Supplier descriptions have both short structured rows and long manufacturer introductions.
 // Accept only detector identity backed by the exact model and its own leading description.
 if(!/^detector\b/.test(d)&&!(v&&normalize(p.brand).startsWith('ajax')&&/^ajax fireprotect 2\b[^·]{0,180}\bdetector\b/.test(d)))return null;
 // Split supplier separators before folding; Unicode Diacritic normalization removes middle-dot separators.
 const fields=String(p.description??'').split(/\s+[-|·]\s+/).map(normalize);
 const head=fields[0]+(fields[1]?.startsWith('sensor de temperatura')?' '+fields[1]:'');
 const sensors=fireSensors(head);
 // Power belongs to the alimentation field, often much later than the feature summary.
 const supply=fields.filter(f=>/^(?:alimentacion|pilas?|baterias?|red electrica|corriente alterna|110|230|240)\b/.test(f)&&!/^bateria de respaldo\b/.test(f)).join(' ');
 const power=[...new Set(firePower(head).concat(firePower(supply)))];
 // An RB reference with the documented standard CR123A cells, not a sealed battery,
 // supplies positive evidence even when the supplier omits the word 'reemplazable'.
 if(v&&v[2].toUpperCase()==='RB'&&/\b(?:alimentacion )?\d+ pilas? cr123a\b/.test(supply)&&!power.length)power.push('RB');
 if(v){
  const [model,feed]=v.slice(1).map(s=>s.toUpperCase());
  if(sensors.length!==model.replace('CO','C').length||sensors.some(s=>!model.includes({humo:'S',calor:'H',co:'C'}[s]))||power.length!==1||power[0]!==feed)return null;
  return {sensors,power:feed,v2:true};
 }
 return /^AJ-FIREPROTECT(?:PLUS)?-[BW]$/i.test(p.ref)&&sensors.length?{sensors,power:power.length===1?power[0]:'',v2:false}:null;
}
function fireRequest(term){
 const normalized=term.replace(/\bno (?:cambiables?|reemplazables?)\b/g,'selladas');
 const fields=normalized.split(/\b(?:sin|no(?: quiero| lleva| hace falta)?|excepto|ni)\s+/);
 const wanted=fireSensors(fields[0]);
 const excluded=fireSensors(fields.slice(1).join(' '));
 const only=/\b(?:solo|solamente|unicamente)\b/.test(fields[0]);
 const power=firePower(normalized);
 const unhandled=fields.slice(1).some(x=>/^(?:pilas?|baterias?|alimentacion|red|corriente|co2|gas)\b/.test(x))||
  /\b(?:interconect\w*|autonom\w*|sin central|sin hub|app|notific\w*|wifi|caravana|garaje|cocina|no solo|no solamente)\b/.test(term);
 const conflict=wanted.some(x=>excluded.includes(x))||power.length>1;
 return {wanted,excluded,only,power:power[0],v2:/\bfire\s*protect\s*2\b/.test(term),unhandled,conflict};
}
function lookupRequest(value){
 const normalized=normalize(value);
 const guard=/\b(?:no (?:lo |los |la |las )?(?:anadas?|metas?|agregues?)|sin (?:anadir|agregar|meter)(?:lo|la|los|las)?)\b(?:\s+(?:(?:al|en el) presupuesto|nada))?[.!?]*$/;
 const lead=/^(?:(?:hola|buenas)\s*[,!.]?\s*)?(?:busca(?:me)?|encuentra(?:me)?|muestra(?:me)?|ense[nñ]a(?:me)?|que (?:referencia|modelo) (?:tienes|hay))\b[\s:,-]*/;
 const mixed=/\b(?:y|luego|despues)\s+(?:anade|mete|agrega|presupuesta)\b/;
 if(!lead.test(normalized)&&!guard.test(normalized))return null;
 if(mixed.test(normalized)&&!guard.test(normalized))return '';
 return normalized.replace(lead,'').replace(guard,'').replace(/[;, ]+$/,'').trim();
}
const basicAlarmTerm=/^alarma (?:basica(?:(?: de)? ajax)?|(?:de )?ajax basica)$/;
const hubBasicRef=/^AJ-HUB-[BW]$/i;
const hubPhotoRef=/^AJ-HUB2(?:-(?:2G|4G))?-[BW]$/i;
const sdToken=/\b(?:micro\s*sd|sd)\b/;
const sdNegated=/\b(?:sin|no (?:admite|soporta|tiene)|no (?:dispone|compatible)(?: de| con)?)\s+(?:(?:ranura|slot|tarjeta|grabacion|almacenamiento)(?: (?:de|para|en))?\s+)?(?:micro\s*sd|sd)\b/;
const documentedSd=/\b(?:ranura|slot|admite|soporta|grabacion|almacenamiento)\b[^|;.]{0,34}\b(?:micro\s*sd|sd)\b/;
const cameraColour=(d,colour)=>{
 const token=colour.startsWith('blanc')?'blanc[oa]s?':'negr[oa]s?';
 return new RegExp('\\bcolor(?: de carcasa)?\\s*[:\\-]?\\s*'+token+'\\b|\\bcarcasa\\s+'+token+'\\b|(?:^|[-|·])\\s*'+token+'\\s*(?=$|[-|·])').test(d);
};
const supportsSd=p=>{
 const d=normalize(p.description);
 return !sdNegated.test(d)&&(documentedSd.test(d)||/^AJ-BULLETCAM-5-0400-W$/i.test(p.ref)&&normalize(p.brand)==='ajax');
};
// Match capabilities within one requested part; never combine independently quantified parts.
const movementFeature=/\b(?:movimiento|volumetricos?|pir)\b/;
const glassFeature=/\brotura\s+(?:de\s+)?(?:cristal(?:es)?|vidrio(?:s)?)\b/;
const noMovement=/\b(?:sin|no(?: quiero| necesito)?|excepto)\s+(?:(?:sensor|detector|deteccion)\s+de\s+)?(?:movimiento|volumetricos?|pir)\b/;
const noGlass=/\b(?:sin|no(?: quiero| necesito)?|excepto)\s+(?:(?:sensor|detector|deteccion)\s+de\s+)?rotura\s+(?:de\s+)?(?:cristal(?:es)?|vidrio(?:s)?)\b/;
const explicitCombi=/\bcombi\s*protect\b/;
const combiFeatures=t=>movementFeature.test(t)&&glassFeature.test(t);
const combiWanted=t=>explicitCombi.test(t)||combiFeatures(t)&&!noMovement.test(t)&&!noGlass.test(t);
const combiConflict=t=>/\b(?:exterior(?:es)?|outdoor|cablead\w*|fibra)\b/.test(t)
 || explicitCombi.test(t)&&(noMovement.test(t)||noGlass.test(t))
 || /\b(?:o|u)\b/.test(t)&&combiFeatures(t);
const vibrationWord=/\b(?:vibracion(?:es)?|impacto(?:s)?|golpes?)\b/;
const photoRefusal=()=>/\b(?:(?:pero )?(?:sin|no quiero|no necesito)\s+(?:phod|(?:fotos?|imagenes?)\s+(?:(?:bajo|a) demanda|a peticion))|(?:solo|unicamente)\s+(?:fotos?\s+)?(?:cuando|si)\s+(?:salta|salte|se dispare|se dispara)\s+la alarma)\b/g;
const photoMarked=term=>Boolean(facetas?.request(term)?.photo||/\b(?:detectores?|sensores?)\s+(?:de\s+)?(?:interior(?:es)?|exterior(?:es)?|fuera|dentro)\s+(?:con|de)\s+(?:fotos?|imagenes?|camara)\b/.test(term));
const photoAccess=term=>photoRefusal().test(term);
// The requested item owns the quantity. A recorder mentioned after a camera
// as its target is context, not a second order line or a recorder request.
const cameraHead=/^(?:camaras?|(?:bullet|turret|dome)cam(?:s)?(?=\s|[58]|$)|bullets?|domos?|turrets?|aj-(?:bullet|turret|dome)cam-[a-z0-9-]+)(?=\s|$|[58])/;
const recorderWord=/\b(?:grabador(?:es)?|nvr|dvr)\b|\baj-nvr\d+/;
function cameraRecorderContext(term){
 if(!cameraHead.test(term)||!recorderWord.test(term))return null;
 const negative=/\s+(?:sin (?:un )?|no (?:quiero|necesito) (?:un )?)(?:grabador|nvr|dvr)\s*$/.exec(term);
 if(negative)return {camera:term.slice(0,negative.index).trim(),negative:true};
 const target=/\s+(?:para(?: (?:conectar|acoplar|poner|instalar)(?:las|los)? (?:a|al|en))?|(?:compatibles? )?con|en|al|del)\s+(?:(mi|mis|nuestro|nuestra|nuestros|su|sus|tu|tus|el|los|un|una)\s+)?((?:grabador(?:es)?|nvr|dvr)\b[^;]*|aj-nvr\d+[-a-z0-9]*[^;]*)$/.exec(term);
 const owned=Boolean(target&&/^(?:mi|mis|nuestro|nuestra|nuestros|su|sus|tu|tus)$/.test(target[1]||''));
 return {camera:target?term.slice(0,target.index).trim():'',target:target?.[2]||term,owned,negative:false};
}
function cameraRecorderQuestion(context){
 if(context.owned)return 'El grabador es existente. Indica su referencia exacta y los canales libres para comprobar la ampliación; no se añade otro grabador.';
 return '¿El grabador ya existe o quieres añadir uno al presupuesto? Confirma la referencia y los canales libres si ya lo tienes.';
}
function pick(text,source=data,replaceBrand=false,basicNeedsPhoto=false){
 const q=normalize(text).replace(requestLead,'').replace(/\s+(?:etc\.?|y demas)$/,'').trim();
 const m=qtyRx.exec(q),qty=m?(words[m[1]]??Number(m[1])):1;
 const term=(m?q.slice(m[0].length):q).replace(/^(?:referencia|ref\.?|codigo)\s+/,'').replace(/[.!?]+$/,'');
 const key=compact(term);
 if(!key||qty<1||qty>99)return {title:term||'Partida sin nombre',qty:1,choices:[],pending:'Revisa descripción y cantidad.'};
 const accessory=engineFor(source).cameraAccessoryIntent(term,Boolean(m));
 if(accessory){
  const canonical=accessory.term||term;
  return {kind:'caja-asociada',title:canonical.startsWith('caja')?'Caja de conexiones':'Soporte de cámara',term:canonical,qty,choices:[],pending:accessory.unresolved?'Concreta el soporte y su cámara compatible.':'Elige la cámara a la que corresponde.',quantityMode:accessory.quantityMode,accessoryTarget:accessory.target||'any',accessoryUnresolved:Boolean(accessory.unresolved)};
 }
 const context=cameraRecorderContext(term);
 if(context){
  // Resolve only the camera text and keep its units, exact model, lens and
  // explicit requirements. An unresolved equipment relationship blocks Add.
  const part=context.camera?pick(qty+' '+context.camera,source,replaceBrand,basicNeedsPhoto):null;
  const camera=part&&(part.kind==='camara'||part.kind==='referencia'&&part.choices.length===1&&engineFor(source).cat.get(part.choices[0].ref)?.facts.kind?.value==='camera');
  if(context.negative&&camera)return {...part,kind:'camara',term:context.camera};
  return {...(camera?part:{kind:'camara',title:'Cámaras',qty,choices:[],recommend:false,pending:'Concreta el modelo o tipo de cámara.'}),term:context.camera||term,kind:'camara',
    recorderContext:{owned:context.owned,target:context.target||term,question:cameraRecorderQuestion(context)}};
 }
 const nvr=/\b(?:grabador(?:es)?|nvr)\b/.test(term);
 const ch=/\b(4|8|16|32|cuatro|ocho)\s+canales?\b/.exec(term)?.[1];
 const channels=(words[ch]??Number(ch))||0;
 const brand=replaceBrand?'':/\b(ajax|hikvision|safire|dahua|hiwatch|x-security|uniview|ezviz|reyee)\b/.exec(term)?.[1]??'';
 const required=/\b(4g|2g|phod|co|fibra|hdr)\b/.exec(term)?.[1];
 const demand=facetas?.request(term);
 const noOnDemand=photoAccess(term);
 if(demand&&!demand.noCamera&&photoMarked(term)){
  demand.photo=true;
  const positive=/\b(?:phod|(?:bajo|a) demanda|a peticion)\b/.test(term.replace(photoRefusal(),' '));
  if(noOnDemand&&positive)return {kind:'foto-pendiente',title:'Fotos del detector',term,qty,choices:[],pending:'Confirma si quieres fotos a petición o solo al saltar la alarma.'};
  if(noOnDemand){demand.noDemand=true;demand.demand=false;}
  else if(positive&&!demand.noDemand)demand.demand=true;
 }
 const storage=facetas?.storage(term);
 const profile=detectorProfiles.find(p=>p.intent.test(term));
 const colour=colourConstraint(term);
 if(colour.ambiguous)return {title:'Color por confirmar',qty,kind:'color-pendiente',term,choices:[],pending:'Confirma el color de esta partida.'};
 // A camera family followed by a resolution/colour suffix is a catalogue
 // model shorthand, not a generic camera query. Keep the camera role so the
 // same exact CSV relationship is used for accessories.
 const shorthand=/^(?:camaras?\s+)?(bulletcam|turretcam|domecam)\s*([58])\s*([wb])(?=\s|$)/.exec(term);
 const powerPhrase=/\b(?:consumo|potencia|vatios?)\b/.test(term);
 const cameraAlias=shorthand&&!powerPhrase?'AJ-'+shorthand[1].toUpperCase()+'-'+shorthand[2]+'-'+shorthand[3].toUpperCase():'';
 const sku=source.find(p=>compact(p.ref)===key);
 let kind='general',title=term,candidates=[],pending='',approximate=false,domoAlternatives=false,either=false,genericCamera=false,fire=null;
 const wantsKit=alarmKit.test(term);
 const cellularAlarm=alarmSystem.test(term)&&/\b(?:4g|2g)\b/.test(term);
 const basicAlarm=basicAlarmTerm.test(term);
 const genericPanel=genericAlarmPanel.test(term);
 const asAlarmBase=(brand==='ajax'||cellularAlarm)&&alarmSystem.test(term)&&!wantsKit;
 const explicitHub=/\bhub\s*2\b|\bhub\s*plus\b/.test(term);
 const desc=p=>normalize(p.description+' '+p.family);
 const isCentral=p=>/\bcentrales\b/.test(normalize(p.family))&&/^central\s+(?:receptora|de alarma)/.test(normalize(p.description));
 if(sku){title=sku.ref;candidates=available(sku)?[sku]:[];if(!candidates.length)pending=!(sku.pvp>0)?'PVP no disponible en el catálogo. No se puede presupuestar automáticamente.':'Referencia agotada o sin disponibilidad.';kind='referencia';}
 else if(/^[a-z0-9]{2,9}-[a-z0-9-]+(?:\([a-z0-9]+\))?$/i.test(term)){
  candidates=globalThis.ajaxCoincidencias?.build(source)?.approximateRef(term,source.filter(isProduct))??[];
  approximate=candidates.length>0;
  pending='La referencia no está en el catálogo filtrado.';
 }
 else if(/^(?:sin|no quiero|ya tengo)\b/.test(term)){return null;}
 else if(co2Intent(term)){
  kind='co2';title='Monitor de CO₂ (dióxido de carbono)';
  // A CO₂ monitor is not a CO fire detector. Only select a documented
  // monitor for a plain CO₂ request; hold all extra functions/power constraints.
  const plain=term.replace(/\b(?:detectores?|sensores?|monitores?|medidores?|de|del|co2|dioxido de carbono|ajax|blanc[oa]s?|negr[oa]s?|interior(?:es)?)\b/g,' ').trim();
  if(!plain&&!/\b(?:sin|no|solo|exterior)\b/.test(term)){
   candidates=source.filter(p=>isProduct(p)&&/^AJ-LIFEQUALITY-[BW]$/i.test(p.ref)&&normalize(p.brand)==='ajax'&&
    /\bmonitor\b/.test(normalize(p.description))&&co2Token.test(normalize(p.description)));
  }
  pending='CO₂ es dióxido de carbono, no CO (monóxido). No hay una referencia verificada que cumpla todos los requisitos.';
 }
 else if(wantsKit){
  kind='kit-alarma';title='Kit de alarma'+(brand==='ajax'?' Ajax':'');
  const withPhoto=/\b(?:foto|phod|motioncam)\b/.test(term);
  const wantsAutonomous=/\b(?:autonom\w*|sin corriente|6\s*v)\b/.test(term);
  candidates=source.filter(p=>{
   if(!isProduct(p))return false;
   const d=normalize(p.description+' '+p.ref);
   return /^kit de alarma\b/.test(d)&&(!withPhoto||/\b(?:phod|motioncam|fotodetector)\b/.test(d))&&(wantsAutonomous?/\b(?:autonom\w*|6\s*v)\b/.test(d):!/autonom|BATTERYKIT/i.test(d));
  });
 }
 else if(nvr){
  kind='grabador';title='Grabador'+(channels?' de '+channels+' canales':'')+(brand?' · '+brand.toUpperCase():'');
  if(!channels)pending='¿De cuántos canales?';
  else candidates=source.filter(p=>isProduct(p)&&/^AJ-NVR\d|^DS-7\d|NVR/i.test(p.ref)&&/^grabador nvr\b/i.test(normalize(p.description))&&new RegExp('(?:^|[^0-9])'+channels+'\\s*(?:canales?|ch)\\b').test(normalize(p.description).slice(0,65))&&(!/\bpoe\b/.test(term)||(/\bsin (?:puertos? )?poe\b/.test(term)?poePortCount(p)===0:poePortCount(p)>0)));
 }
 else if(/^switch\b/.test(term)&&/\bpoe\b/.test(term)){
  kind='switch-poe';title='Switch PoE';
  const ports=/\b(\d{1,2})\s+puertos?\b/.exec(term)?.[1];
  const giga=/\b(?:gigas?|gigabit|gigabit ethernet|1\s*gbps|1000\s*mbps)\b/.test(term);
  const topology=switchTopology(term);
  candidates=source.filter(p=>isProduct(p)&&isPoeSwitch(p)&&(!ports||poePortCount(p)===Number(ports))&&(!giga||gigabitPoe(p))&&(!topology.tier||outputTier(p,topology.tier))&&(!topology.input||poweredPoeInput(p)));
  if(!candidates.length)pending='No hay un switch con los puertos PoE'+(giga?' gigabit':'')+' pedidos confirmados en el catálogo.';
 }
 else if(storage?.disk){
  kind='disco';title='Disco'+(storage.capacity?' de '+facetas.storageText(storage.capacity):'');
  if(!storage.capacity)pending='¿De cuántos TB o GB?';
  else candidates=source.filter(p=>{
   if(!isProduct(p))return false;
   const disk=facetas.diskItem(p);
   return disk.type&&disk.capacity===storage.capacity&&(!storage.ssd||disk.type==='ssd')&&(!storage.hdd||disk.type==='hdd')&&disk.refurbished===storage.refurbished;
  });
 }
 else if(basicAlarm){
  kind='central';title=basicNeedsPhoto?'Central de alarma · compatible con foto bajo demanda':'Central de alarma básica';
  candidates=source.filter(p=>isProduct(p)&&normalize(p.brand)==='ajax'&&isCentral(p)&&(basicNeedsPhoto?hubPhotoRef:hubBasicRef).test(p.ref));
  pending=basicNeedsPhoto?'No encontré un Hub 2 compatible disponible en el catálogo filtrado.':'No encontré el Hub básico disponible en el catálogo filtrado.';
 }
 else if(genericPanel||asAlarmBase||/^(?:central(?:es)?|hub(?:\s*2(?:\s*plus)?)?|hubplus)\b/.test(term)){
  kind='central';const h2=/\bhub\s*2\b/.test(term);const plus=/\bplus\b/.test(term);title=h2?'Central Hub 2'+(plus?' Plus':''):('Central de alarma'+(brand==='ajax'?' Ajax':''));
  if(cellularAlarm)title+=' · '+(/\b4g\b/.test(term)?'4G':'2G');
  candidates=source.filter(p=>isProduct(p)&&isCentral(p)&&(!genericPanel||normalize(p.brand).startsWith('ajax'))&&(!explicitHub||(h2&&(/^AJ-HUB2-/i.test(p.ref)&&!plus||/^AJ-HUB2PLUS-/i.test(p.ref)&&plus))||(!h2&&/^AJ-HUBPLUS-/i.test(p.ref))));
 }
 else if(/^(?:sirenas?|teclados?|keypad|home\s*siren|street\s*siren)\b/.test(term)){
  const keypad=/^(?:teclados?|keypad)\b/.test(term);
  kind=keypad?'teclado-alarma':'sirena-alarma';title=keypad?'Teclado de alarma':'Sirena de alarma';
  const outer=/\b(?:exterior|outdoor|street\s*siren)\b/.test(term);
  const inner=/\b(?:interior|home\s*siren)\b/.test(term);
  const plus=/\bplus\b/.test(term),idReader=/\b(?:rfid|lector|tarjetas?)\b/.test(term);
  candidates=source.filter(p=>{
   if(!isProduct(p))return false;
   const d=normalize(p.description),b=normalize(d+' '+p.ref);
   return (keypad?/^teclado\b/:/^sirena\b/).test(d)&&(!outer||/\b(?:exterior|outdoor)\b/.test(b))
    &&(!inner||!(/\b(?:exterior|outdoor)\b/.test(b)&&!/\binterior\b/.test(d)))
    &&(!plus||/plus/.test(b))&&(!idReader||/\b(?:rfid|lector)\b/.test(d));
  });
 }
 else if(!demand?.noCamera&&(demand?.photo||/\bmotion\s*cam(?:outdoor)?\b|\bfotodetector(?:es)?\b|(?:detector(?:es)?|sensor(?:es)?)(?:\s+de\s+movimiento)?\s+(?:con|de)\s+foto/.test(term))){
  kind='foto';title='Detector con foto';
  if(demand?.outside)title+=' · exterior';
  if(demand?.inside)title+=' · interior';
  if(demand?.demand)title+=' · bajo demanda';
  candidates=source.filter(p=>isProduct(p)&&facetas?.item(p).photo&&facetas.satisfies(facetas.item(p),demand));
  if(/\bmotion\s*cam(?:outdoor)?\b/.test(term))candidates=candidates.filter(p=>/MOTIONCAM/i.test(p.ref));
  if(demand?.curtain)candidates=candidates.filter(p=>facetas?.item(p).curtain);
 }
 else if(combiWanted(term)){
  kind='combi-alarma';title='Detector de movimiento y rotura de cristal';
  candidates=combiConflict(term)?[]:source.filter(p=>isProduct(p)&&/^AJ-COMBIPROTECT-[BW]$/i.test(p.ref)&&normalize(p.brand)==='ajax');
  pending=combiConflict(term)?'Confirma las funciones y el tipo de instalación: CombiProtect es un detector combinado de interior e inalámbrico.':'No encontré un detector combinado de movimiento y rotura de cristal en el catálogo filtrado.';
 }
 else if(!noMovement.test(term)&&(/\b(?:detector(?:es)?|sensor(?:es)?)\s+de\s+movimiento\b|\bmotion\s*protect\b|\bdetector(?:es)? pir\b/.test(term)||/\b(?:detectores?|sensores?)\s+(?:de\s+)?(?:interior|exterior)(?:es)?\b/.test(term)||movementFeature.test(term)&&noGlass.test(term))){
  kind='movimiento';title='Detector de movimiento';
  const exterior=/\b(?:exterior|outdoor)\b/.test(term), interior=/\binterior\b/.test(term), plus=/\bplus\b/.test(term);
  candidates=source.filter(p=>isProduct(p)&&/^AJ-(?:MOTIONPROTECT(?:PLUS)?|OUTDOORPROTECT)-[BW]$/i.test(p.ref)&&(!exterior||/^AJ-OUTDOORPROTECT/.test(p.ref))&&(!interior||!/^AJ-OUTDOORPROTECT/.test(p.ref))&&(!plus||/PLUS-/.test(p.ref)));
 }
 else if(profile){
  kind=profile.id;title=profile.title;
  const vibration=profile.id==='apertura'&&vibrationWord.test(term);
  if(profile.id==='apertura'){
   if(/\bventanas?\b/.test(term))title='Detector de ventana'+(vibration?' con vibración':'');
   else if(/\bpuertas?\b/.test(term))title='Detector de puerta'+(vibration?' con vibración':'');
   if(vibration)pending='No encontré un detector de apertura con vibración verificada en el catálogo filtrado.';
  }
  const plus=/\bplus\b|\bdoorprotectplus\b/.test(term);
  const external=/\b(?:exterior|outdoor)\b/.test(term),inside=/\binterior\b/.test(term);
  const wireless=/\b(?:inalambric\w*|jeweller)\b/.test(term),wired=!wireless&&/\b(?:cablead\w*|fibra)\b/.test(term);
  candidates=source.filter(p=>{
   if(!isProduct(p))return false;
   const d=normalize(p.description),body=normalize(d+' '+p.ref+' '+p.family);
   if(!profile.actual.test(d)||(profile.proof&&!profile.proof.test(body)))return false;
   if(profile.id==='cristal'&&(/\bglass\s*protect\b/.test(term)? !/GLASSPROTECT/i.test(p.ref):/\bcombi\s*protect\b|combiprotect|\b(?:movimiento|pir)\b/.test(body)))return false;
   if(plus&&profile.id==='apertura'&&!/\b(?:impacto|inclinacion)\b|doorprotectplus/.test(body))return false;
   if(external&&!/\b(?:exterior|outdoor)\b/.test(body)||inside&&/\b(?:exterior|outdoor)\b/.test(body)&&!/\binterior\b/.test(d))return false;
   if(wireless&&!/\b(?:inalambric\w*|jeweller)\b/.test(body)||wired&&!/\b(?:fibra|cableado)\b/.test(d.split(/\s+-\s+/).slice(0,3).join(' ')))return false;
   return true;
  });
 }
 else if(genericDetector.test(term)){
  kind='detector-ambiguo';title='Detector';pending='¿Qué quieres detectar?';
 }
 else if(fireIntent(term)){
  kind='humo';
  fire=fireRequest(term);
  title=fire.wanted.length?'Detector de '+fire.wanted.map(k=>fireNames[k]).join(' + '):'Detector de incendios';
  if(fire.conflict||fire.unhandled||/\b(?:co2|dioxido de carbono|gas combustible)\b/.test(term))pending='Confirma qué debe detectar y cómo debe funcionar.';
  else if(!fire.wanted.length&&!fire.v2)pending='¿Debe detectar humo, calor o monóxido de carbono?';
  else {
   candidates=source.filter(p=>{
    if(!isProduct(p))return false;
    const f=fireFacts(p);
    return f&&(!fire.v2||f.v2)&&(!fire.power||f.power===fire.power)&&fire.wanted.every(k=>f.sensors.includes(k))&&
      (!fire.excluded.length||f.v2)&&fire.excluded.every(k=>!f.sensors.includes(k))&&
      (!fire.only||f.v2&&f.sensors.length===fire.wanted.length);
   });
   pending='No hay una variante verificada en el catálogo filtrado que cumpla lo pedido.';
  }
 }
 else if(/^camaras?\s+(?:para\s+)?(?:fuera|dentro|exterior(?:es)?|interior(?:es)?)$/.test(term)){
  kind='camara';title='Cámara · '+(/\b(?:fuera|exterior(?:es)?)\b/.test(term)?'exterior':'interior');
  pending='¿Qué cámara necesitas en este grupo? Indica el tipo o la referencia.';
 }
 else if(cameraAlias||/\b(?:domos?|domecam|turret|turretcam|bullets?|bulletcam)\b/.test(term)){
  kind='camara';
  const group=cameraAlias?shorthand[1].toUpperCase():/\b(?:turrets?|turretcam)\b/.test(term)&&!/\bsin\s+turrets?\b/.test(term)?'TURRETCAM':/\b(?:domos?|domecam)\b/.test(term)?'DOMECAM':'BULLETCAM';
  either=/\bbullets? o domos?\b|\bdomos? o bullets?\b/.test(term);
  const remote=/\bzoom (?:optico )?(?:motorizado|remoto|desde (?:el |la )?(?:movil|app))\b/.test(term);
  const optical=remote||/\b(?:varifocal(?:es)?|zoom optico|zoom de verdad)\b/.test(term);
  domoAlternatives=group==='DOMECAM'&&/\bdomos?\b/.test(term)&&!/\b(?:domecam|cupula)\b|\bsin\s+turrets?\b/.test(term);
  title='Cámara '+(group==='DOMECAM'?(domoAlternatives?'domo o turret':'domo'):group==='TURRETCAM'?'turret':'bullet');
  if(either)title='Cámara bullet o domo';
  if(optical){title+=' · '+(remote?'zoom motorizado':'varifocal');pending='No hay una coincidencia verificada con la óptica pedida.';}
  const mp=/\b(\d{1,2})\s*(?:mpx?|megap[ií]xeles?|megapixels?|megas?)\b/.exec(term)?.[1];
  const sdRequested=sdToken.test(term)&&!sdNegated.test(term);
  if(sdRequested){
   title+=' · microSD';
   pending='No encontré una cámara con esos requisitos y ranura microSD verificada.';
  }
  const noSd=sdToken.test(term)&&sdNegated.test(term)&&!/\bsin tarjetas?\s+(?:micro\s*)?sd\b/.test(term);
  candidates=source.filter(p=>{
   if(!isProduct(p))return false;
   if(cameraAlias&&(p.ref.toUpperCase()!==cameraAlias||normalize(p.brand)!=='ajax'||source.filter(r=>r.ref.toUpperCase()===cameraAlias).length!==1))return false;
   const d=normalize(p.description);
   const type=/^AJ-(DOMECAM|TURRETCAM|BULLETCAM)-/i.exec(p.ref)?.[1]?.toUpperCase();
   const isRequestedType=type===group||(domoAlternatives&&type==='TURRETCAM');
   const genericBullet=sdRequested&&group==='BULLETCAM'&&!type&&/^camara(?:s)?\b[^.;|]{0,55}\bbullet\b/.test(d);
   const describedType=/^camara(?:s)?\b[^.;|]{0,42}?\b(bullet|domo|dome|turret)\b/.exec(d)?.[1];
   const form=type||(describedType==='dome'||describedType==='domo'?'DOMECAM':describedType?.toUpperCase()+'CAM');
   const alternate=either&&(form==='DOMECAM'||form==='BULLETCAM');
   if(!(either?alternate:isRequestedType||genericBullet||(optical&&form===group)))return false;
   if(optical&&!/\b(?:varifocal(?:es)?|zoom optico)\b/.test(d))return false;
   if(remote&&!/\b(?:varifocal(?:es)? motorizad[ao]|zoom (?:optico )?(?:motorizado|remoto))\b/.test(d))return false;
   const outside=/\b(?:fuera|exterior(?:es)?|outdoor)\b/.test(term),inside=/\b(?:dentro|interior(?:es)?|indoor)\b/.test(term);
   const area=d.split(/\s+-\s+/).slice(0,8).join(' ');
   if(outside&&(!/\b(?:exterior(?:es)?|outdoor)\b/.test(area)||/\b(?:solo interior|no apta para exterior)\b/.test(area)))return false;
   if(inside&&(!/\b(?:interior(?:es)?|indoor)\b/.test(area)||/\b(?:solo exterior|no apta para interior)\b/.test(area)))return false;
   if(sdRequested&&!supportsSd(p)||noSd&&!sdNegated.test(d))return false;
   if(genericBullet&&colour.value&&!colour.negative&&!cameraColour(d,colour.word))return false;
   if(!mp)return true;
   return type?new RegExp('^AJ-'+type+'-(?:MINI-)?'+mp+'(?:-|$)','i').test(p.ref)
    :new RegExp('(?:^|[^0-9.,])'+mp+'\\s*(?:mpx?|megapixels?|megapixeles?)\\b').test(d);
  });

 }else if(/^camaras?\b/.test(term)){
  // A camera is its own product class. Never search an accessory's description
  // merely because it mentions the camera it is intended for.
  kind='camara';title='Cámaras';genericCamera=true;
  const request=term.replace(/^camaras?\s*/, '');
  const mp=/\b(\d{1,2})\s*(?:mpx?|megapixels?|megapixeles?|megas?)\b/.exec(request)?.[1];
  const outside=/\b(?:exterior(?:es)?|fuera|outdoor)\b/.test(request),inside=/\b(?:interior(?:es)?|dentro|indoor)\b/.test(request);
  const wantsIP=/\bip\b/.test(request),sdRequested=sdToken.test(request)&&!sdNegated.test(request);
  const remainder=request
   .replace(/\b\d{1,2}\s*(?:mpx?|megapixels?|megapixeles?|megas?)\b/g,' ')
   .replace(/\b\d+(?:[.,]\d+)?\s*mm\b/g,' ')
   .replace(/\b(?:de (?:video\s*vigilancia|seguridad)|video\s*vigilancia|cctv|ip|ajax|hikvision|safire|dahua|hiwatch|x-security|uniview|ezviz|reyee|exterior(?:es)?|interior(?:es)?|fuera|dentro|outdoor|indoor|color|blanc[oa]s?|negr[oa]s?|con|sin|tarjetas?|micro\s*sd|sd|lente|optica|de|para)\b/g,' ').trim();
  if(remainder||outside&&inside||/\b(?:sin|no|excepto|menos)\b/.test(request.replace(/\b(?:sin|no|excepto|menos) (?:color )?(?:blanc[oa]s?|negr[oa]s?)\b/g,' '))||sdToken.test(request)&&sdNegated.test(request)){
   pending='Concreta el tipo o las prestaciones de las cámaras para comprobar el catálogo.';
  }else{
   const cat=engineFor(source).cat;
   candidates=source.filter(p=>{
    if(!isProduct(p)||cat.get(p.ref)?.facts.kind?.value!=='camera')return false;
    const d=normalize(p.description),family=normalize(p.family);
    if(/\b(?:accesorios?|repuestos?|pilas?|baterias?|soportes?|cajas?|alimentacion)\b/.test(family))return false;
    if(!/^camara(?:s)?\b/.test(d))return false;
    if(wantsIP&&!/\bip\b/.test(d)&&!/^AJ-(?:BULLETCAM|TURRETCAM|DOMECAM)-/i.test(p.ref))return false;
    if(outside&&(!/\b(?:exterior(?:es)?|outdoor)\b/.test(d)||/\b(?:solo interior|no apta para exterior)\b/.test(d)))return false;
    if(inside&&(!/\b(?:interior(?:es)?|indoor)\b/.test(d)||/\b(?:solo exterior|no apta para interior)\b/.test(d)))return false;
    if(sdRequested&&!supportsSd(p))return false;
    if(mp&&Number(/\b(\d{1,2})\s*(?:mpx?|megapixels?|megapixeles?)\b/.exec(d)?.[1])!==Number(mp))return false;
    return true;
   });
   pending='No hay cámaras con PVP y características verificadas en el catálogo filtrado.';
  }
 }else{
  const ignore=new Set(['de','del','la','el','los','las','para','con','un','una','ajax','equipo','material','por','favor']);
  const terms=normalize(colour.negative?term.replace(/\b(?:sin que sean?|que no sean?|no|sin|excepto|menos)\s+(?:negr[oa]s?|blanc[oa]s?)\b/g,''):term).split(/[^a-z0-9]+/).filter(t=>t.length>=2&&!ignore.has(t)).map(t=>t.length>4?t.replace(/s$/,''):t);
  if(terms.length)candidates=source.filter(p=>isProduct(p)&&terms.every(t=>desc(p).includes(t)||compact(p.ref).includes(t)));
 }
 const lensRequest=/\b(\d+(?:[.,]\d+)?)\s*mm\b/.exec(term)?.[1];
 if(kind==='camara'&&lensRequest)candidates=candidates.filter(p=>{
  const wanted=Number(lensRequest.replace(',','.'));
  const lens=/\blente\s*(\d+(?:[.,]\d+)?)\s*mm\b/.exec(desc(p))?.[1];
  return lens&&Number(lens.replace(',','.'))===wanted;
 });
 if(brand)candidates=candidates.filter(p=>normalize(p.brand).includes(brand));
 if(colour.value){
  const wanted=colour.value;
  const suffix=new RegExp('-'+wanted+'$','i');
  candidates=candidates.filter(p=>{
   const actual=ajaxColour(p)||/\bcolor\s*[:=]?\s*(negr[oa]|blanc[oa])\b/.exec(normalize(p.description))?.[1];
   const evidence=actual&&(/^[BW]$/.test(actual)?actual:colourCode(actual));
   if(!evidence&&!colour.negative&&kind==='camara'&&sdToken.test(term))return cameraColour(normalize(p.description),colour.word);
   if(colour.negative)return Boolean(evidence&&(evidence!==wanted));
   return evidence?evidence===wanted:suffix.test(p.ref)||normalize(p.description).includes(colour.word);
  });
  if(!candidates.length&&colour.negative)pending='No hay una referencia con color verificado que cumpla lo pedido.';
 }
 if(required&&kind!=='humo'&&!(kind==='foto'&&required==='phod'))candidates=candidates.filter(p=>required==='2g'?!/-4g-/i.test(p.ref)&&/gprs/i.test(p.description):normalize(p.ref+' '+p.description).includes(required));
 if(kind==='central'&&!/\b6\s*v\b/.test(term))candidates=candidates.filter(p=>!/-DC6V-/i.test(p.ref));
 if(kind==='central'&&(cellularAlarm||genericPanel)&&!/\b(?:autonom\w*|sin (?:luz|corriente|electricidad)|battery hub|(?<!sin )bateria)\b/.test(term))candidates=candidates.filter(p=>!/^AJ-HUBBP(?:-|$)/i.test(p.ref));
 if(kind==='camara'&&powerPhrase&&/\b\d+(?:[.,]\d+)?\s*(?:w|vatios?)\b/.test(term)){
  candidates=[];pending='Confirma si se refiere al consumo eléctrico o a la referencia de cámara; no se presupone el consumo.';
 }
 if(kind==='camara'&&cameraAlias&&!candidates.length)pending='La referencia '+cameraAlias+' no está disponible con los requisitos indicados. Confirma la referencia, color u óptica; no se sustituye automáticamente.';
 const typedExtra=p=>fire&&fire.wanted.length?fireFacts(p).sensors.length-fire.wanted.length:kind==='central'&&asAlarmBase&&!explicitHub&&!/^AJ-HUB2-/i.test(p.ref)?1:kind==='apertura'&&!/\b(?:plus|impacto|inclinacion)\b|doorprotectplus/.test(term)&&/DOORPROTECTPLUS/i.test(p.ref)?1:0;
 const typeRank=p=>domoAlternatives&&/^AJ-TURRETCAM-/i.test(p.ref)?1:0;
 const all=candidates.sort((a,b)=>typedExtra(a)-typedExtra(b)||(rankStock[a.stock]??2)-(rankStock[b.stock]??2)||typeRank(a)-typeRank(b)||(kind==='foto'&&!demand?.outside?Number(Boolean(facetas?.item(a).outside))-Number(Boolean(facetas?.item(b).outside)):0)||(kind==='foto'&&!demand?.demand?Number(Boolean(facetas?.item(a).demand))-Number(Boolean(facetas?.item(b).demand)):0)||a.pvp-b.pvp||a.ref.localeCompare(b.ref));
 // Prefer white within the same model and availability, without changing the model recommendation.
 if(!colour.value&&kind!=='referencia'){
  const positions=new Map(all.map((p,i)=>[p.ref.toUpperCase(),i]));
  for(let i=0;i<all.length;i++){
   const black=all[i];
   if(ajaxColour(black)!=='B')continue;
   const j=positions.get(black.ref.toUpperCase().replace(/-B$/,'-W'));
   const white=all[j];
   if(j>i&&white&&ajaxColour(white)==='W'&&black.stock===white.stock){
    [all[i],all[j]]=[white,black];
    positions.set(white.ref.toUpperCase(),i);
    positions.set(black.ref.toUpperCase(),j);
   }
  }
 }
 const choices=genericCamera?all:domoAlternatives?[...all.filter(p=>typeRank(p)===0).slice(0,8),...all.filter(p=>typeRank(p)===1).slice(0,4)]:all.slice(0,12);
 return {title,qty,kind,term,channels,brand,approximate,choices:choices.map(p=>({...p,label:kind==='camara'&&sdToken.test(term)&&!sdNegated.test(term)?'Admite microSD · tarjeta no añadida':label(p,kind),form:domoAlternatives?(typeRank(p)?'Turret':'Domo'):''})), options:kind==='detector-ambiguo'?detectorChoice:[],recommend:((asAlarmBase||basicAlarm)&&kind==='central')||/^(?:sirena|teclado)-alarma$/.test(kind)||Boolean(profile)||kind==='referencia'||(kind==='camara'&&!either&&!genericCamera)||kind==='grabador'||kind==='disco'||kind==='movimiento'||kind==='combi-alarma'||kind==='humo'||kind==='co2'||kind==='foto'||(kind==='central'&&/\bhub\s*2\b|\b4g\b/.test(term)),pending:all.length?'':pending||(nvr&&channels===4?'No hay grabadores de 4 canales que cumplan en el catálogo filtrado.':'No encontré coincidencias en el catálogo filtrado.')};
}
function interpret(text,source=data){
 const matcher=globalThis.ajaxCoincidencias?.build(source);
 return matcher?.interpret(text)??{text,changes:[]};
}
function sirenAlternatives(clause,source){
 const explicit=new RegExp('^(?:('+number+')\\s+)?sirenas?(?: de)? (interior|exterior) o (?:('+number+')\\s+)?(?:sirenas?\\s+)?(?:de\\s+)?(interior|exterior)(?:\\s+(ajax|hikvision|safire|dahua|uniview))?$').exec(clause);
 if(!explicit||explicit[2]===explicit[4])return null;
 const alternatives=[[explicit[1],explicit[2]],[explicit[3]??explicit[1],explicit[4]]].map(([amount,location])=>{
  const count=amount?(words[amount]??Number(amount)):1;
  const brand=explicit[5]?' '+explicit[5]:'';
  const part=pick(count+' sirena de '+location+brand,source);
  part.title='Sirena de '+location;
  return part;
 });
 return {title:'Sirena: interior o exterior',kind:'sirena-alternativas',term:clause,qty:1,choices:[],alternatives};
}
// Retention belongs to the design, not to the list of items and quantities.
const rateNumber=String.raw`\d{1,4}(?:[.,]\d{1,3})?`;
const rateUnits=String.raw`(?:mbps|mbit\s*\/\s*s|fps|fotogramas?\s+por\s+segundo)`;
const detachedRate=new RegExp(String.raw`^(?:(?:y|con|de|a)\s+)*(?:(?:al menos|minimo(?: de)?|mas de|hasta)\s+)?`+rateNumber+String.raw`\s*`+rateUnits+String.raw`\b`);
const detachedResolution=new RegExp(String.raw`^(?:(?:y|con|de|a)\s+)*`+rateNumber+String.raw`\s*(?:mpx?|megapixels?|k)(?:\s+de\s+resolucion)?$`);
const inboundRequest=()=>new RegExp(String.raw`(?:(al menos|minimo(?: de)?|mas de|hasta)\s+)?(`+rateNumber+String.raw`)\s*(?:mbps|mbit\s*\/\s*s)\s+(?:de\s+)?(?:entrada|entrantes?|de ancho de banda entrante)\b`,'g');
const retentionPattern=()=>/\b(?:(?:(?:para\s+)?grabar\s+(?:durante\s+)?|(?:guardar|conservar)\s+)(\d{1,3})\s+dias?(?:\s+(?:seguidos|continuos|ininterrumpidos))?|(\d{1,3})\s+dias?\s+de\s+(?:grabacion|retencion|archivo)(?:\s+(?:continua|continuo|por eventos?))?)\b/g;
function resolvePart(part,source,basicNeedsPhoto=false){
 if(!part)return part;
 const engine=engineFor(source);
 const candidate=engine.annotate(part,source);
 return engine.resolveIntent(candidate,q=>{
  const neutral=pick(q,source,false,basicNeedsPhoto);
  return neutral?engine.annotate(neutral,source):null;
 },source);
}
function parse(text,source=data,correct=true){
 const cleaned=pastedRequest(engineFor(source).normalizeText(chemicalNotation(text)));
 let corrected=normalize(String(correct?interpret(cleaned,source).text:cleaned).replace(/\n/g,' ; '));
 // Correct only these words at a product boundary, not text inside a reference.
 corrected=corrected.replace(/\bconm(?=\s+\d{1,3}\s+camaras?\b)/g,'con')
  .replace(/\b(detector(?:es)?|sensor(?:es)?)\s+que\s+(?:haga(?:n)?|saque(?:n)?|tome(?:n)?)\s+fotos?\s+(?:cuando (?:yo )?(?:quiera|se lo pida)|si (?:se lo|lo) pido)\b/g,'$1 con foto bajo demanda')
  .replace(/\by\s+otr[ao]s?\s+(?=(?:un[ao]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d{1,2})\s+(?:camaras?|(?:para\s+)?(?:dentro|fuera))\b)/g,'y ')
  .replace(/(^|\s|[+;,])swith(?=\s+(?:de\s+\d{1,2}\s+puertos?\s+)?poe\b)/g,'$1switch');
 corrected=corrected.replace(/\bsirenamde\b/g,'sirena de').replace(/\bimteriro\b/g,'interior')
  .replace(/(\bsirenas?(?: de)? (?:exterior|interior)\s+y\s+(?:una?|1)\s+)(de\s+(?:exterior|interior)\b)/g,'$1sirena $2');
 // "Alarma Ajax con central Hub 2" specifies the main product, not two.
 corrected=corrected.replace(/\b(?:(?:sistema|equipo) de )?alarma(?: de)? ajax\s+con\s+(?:(?:una?|1)\s+)?((?:central(?: de alarma)?\s+)?hub\s*2(?:\s*plus)?)(?![a-z0-9])/g,'$1 Ajax');
 const corrections=[];
 corrected=corrected.replace(new RegExp('(?:[.;]|^)(?:[ \\t]*(?:ah|oye)[, ]+)?[ \\t]*(?:y\\s+)?al final\\s+(fuera|dentro)\\s+solo\\s+('+number+')(?:\\s*,?\\s+con (?:su|sus) caj(?:a|ita)s?)?(?=\\s*(?:[.;]|$))','g'),(whole,zone,amount)=>{
  corrections.push({zone,amount:words[amount]??Number(amount),box:/\bcaj(?:a|ita)s?\b/.test(whole)});
  return '; ';
 });
 const accessory=new RegExp(String.raw`(?:^|\b(?:y|con)\s+|[;+,]\s*|(?<=\S)\s+(?=sus?\s+(?:cajas?|cajitas?|soportes?)\b))(?:(sus?|las?|los?)\s+)?(cajas?|cajitas?|soportes?)(?:\s+de\s+(conexion(?:es)?|pared|poste|techo))?(?:\s+(compatibles?))?(?:\s+(?:(?:de|para|con)\s+(?:las?\s+)?(camaras?|ellas?)))?(?=\s*(?:[,;.+!?]|\b(?:y|con)\s+|$)|\s+`+implicitAmount+implicitRole+')','g');
 corrected=corrected.replace(accessory,(whole,article,name,mount,compatible,camera,offset,all)=>{
  if(!camera&&!article&&!mount&&!compatible)return whole;
  const inline=/^(?:con\s|\s+sus?\s)/.test(whole)&&Boolean(article&&/^sus?$/.test(article));
  const type=name.startsWith('caj')||mount?.startsWith('conexion')?'caja asociada':'soporte'+(mount?' de '+mount:'')+' asociado';
  const adjacent=new RegExp(String.raw`^\s+`+implicitAmount+implicitRole).test(all.slice(offset+whole.length));
  return '; '+type+(inline?' para la partida anterior':'')+(adjacent?'; ':'');
 });
 // A pasted invoice calculation is not a trusted quantity or price. Hold it before splitting on commas or plus signs.
 if(/(?:^|[^\p{L}\d])\d+(?:[.,]\d+)?\s*(?:€|eur(?:os?)?)?\s*[x×]\s*\d+\s*(?:=|€|eur(?:os?)?\b)|(?:^|\s)\d+[.,]\d+\s*[x×]/u.test(corrected))
  return [{kind:'cantidad-pendiente',title:'Cantidad por revisar',term:corrected,qty:null,choices:[],pending:'Quita los importes y escribe solo el material y sus unidades.',fragment:corrected.slice(0,200)}];
 // Sentence boundaries and decimal separators have different roles.
 // Recording instructions aren't separate charged items. Keep original text for review.
 corrected=corrected.replace(/(?:[.;]|^)[ \t]*(?:(?:quiero )?grabar (?:las )?(?:dos|2|ambas) vistas(?: por separado)?|una sola (?:imagen|vista)|vista panoramica unificada)(?=\s*(?:[.;]|$))/g,'; ');
 corrected=corrected.replace(retentionPattern(),' ');
 // A standalone technical rate is never a quote line. Keep raw requirements for review.
 corrected=corrected.replace(inboundRequest(),' ').replace(/\bcon\s*(?=[;,.!?]|$)/g,'');
 const viewingTail=/\bpara\s+(?:ver(?:los?|las?)?|visualizar(?:los?|las?)?|mostrar(?:los?|las?)?)\s+([^;,.!?+]+)(?=[;,.!?+]|$)/g;
 corrected=corrected.replace(viewingTail,(phrase,tail)=>{
  if(!/\b(?:simultane[ao](?:s|mente)?|a la vez|al mismo tiempo)\b/.test(tail)||
     /\b(?:y|con)\s+(?:(?:\d+|uno?|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+)?(?:camaras?|grabador|nvr|switch|disco|detector|cajas?|soportes?)\b/.test(tail))return phrase;
  return ' ';
 });
 // Remove only complete allocation statements, retaining original quoteText for validation.
 corrected=corrected.split(/([.;!?])/).map(x=>poeSplitSentence().test(x.trim())?'':x).join('');
 const chunks=corrected.replace(/(?<=\d),(?=\d+\s*(?:mbps|mbit\s*\/\s*s|fps|fotogramas?)\b)/g,'.').replace(/(?<=\d),(?=\d+\s*(?:mm|cm|m|tb|gb|teras?|terabytes?|gigas?|gigabytes?|mpx?|megapixels?|v|w|a)\b)/g,'.')
  .replace(/(?<!\bref)[.!?]+(?=\s+|$)/g,' ; ')
  .replace(/\s+(?:etc\.?|y demas)\s*$/,'').split(boundary).flatMap(splitAdjacentItems)
  .map(s=>s.trim()).filter(s=>s&&!detachedRate.test(s)&&!detachedResolution.test(s)&&!/^(?:gracias|muchas gracias|por favor|un saludo|saludos)[.!]*$/.test(s));
 // First recognize roles, then resolve only context that has one clear source.
 const photoShorthand=/\b(?:foto\s*sensor(?:es)?|sensor(?:es)?\s+foto)\b/i;
 const otherBrand=/\b(?:hikvision|safire|dahua|hiwatch|x-security|uniview|ezviz|reyee)\b/;
 const unrelatedPhoto=/\b(?:fotocelulas?|barreras?|crepuscular|luz ambiente)\b/;
 const detachedLocation=/^solo\s+(?:(?:los|las|de)\s+)?(?:(?:de)\s+)?(outdoor|exterior(?:es)?|indoor|interior(?:es)?)$/;
 const eligiblePhoto=s=>photoShorthand.test(s)||facetas?.request(s)?.photo;
 const parts=[];
 for(const text of chunks.slice(0,10)){
  const location=detachedLocation.exec(text);
  const previous=parts.at(-1);
  if(location&&previous&&eligiblePhoto(previous.text)&&!unrelatedPhoto.test(previous.text)){
   previous.text=previous.text+' '+location[1];
   previous.fragment=previous.fragment+', '+text;
  } else if(previous&&/\b(?:camaras?|bulletcam|turretcam|domecam|bullets?|domos?|turrets?)\b/.test(previous.text)&&/^(?:lente |optica )?\d+(?:[.,]\d+)?\s*mm(?: con tarjetas?\s+(?:micro\s*)?sd)?$/.test(text)){
   previous.text+=' '+text;
   previous.fragment+=', '+text;
  } else if(previous&&photoMarked(previous.text)&&photoAccess(text)&&!text.replace(photoRefusal(),' ').trim()){
   previous.text+=' '+text;
   previous.fragment+=', '+text;
  } else if(previous&&fireIntent(previous.text)&&/^(?:(?:sin|ni|no|excepto)\s+(?:humo|calor|temperatura|co\b|monoxido)|(?:(?:con|de)\s+)?(?:pilas?|baterias?)\s+(?:reemplazables?|intercambiables?|cambiables?|recambiables?|sustituibles?|selladas?|integradas?|no (?:cambiables?|reemplazables?))\b|(?:calor|co\b|monoxido)(?:\s+y\s+(?:humo|calor|co\b|monoxido)|$))/.test(text)){
   previous.text+=' '+text;
   previous.fragment+=', '+text;
  } else if(previous&&engineFor(source).detachedRequirement(previous.text,text)){
   previous.text+=' '+text;
   previous.fragment+=', '+text;
  } else parts.push({text,fragment:text});
 }
 const prepared=parts.map(({text,fragment})=>({...readClauseQuantity(text),fragment}));
 const panelIntent=clause=>{
  const term=clause.replace(requestLead,'').replace(qtyRx,'');
  if(alarmKit.test(term)||alarmSystem.test(term)||/^(?:central(?:es)?|hub)\b/.test(term))return true;
  return /^aj-hub(?:-|2-|plus-)/.test(term)&&!/\b(?:batt|dummy)\b/.test(term);
 };
 const panels=prepared.filter(x=>!x.quantityIssue&&panelIntent(x.text));
 const photoRequirement=clause=>{
  const term=clause.replace(requestLead,'').replace(qtyRx,'');
  const d=facetas?.request(term);
  return !/^(?:sin|no quiero|ya tengo|ya tenemos)\b/.test(term)&&!d?.noCamera&&!unrelatedPhoto.test(term)&&
   Boolean(photoMarked(term)||/\bmotion\s*cam|\bfotodetector\w*\b|\bfoto\s*sensor(?:es)?\b|\bsensor(?:es)?\s+foto\b|\bphod\b/.test(term));
 };
 const basicNeedsPhoto=panels.length===1&&basicAlarmTerm.test(panels[0].text.replace(requestLead,'').replace(qtyRx,''))&&prepared.some(x=>photoRequirement(x.text));
 const panel=panels.length===1?pick(panels[0].text,source,false,basicNeedsPhoto):null;
 const alarmContext=Boolean(panel&&['central','kit-alarma','referencia'].includes(panel.kind));
 const ajaxAlarm=alarmContext&&(panel.brand?panel.brand==='ajax':panel.choices.length>0&&panel.choices.every(p=>/^ajax(?: systems)?$/i.test(p.brand)));
 const result=prepared.flatMap(({text,fragment,quantityIssue})=>{
  let clause=text;
  const inline=clause.endsWith(' para la partida anterior');
  if(inline)clause=clause.replace(/ para la partida anterior$/,'');
  clause=clause.replace(new RegExp('^('+number+')\\s+(?:para\\s+)?(dentro|fuera)$'),'$1 camaras $2');
  if(/^(?:sin|no quiero|ya tengo|ya tenemos)\b/.test(clause))return null;
  if(quantityIssue)return {kind:'cantidad-pendiente',title:'Cantidad por revisar',term:fragment,qty:null,choices:[],pending:'Confirma las unidades en esta partida.',fragment};
  const alternate=sirenAlternatives(clause,source);
  if(alternate)return alternate;
  const shorthand=photoShorthand.test(clause)&&!unrelatedPhoto.test(clause);
  const onDemand=/\b(?:bajo demanda|a demanda|a peticion|phod)\b/.test(clause);
  if(panels.length>1&&photoRequirement(clause))
   return {kind:'grupo-pendiente',title:'Detector con foto por asignar',term:fragment,qty:null,choices:[],pending:'Indica con qué central van estos detectores.',fragment};
  if(shorthand&&(alarmContext||onDemand||/\bajax\b/.test(clause))&&!otherBrand.test(clause)){
   clause=clause.replace(photoShorthand,'detectores con foto');
   if(ajaxAlarm&&!/\bajax\b/.test(clause))clause+=' Ajax';
  }
  const scope=/\s+en total$/.test(clause)?'total':/\s+(?:extras?|adicionales?|m[aá]s)$/.test(clause)?'extra':'';
  if(scope)clause=clause.replace(/\s+(?:en total|extras?|adicionales?|m[aá]s)$/,'');
  if(alarmContext||prepared.some(p=>/^(?:detectores?|sensores?|volumetricos?)\b/.test(p.text.replace(qtyRx,'')))){
   const q=qtyRx.exec(clause),prefix=q?q[0]:'',term=clause.slice(prefix.length);
   const volume=/^volumetricos?(?: (?:para |de )?(dentro|fuera|interior(?:es)?|exterior(?:es)?))?$/.exec(term);
   if(volume)clause=prefix+'detectores de movimiento'+(volume[1]?(/^(?:fuera|exterior)/.test(volume[1])?' exterior':' interior'):'');
   else if(/^(?:de )?(?:apertura|puertas?|ventanas?)(?:\s+(?:con|sin)\s+(?:vibracion(?:es)?|impacto(?:s)?|golpes?))?$/.test(term))
    clause=prefix+'detector '+(term.startsWith('de ')?term:'de '+term);
  }
  const part=pick(clause,source,false,basicNeedsPhoto);
  if(part&&scope)part.scope=scope;
  if(part){part.fragment=fragment;if(inline&&part.kind==='caja-asociada')part.inline=true;}
  return part;
 }).filter(Boolean);
 const zoneOf=p=>{
  if(p.kind!=='camara')return '';
  const out=/\b(?:fuera|exterior(?:es)?|outdoor)\b/.test(p.term), inside=/\b(?:dentro|interior(?:es)?|indoor)\b/.test(p.term);
  return out===inside?'':out?'fuera':'dentro';
 };
 for(const update of corrections){
  const found=result.filter(p=>zoneOf(p)===update.zone);
  if(found.length!==1||update.amount<1||update.amount>99||corrections.filter(t=>t.zone===update.zone).length!==1){
   result.push({kind:'cantidad-pendiente',title:'Cantidad de cámaras por confirmar',term:update.zone,qty:null,choices:[],pending:'Confirma a qué grupo de cámaras se aplica el cambio.'});
  }else{
   const camera=found[0], row=result.indexOf(camera);
   camera.qty=update.amount;
   if(update.box&&!result[row+1]?.inline)result.splice(row+1,0,{kind:'caja-asociada',title:'Caja de conexiones',term:'caja asociada',qty:1,choices:[],pending:'Elige primero la cámara.',inline:true});
  }
 }
 if(chunks.length>10)result.push({title:'Resto de la lista',qty:1,choices:[],pending:'Divide este pedido en dos búsquedas.'});
 const cameraParts=result.filter(x=>x.kind==='camara');
 const recParts=result.filter(x=>x.kind==='grabador');
 const routed=chunks.some(x=>/\b(?:para|al|en)\s+(?:el\s+)?(?:primero|segundo|tercero|cuarto|otro|grabador\s*\d+)\b/.test(x));
 if(routed&&cameraParts.length&&recParts.length){
  result.push({kind:'asignacion-pendiente',title:'Reparto de cámaras por revisar',qty:null,choices:[],pending:'Indica cuántas cámaras van a cada grabador antes de añadir.'});
 }
 const cameras=cameraParts.reduce((a,x)=>a+x.qty,0);
 const rec=result.find(x=>x.kind==='grabador');
 if(rec&&recParts.length===1&&rec.channels&&cameras>rec.qty*rec.channels){rec.choices=[];rec.pending='La cantidad de cámaras supera los canales del grabador.';}
 return engineFor(source).resolveBasket(result.map(p=>resolvePart(p,source,basicNeedsPhoto)));
}

// A clarification is a single alarm-detector line, not a second order.
const detectorEditKinds=new Set(['detector-ambiguo','apertura','movimiento','foto','combi-alarma','inundacion','cortina','cristal','humo']);
function clarifyDetector(previous,answer,source,currentQty,selected){
 if(!detectorEditKinds.has(previous?.kind)||previous.scope)return {error:'Corrige esta petición en el texto principal.'};
 let text=normalize(answer).replace(requestLead,'').trim();
 if(!text)return {error:'Escribe qué debe detectar.'};
 if(/[€;\n]/.test(String(answer))||/\b(?:euros?|precio|presupuesto|maximo|tope|total|extras?|adicionales?)\b/.test(text))return {error:'Describe solo este detector. Los límites, kits y precios se revisan en el texto principal.'};
 const explicit=readClauseQuantity(text);if(explicit.quantityIssue)return {error:'Confirma las unidades.'};
 text=explicit.text;const q=qtyRx.exec(text),qty=q?(words[q[1]]??Number(q[1])):currentQty;
 if(!Number.isInteger(qty)||qty<1||qty>99)return {error:'Confirma las unidades.'};
 let body=q?text.slice(q[0].length):text;
 const change=engineFor(source).refineDetector(previous,body,selected);
 if(change?.error)return {error:change.error};
 if(change?.text)body=change.text;
 else if(/^(?:de |para )?(?:puertas?|ventanas?|apertura|cortina|movimiento|humo|calor|inundacion|fuga de agua|rotura de cristal)\b/.test(body))body='detector de '+body.replace(/^(?:de |para )/,'');
 else if(/^(?:con )?(?:foto|fotos|camara)\b/.test(body))body='detector con '+body.replace(/^con /,'');
 else if(/^volumetricos?\b/.test(body))body=body.replace(/^volumetricos?\b/,'detector de movimiento').replace(/\bpara dentro\b/,'interior').replace(/\bpara fuera\b/,'exterior');
 if(previous.kind==='detector-ambiguo'&&!change?.text){
  const qualifiers=previous.term.replace(/^(?:detectores?|sensores?)\b/,'').replace(/\bpara\s+(?:(?:el|la)\s+)?(?:portal|garaje|entrada|nave|local|casa|vivienda)\b/,'').trim();
  if(qualifiers)body+=' '+qualifiers;
 }
 const parts=parse(qty+' '+body,source,!change?.text);
 if(parts.length!==1||!detectorEditKinds.has(parts[0].kind)||parts[0].scope||parts[0].kind==='detector-ambiguo')return {error:'Indica una sola función: apertura, movimiento, foto, humo, cortina, cristal o agua.'};
 const part=change?.text?engineFor(source).verifyCorrection(parts[0],change):parts[0];
 if(!part.choices.length)return {error:part.pending||'No hay coincidencia verificada.'};
 return {part};
}

// A central correction cannot add a kit or change another detector line.
function isPanelProduct(product){return Boolean(product&&/\bcentrales\b/.test(normalize(product.family))&&/^central\s+(?:receptora|de alarma)/.test(normalize(product.description)));}
function centralEditPart(part){return Boolean(part&&!part.scope&&(part.kind==='central'||part.kind==='referencia'&&part.choices.length===1&&isPanelProduct(part.choices[0])));}
function clarifyCentral(previous,answer,source,currentQty,needsPhoto=false){
 if(!centralEditPart(previous)||!Number.isInteger(currentQty)||currentQty<1||currentQty>99)return {error:'Corrige esta petición en el texto principal.'};
 let body=normalize(answer).replace(requestLead,'').trim();
 if(!body)return {error:'Indica el modelo o si necesitas 2G o 4G.'};
 if(/[€;\n]/.test(String(answer))||/\b(?:euros?|precio|presupuesto|maximo|tope|total|extra|adicionales?|kit|pack)\b/.test(body))return {error:'Describe solo esta central. Los kits, importes y otros equipos se revisan en el texto principal.'};
 const explicit=readClauseQuantity(body);if(explicit.quantityIssue)return {error:'Confirma las unidades en el selector.'};
 body=explicit.text;const q=qtyRx.exec(body);if(q){if((words[q[1]]??Number(q[1]))!==currentQty)return {error:'Cambia las unidades de la central en su casilla.'};body=body.slice(q[0].length);}
 const priorBrands=new Set(previous.choices.map(p=>normalize(p.brand)).filter(Boolean));
 const previousBrand=normalize(previous.brand||(priorBrands.size===1?[...priorBrands][0]:''));
 const colour=colourConstraint(previous.term||'');
 const previousColour=colour.value&&!colour.negative?colour.value:previous.kind==='referencia'?ajaxColour(previous.choices[0]):undefined;
 const answerColour=colourConstraint(body);
 const hasColour=answerColour.value;
 if(answerColour.ambiguous||answerColour.negative)return {error:'Confirma el color de la central.'};
 const simpleColour=/^(?:color )?(?:blanc[oa]|negr[oa])$/.test(body);
 if(simpleColour){
  const exact=previous.kind==='referencia'&&previous.choices[0];
  body=normalize(exact&&ajaxColour(exact)?exact.ref.replace(/-[BW]$/i,'-'+hasColour):String(previous.term||'central').replace(colourToken,'').trim()+' '+(hasColour==='B'?'negra':'blanca'));
 }
 // A short answer fills in the missing kind/connectivity, not unspecified material.
 if(/^(?:de )?(?:2g|4g|gprs)\b/.test(body))body='central de alarma '+body.replace(/^de /,'');
 else if(/^(?:basica|basico)(?:(?: de)? ajax)?(?: (?:blanc[oa]|negr[oa]))?$/.test(body))body='alarma basica ajax';
 const photoAnswer=/^(?:con )?(?:foto(?:s)?(?: bajo demanda| a demanda)?|phod)$/i.test(body);
 if(photoAnswer)body='hub 2';
 if(/^(?:sin luz|sin corriente|sin electricidad|autonoma)$/.test(body))body='central '+body;
 if(!/^(?:central(?:es)?|hub(?:\s*2(?:\s*plus)?)?|hubplus|alarma(?:s)?|aj-hub[a-z0-9-]+$)/.test(body))return {error:'Indica central básica, Hub 2, 2G, 4G o una referencia comprobable.'};
 if(/\b(?:sin luz|sin corriente|sin electricidad|autonom\w*)\b/.test(body)&&!/^aj-hub[a-z0-9-]+$/i.test(body))return {error:'Indica la referencia de la central autónoma o la alimentación que necesitas. No elegiré una central de red por defecto.'};
 if(!hasColour&&previousColour&&!/^aj-hub[a-z0-9-]+$/i.test(body)&&!basicAlarmTerm.test(body))body+=' '+(previousColour==='B'?'negra':'blanca');
 if(previousBrand==='ajax'&&!/\bajax\b/.test(body)&&!/^aj-hub[a-z0-9-]+$/i.test(body)&&!basicAlarmTerm.test(body))body+=' Ajax';
 const result=parse(currentQty+' '+body,source);
 if(result.length!==1||!centralEditPart(result[0]))return {error:'Indica solo una central o modelo; los demás equipos se añaden desde el texto principal.'};
 const part=result[0];
 const all=part.choices.filter(isPanelProduct);
 if(!all.length)return {error:part.pending||'No hay una central confirmada con esos requisitos.'};
 // Known compatible Hub 2 family only when the quote needs photo verification; never silently accept Hub original.
 if(needsPhoto||photoAnswer||previous.requiresPhotoPanel){
  part.choices=all.filter(p=>hubPhotoRef.test(p.ref));
  if(!part.choices.length)return {error:'El Hub original no admite MotionCam. Indica una Hub 2 compatible; no he cambiado los detectores.'};
 }else part.choices=all;
 if(photoAnswer||previous.requiresPhotoPanel)part.requiresPhotoPanel=true;
 if(basicAlarmTerm.test(body)&&(hasColour||previousColour)){part.choices=part.choices.filter(p=>ajaxColour(p)===(hasColour||previousColour));if(!part.choices.length)return {error:'No encontré esa central básica en el color solicitado.'};}
 const models=new Set(part.choices.map(p=>normalize(p.ref).replace(/-[bw]$/i,'')));
 // If only the colour varies, the existing white-default rule applies. Different cellular versions are not equivalent.
 if(models.size>1&&!/\b(?:2g|4g)\b/.test(body)&&part.kind!=='referencia')part.recommend=false;
 return {part};
}

const documentedKit='AJ-HUB2KIT4G-DP-PHOD-W', documentedKitDetector='AJ-MOTIONCAM-HDR-PHOD-W';
const documentedPanels=new Set(['AJ-HUB-W','AJ-HUB2-4G-W',documentedKit]);
function checkBundle(lines){
 if(lines.some(x=>/^AJ-HUB-[BW]$/.test(x.ref))&&lines.some(x=>/^AJ-KEYPAD(?:PLUS|COMBI|TOUCHSCREEN|OUTDOOR)-(?:B|W|GRA)$/.test(x.ref)))return {error:'El Hub original 2G no admite este teclado con lector. Elige Hub 2 compatible.'};
 if(lines.some(x=>hubBasicRef.test(x.ref))&&lines.some(x=>/^AJ-MOTIONCAM/i.test(x.ref)))
  return {error:'El Hub original no admite MotionCam. Revisa la central o el detector.'};
 if(lines.some(x=>/^AJ-HUB2(?:-2G|-4G)?-[BW]$/i.test(x.ref)||x.ref===documentedKit)&&lines.some(x=>/^FIBRA-DOORPROTECT(?:PLUS)?-/i.test(x.ref)))
  return {error:'La central Hub 2 no admite el DoorProtect Fibra cableado. Revisa la central o el detector.'};
 const panels=lines.filter(x=>documentedPanels.has(x.ref));
 if(panels.length!==1||panels[0].qty!==1)return {lines};
 const panel=panels[0];
 if(panel.ref!==documentedKit)return {lines};
 const cameras=lines.filter(x=>x.ref===documentedKitDetector);
 const totalLines=lines.filter(x=>x.scope==='total');
 if(totalLines.some(x=>x.ref!==documentedKitDetector))
  return {error:'Revisa a qué detectores se refiere la cantidad total del kit.'};
 if(!cameras.length)return {lines};
 if(cameras.length!==1||!cameras[0].scope)
  return {error:'El kit trae 2 MotionCam HDR PhOD. Indica si las unidades son en total o extra.'};
 const item=cameras[0], inKit=2;
 if(item.scope==='total'&&item.qty<inKit)return {error:'El kit ya incluye 2 detectores, más que el total solicitado.'};
 const extra=item.scope==='total'?item.qty-inKit:item.qty;
 return {lines:lines.flatMap(x=>x===item?(extra?[{...x,qty:extra}]:[]):[x]),note:'Incluye 2 · Añadir '+extra+' · Total '+(inKit+extra)};
}

// The filtered catalog carries both models; the suffix -S- distinguishes Superior.
const baselineBulletHlvf=/^AJ-BULLETCAM-(?:5|8)-HLVF-[BW]$/i;
const genericMountRequest=term=>term==='soporte asociado';
function boxes(camera,source,request='caja'){
 if(!camera)return [];
 if(genericMountRequest(request))return [
  ...boxes(camera,source,'caja asociada').map(p=>({...p,accessoryGroup:'Cajas de conexiones'})),
  ...boxes(camera,source,'soporte de montaje asociado').map(p=>({...p,accessoryGroup:'Soportes de montaje'})),
 ];
 // Same direction and exact IDs as Explorer's Compatibles, never reverse links.
 const refs=globalThis.hxRelatedRefs?.(camera)??String(camera.related_products||'').split(/[,;|]+/);
 const id=ref=>String(ref||'').trim().toUpperCase();
 const links=new Set(refs.map(id).filter(Boolean));
 const mount=request.startsWith('soporte'), location=/\b(?:pared|poste|techo)\b/.exec(request)?.[0];
 const mountCam=/^AJ-MOUNTCAM-[AB]([12])-[BW]$/i;
 const wallFits=(b,description)=>!location||new RegExp('\\b'+location+'\\b').test(description)||
   (mount&&location==='pared'&&mountCam.test(b.ref)&&/^ajax(?: systems)?$/.test(normalize(b.brand)));
 const type=(b,d)=>{
  if(/^(?:switch|conmutador|detector|sensor|contacto magnetico|bateria|pila|camara|grabador|nvr|fuente|inyector)\b/.test(d))return '';
  const explorer=globalThis.hxCompatFunctionalType?.({...b,name:b.ref})?.key;
  if(explorer==='cajas_cctv'||/^(?:caja de conexiones|caja conexiones|junction box)\b/.test(d))return 'caja';
  if(explorer==='soportes'||/^(?:soporte|bracket|wall mount)\b/.test(d))return 'soporte';
  return '';
 };
 return source.flatMap(b=>{
  if(!b?.ref||!links.has(id(b.ref))||id(b.ref)===id(camera.ref)||!Number.isFinite(b.pvp)||b.pvp<=0)return [];
  const d=normalize(b.description), model=mount&&mountCam.exec(b.ref);
  if(type(b,d)!==(mount?'soporte':'caja')||!wallFits(b,d))return [];
  if(model&&(baselineBulletHlvf.test(camera.ref)||model[1]==='1'&&/-HLVF(?:-|$)/i.test(camera.ref)))return [];
  return [{...b,exactRelation:true,match:(mount?'Soporte de montaje':'Caja de conexiones')+' · relacionado con '+camera.ref+' en el CSV'}];
 }).sort((a,b)=>(rankStock[a.stock]??2)-(rankStock[b.stock]??2)||a.pvp-b.pvp);
}
// The atomic Add uses the same requirements and directional CSV lookups as
// discovery. A draft belongs to its selected evidence, not a stale snapshot.
function validateDraftPlan(plan,current){
 const fail=reason=>({ok:false,reason});
 if(!Array.isArray(plan)||!plan.length||plan.length>20||!Array.isArray(current))return fail('No se pudo verificar el borrador.');
 const catalog=engineFor(current);
 const index=new Map(),groups=new Map();
 for(const r of current){const key=String(r.ref).trim().toUpperCase();if(index.has(key))index.set(key,null);else index.set(key,r);}
 const get=ref=>index.get(String(ref).trim().toUpperCase());
 for(const line of plan){
  if(!line?.key||groups.has(line.key)||!line.part||!line.selected||!Number.isInteger(line.qty)||line.qty<1||line.qty>99)return fail('Revisa las partidas y sus unidades.');
  groups.set(line.key,line);
 }
 const verified=[];
 for(const line of plan){
  const before=line.selected,now=get(before.ref),part=line.part;
  const no=reason=>fail(before.ref+': '+reason+' Conserva el borrador y vuelve a comprobar la partida.');
  if(!now||!available(now)||Math.round(now.pvp*100)!==Math.round(before.pvp*100))return no('El PVP, stock o referencia ha cambiado.');
  if(line.parent){
   const parent=groups.get(line.parent),camera=parent&&get(parent.selected.ref);
   if(!camera||parent===line||part.kind!=='caja-asociada'||!['camara','referencia'].includes(parent.part.kind)||!/^camara\b/.test(normalize(camera.description))||part.accessoryUnresolved||!matchesCameraGroup(parent.part,part.accessoryTarget,camera)||part.quantityMode!=='explicit'&&parent.qty!==line.qty||!boxes(camera,current,part.term).some(x=>x.ref===now.ref&&x.stock!=='unavailable'))return no('La relación de compatibilidad del CSV ha cambiado o no está verificada.');
  }else if(part.kind==='caja-asociada')return no('No hay una cámara asignada.');
  else{
   // Recheck the explicit typed requirements, even when the description is unchanged.
   const typed=catalog.resolveIntent({...part,qty:line.qty,choices:[now]},()=>null,current);
   if(!typed.choices.some(x=>x.ref===now.ref))return no('La referencia no cumple los requisitos actuales.');
   // All pre-existing model/technology/brand constraints remain binding.
   const evidenceChanged=['description','brand','family'].some(k=>String(before[k]??'')!==String(now[k]??''));
   if(evidenceChanged){
    const checked=resolvePart(pick(line.qty+' '+part.term,current),current);
    if(!checked?.choices?.some(x=>x.ref===now.ref))return no('Han cambiado las prestaciones del catálogo.');
   }
  }
  verified.push({...now,qty:line.qty,scope:part.scope||''});
 }
 const bundle=checkBundle(verified);
 return bundle.error?fail(bundle.error):{ok:true,lines:bundle.lines};
}
// Resolve only a unique intended group; do not infer a group from accessory
// catalogue words or choose one of multiple equally plausible camera groups.
function matchesCameraGroup(p,target,selected){
 if(!target||target==='any')return true;
 const lexical={
  domo:/\b(?:domos?|domecam)\b/i,
  turret:/\b(?:turrets?|turretcam)\b/i,
  bullet:/\b(?:bullets?|bulletcam)\b/i
 }[target];
 const model={domo:/DOMECAM/i,turret:/TURRETCAM/i,bullet:/BULLETCAM/i}[target];
 return Boolean(lexical?.test(p.term)||p.kind==='referencia'&&model?.test(selected?.ref||p.choices?.[0]?.ref||''));
}
function associateCameraAccessories(parts){
 const cameraPart=p=>p.kind==='camara'||(p.kind==='referencia'&&p.choices.length===1&&/^camara\s+(?:ip|bullet|turret|domo|dome)\b/.test(normalize(p.choices[0].description))&&isProduct(p.choices[0]));
 const cameras=parts.filter(cameraPart), associations=new Map();
 for(let i=0;i<parts.length;i++){
  const p=parts[i],previous=parts[i-1];
  if(p.kind!=='caja-asociada'||p.accessoryUnresolved)continue;
  const matching=cameras.filter(c=>matchesCameraGroup(c,p.accessoryTarget));
  const parent=matching.length===1?matching[0]:p.inline&&previous&&matching.includes(previous)?previous:null;
  if(parent)associations.set(p,parent);
 }
 return associations;
}
if(typeof module!=='undefined'&&module.exports)module.exports={pick,parse,interpret,unitTotal,boxes,pastedRequest,checkBundle,clarifyDetector,clarifyCentral,readInstalled,installedConstraint,validateDraftPlan,associateCameraAccessories};
if(typeof window!=='undefined')window.HXA_VALIDATE_PLAN=validateDraftPlan;

if(typeof document==='undefined')return;
const $=id=>document.getElementById('hxaDraft'+id);
const dialog=$('Dialog'),open=$('Open'),form=$('Form'),input=$('Text'),out=$('Results'),notice=$('Notice'),footer=$('Footer'),total=$('Total'),add=$('Add');
if(!dialog||!open||!form)return;
let state=[],source=[],pins=new Map(),priceCaps=[],installed=[],quoteText="",installedError="";
// These are requested quote limits, not catalogue filters or final prices.
// Owned items describe a system, not quote lines.
function readInstalled(value){
 const owned=[];
 const declaresOwned=/^(?:(?:el cliente|la clienta)\s+(?:ya\s+)?tiene|(?:ya\s+)?ten(?:go|emos))\b/;
 const asks=/^(?:ahora\s+)?(?:necesit(?:o|amos|a)|quier(?:o|e)|querria)\b/;
 const requestLead=/^(?:ahora\s+)?(?:necesit(?:o|amos|a)|quier(?:o|e)|querr[ií]a)\b\s*/iu;
 const query=pastedRequest(value).split(/[;\n]+|(?<!\bref)[.!?]+(?=\s+|$)|\s+y\s+(?=(?:ahora\s+)?(?:necesit(?:o|amos|a)|quier(?:o|e)|querr[ií]a)\b)/iu).flatMap(text=>{
  const clause=normalize(text);
  if(declaresOwned.test(clause)){owned.push(clause);return [];}
  return [{text:text.trim(),asks:asks.test(clause)}];
 });
 return {query:owned.length?query.map(x=>x.asks?x.text.replace(requestLead,''):x.text).filter(Boolean).join(' ; '):value,owned};
}
function installedConstraint(owned,query,items,cameras,newRecorders){
 const recorders=owned.filter(x=>/\b(?:grabador(?:es)?|nvr|dvr)\b/.test(x)||/\baj-nvr\d+/.test(x));
 if(cameras&&recorders.length){
  if(recorders.length!==1||newRecorders||/\b(?:sustituir|reemplazar|cambiar)\b/.test(normalize(query)))
   return 'Aclara qué cámaras se añaden o sustituyen y en qué grabador.';
  if(/\bpara (?:otro sistema|otra instalacion|otro grabador)\b/.test(normalize(query)))
   return 'Indica qué cámaras van al otro sistema y cuáles al grabador actual.';
  const record=recorders[0];
  if(/\bgrabadores\b/.test(record)||(record.match(/\baj-nvr\d+[-a-z0-9]*/g)||[]).length>1)
   return 'Indica cuántas cámaras van a cada grabador instalado.';
  if(/\ben total\b/.test(normalize(query)))
   return 'Indica cuántas cámaras nuevas quieres añadir, sin contar las que ya tienes.';
  const asNum=m=>m?(words[m[1]]??Number(m[1])):null;
  const amount=number;
  const total=asNum(new RegExp('\\b('+amount+')\\s+canal(?:es)?(?!\\s+(?:libres?|ocupados?))\\b').exec(record));
  const free=asNum(new RegExp('\\b('+amount+')\\s+canal(?:es)?\\s+libres?\\b').exec(record));
  const occupied=asNum(new RegExp('\\b('+amount+')\\s+(?:canal(?:es)?\\s+)?ocupados?\\b').exec(record));
  const usedCameras=asNum(new RegExp('\\b('+amount+')\\s+camaras?\\b').exec(record));
  const used=occupied??usedCameras;
  if((total!==null&&(free>total||used>total||free!==null&&used!==null&&free+used!==total))||(occupied!==null&&usedCameras!==null&&occupied!==usedCameras))
   return 'Los datos del grabador no cuadran. Confirma los canales libres.';
  if(total!==null&&cameras>total)
   return 'Si van al grabador actual, '+cameras+' cámaras superan sus '+total+' canales.';
  const available=free??(total!==null&&used!==null?total-used:null);
  if(available===null)return 'Si van al grabador actual, ¿cuántos canales libres quedan?';
  if(cameras>available)return 'Pides '+cameras+' cámaras y el grabador actual tiene '+available+(available===1?' canal libre.':' canales libres.');
 }
 const photoDevices=items.filter(x=>x.ref===documentedKitDetector||/^AJ-MOTIONCAM/i.test(x.ref)&&facetas?.item(x).photo);
 const hubs=owned.filter(x=>/\b(?:central(?:es)?|hub)\b/.test(x)||/\baj-hub/.test(x));
 if(photoDevices.length&&hubs.length){
  const installedRefs=hubs.flatMap(h=>Array.from(h.matchAll(/(?<![a-z0-9-])aj-hub(?:2(?:-4g)?|2plus|plus|bp(?:-v2)?)?-[bw](?![a-z0-9-])/g),m=>m[0]));
  const pluralHubs=hubs.some(h=>/\b(?:dos|tres|cuatro|[2-9])\s+(?:hubs?|centrales)\b|\b(?:hubs|centrales)\b/.test(h));
  if(hubs.length!==1||installedRefs.length>1||pluralHubs||items.some(x=>documentedPanels.has(x.ref)||/^AJ-HUB(?:-|2-|PLUS-)/.test(x.ref)))
   return 'Indica con qué central se usarán los detectores con foto.';
  if(/(?<![a-z0-9-])aj-hub-[bw](?![a-z0-9-])/.test(hubs[0]))return 'El Hub original que ya tienes no admite ese MotionCam.';
  if(photoDevices.some(x=>x.ref!==documentedKitDetector))return 'Confirma la compatibilidad del detector con la central instalada antes de añadir.';
  if(/(?<![a-z0-9-])aj-hub2-[bw](?![a-z0-9-])/.test(hubs[0]))return 'Hub 2 2G identificado. Comprueba la versión de firmware y la compatibilidad con MotionCam HDR PhOD antes de añadir.';
  if(!/(?<![a-z0-9-])aj-hub2-4g-[bw](?![a-z0-9-])/.test(hubs[0]))return 'Confirma el modelo de la central instalada antes de añadir los detectores con foto.';
 }
 return '';
}
function readPriceCaps(value){
 const caps=[];
 const money=/(?:\b(?:con|de|por)[ \t]+)?(?:\b(?:un[ \t]+)?m[aá]xim[oa](?:[ \t]+de)?|\bhasta|\bno[ \t]+m[aá]s[ \t]+de|\b(?:que[ \t]+)?no[ \t]+pas(?:e|en)[ \t]+de|\btope(?:[ \t]+de)?|\bpresupuesto[ \t]+(?:m[aá]ximo|de)(?:[ \t]+de)?)[ \t]+(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[,.]\d{1,2})?)[ \t]*(?:€|euros?\b|EUR\b)(?:[ \t]+(en[ \t]+total|por[ \t]+(?:unidad|c[aá]mara)|cada[ \t]+un[ao]))?/giu;
 const query=pastedRequest(value).replace(money,(whole,amount,scope)=>{
  caps.push(amount+' €'+(scope?' '+scope.toLowerCase():''));
  return ' ';
 });
 return {query,caps};
}

const el=(tag,text,className)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;if(className)a.className=className;return a;};
const stock=p=>({available:'Disponible',low:'Stock bajo',unknown:'Stock por confirmar',unavailable:'Agotada'})[p.stock]||'';
let lookupOnly=false;
function reset(){lookupOnly=false;state=[];source=[];priceCaps=[];installed=[];quoteText='';installedError='';out.replaceChildren();notice.textContent='';footer.hidden=true;add.disabled=true;out.scrollTop=0;}
function fechaCatalogoAsistente(){
 const el=$('CatalogDate'),cache=window.HX_CATALOGO_CACHE;if(!el)return;
 const ts=Date.parse(cache?.generatedAt),stale=['fallback','browser'].includes(cache?.source);
 el.hidden=!stale||!Number.isFinite(ts);el.textContent='';
 if(!el.hidden){const date=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'}).format(new Date(ts));el.textContent='⚠️ Precios y stock del '+date;}
}
window.addEventListener('hx:price-catalog-ready',fechaCatalogoAsistente);
window.addEventListener('hx:catalogo-fin-carga',fechaCatalogoAsistente);
open.onclick=()=>{reset();pins.clear();input.value='';fechaCatalogoAsistente();dialog.showModal();$('Title').focus({preventScroll:true});};
$('Close').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{reset();pins.clear();input.value='';open.focus({preventScroll:true});});
input.addEventListener('input',reset);
function chosen(s){const ref=s?.select?.value;return ref?s.part.choices.find(p=>p.ref===ref)??null:null;}
function units(s){return !s?NaN:s.qty?Number(s.qty.value):s.part?.kind==='caja-asociada'&&s.part.quantityMode==='explicit'?s.part.qty:units(s.parent);}
function quantities(){
 const line=s=>{const p=chosen(s),q=units(s);return p&&p.stock!=='unavailable'&&Number.isInteger(q)&&q>=1&&q<=99?{...p,qty:q,scope:s.part.scope||''}:null;};
 return state.flatMap(s=>{
  if(!s.alternativeRows)return [line(s)];
  const chosenRows=s.alternativeRows.filter(r=>r.checkbox.checked);
  return chosenRows.length?chosenRows.map(line):[null];
 });
}
// Preview only: no inferred compatibility or automatic addition of batteries.
function powerReview(text, lines){
 const q=normalize(text);
 const offGrid=/\b(?:sin (?:acceso a (?:la )?)?(?:corriente|red electrica|suministro electrico|enchufe)|no (?:hay|tiene|tenemos) (?:corriente|luz|red electrica))\b/.test(q);
 const hasCentral=lines.some(p=>/^AJ-HUB/i.test(p.ref)||/^central (?:de alarma|receptora)\b/.test(normalize(p.description)));
 const exactBP=lines.filter(p=>p.ref==='AJ-HUBBP-W');
 const hasAlarmIntent=/\b(?:alarma|hub|central receptora)\b/.test(q);
 if(offGrid&&(hasCentral||hasAlarmIntent)){
  if(exactBP.length&&!lines.some(p=>p.ref==='SF-BATT-75V-3200WH'))
   return {hold:'¿Tiene una alimentación compatible ya instalada o necesitas incluirla?'};
  return {hold:'Sin red eléctrica: confirma la central y su alimentación antes de añadir.'};
 }
 if(exactBP.length&&!lines.some(p=>p.ref==='SF-BATT-75V-3200WH'))
  return {note:'Hub BP: alimentación no incluida.'};
 return {};
}
// Physical cameras consume sockets; independently recorded views consume channels.
function recordingReview(rows,quote,capacity,recorders){
 if(!recorders)return '';
 const request=normalize(quote);
 const separate=/\b(?:grabar (?:las )?(?:dos|2|ambas) vistas|(?:dos|2|ambas) vistas (?:por separado|independientes?))\b/.test(request);
 const combined=/\b(?:una sola (?:imagen|vista)|panorama unico|vista panoramica unificada)\b/.test(request);
 if(separate&&combined)return 'Confirma si necesitas una panorámica única o grabar las dos vistas por separado.';
 let cameras=0,channels=0,unverified=false,checkPair=false;
 for(const {product,qty} of rows){
  if(!product||!qty)continue;
  const desc=normalize(product.description);
  const two=/\b(?:dos|2)\s+(?:canales? de video|vistas|flujos(?: de video)?)\s+independientes?\b/.test(desc);
  const single=/\b(?:un solo canal de video|una sola salida de video|panorama cosido en (?:una sola imagen|un solo flujo))\b/.test(desc);
  const multi=two||/\b(?:doble lente|doble sensor|dos lentes|2 lentes|multisensor|doble vista)\b/.test(desc);
  cameras+=qty;channels+=qty;
  if(!multi)continue;
  if(two&&separate&&!single){channels+=qty;checkPair=true;}
  else if((single&&!two)&&!separate)continue;
  else unverified=true;
 }
 if(recorders===1&&capacity&&channels>capacity&&channels>cameras)
  return cameras+' cámaras físicas · '+channels+' canales para grabar las vistas · '+capacity+' disponibles en el grabador.';
 if(unverified||separate&&!checkPair)return 'Confirma si el modelo entrega una panorámica única o dos vistas de grabación independientes.';
 if(checkPair)return 'Confirma que el grabador admite las dos vistas de la cámara como canales independientes.';
 return '';
}
// A playable stream cannot verify an analytics event or its notification.
function recorderEventReview(rec,query,raw){
 if(!rec)return '';
 const clean=t=>normalize(t).replace(/\b(?:sin|no necesito|no quiero)\s+(?:(?:alertas?|avisos?)\s+de\s+)?(?:cruce de linea|deteccion de personas?|avisos? de personas?)\b/g,'');
 const text=clean(raw);
 const line=/\b(?:cruce de linea|cuando (?:una )?persona cruce|cuando alguien cruce)\b/.test(text);
 const person=/\b(?:avisos? de personas?|deteccion de personas?|avise (?:si|cuando) (?:pasa|entra|cruza) (?:una )?persona)\b/.test(text);
 const product=chosen(rec);
 const desc=normalize(product?.description);
 const gigabitPorts=/\b(?:puertos?|bocas?)\s+(?:rj45\s+)?poe\+?\s+(?:giga(?:bit)?|1\s*gbps)\b/;
 const recTerm=normalize(rec.part.term);
 const wholeNvrOnly=!/\b(?:switch|conmutador)\b/.test(normalize(query));
 if((gigabitPorts.test(recTerm)||wholeNvrOnly&&gigabitPorts.test(normalize(query)))&&product&&!gigabitPoe(product)){
  if(/\bpuertos?\s+(?:rj45\s+)?poe\+?\s+(?:de\s+)?10\s*\/\s*100\s*(?:mbps|ethernet)\b/.test(desc))
   return 'No cumple: los puertos PoE del grabador son 10/100, no gigabit.';
  return 'Confirma la velocidad de los puertos PoE del grabador, no solo la del enlace de red.';
 }
 if(!line&&!person)return '';
 const event=line?'cruce de línea':'aviso de persona';
 const onlyMotion=/\b(?:solo (?:deteccion de )?movimiento|sin analitica(?: de video)?)\b/.test(desc);
 const wantsOnboard=/\b(?:cruce de linea|deteccion de personas?|analitica)\s+(?:en el|en)\s+(?:nvr|grabador)\b/.test(text);
 const cameraOnly=/\b(?:solo eventos? de (?:la )?camara|sin analitica (?:en (?:el )?grabador|integrada)|solo evento de camara)\b/.test(desc);
 if(wantsOnboard&&cameraOnly&&!/\b(?:cruce de linea|analitica|deteccion de personas?) en (?:el )?(?:nvr|grabador)\b/.test(desc))return 'No cumple: el evento viene de la cámara; se pidió análisis en el grabador.';
 const explicitlyAbsent=line?/\bsin cruce de linea\b/.test(desc):/\bsin deteccion de personas?\b/.test(desc);
 if(explicitlyAbsent||onlyMotion&&!/\b(?:cruce de linea|deteccion de personas?)\b/.test(desc))
  return 'No cumple '+event+': detectar movimiento o grabar vídeo no equivale al aviso solicitado.';
 if(/\b(?:ya tengo camaras?|camaras? instaladas?|camaras? existentes?|camaras? onvif|camaras? de otra marca)\b/.test(text))
  return 'Para verificar '+event+', indica el modelo de las cámaras existentes. Grabar vídeo no confirma que llegue el aviso.';
 return 'Confirma '+event+' y su aviso con el modelo exacto de cámara y grabador.';
}
function retentionReview(all,raw){
 const text=normalize(raw);
 const days=[...new Set([...text.matchAll(retentionPattern())].map(m=>Number(m[1]||m[2])))];
 if(!days.length)return '';
 if(days.length!==1||!days[0])return 'Confirma cuántos días de grabación necesitas.';
 const need=days[0]+' días';
 const continuous=/\b(?:24\s*\/\s*7|grabacion continua|dias seguidos|dias continuos|dias ininterrumpidos)\b/.test(text);
 const eventOnly=/\b(?:por eventos?|solo (?:por |con )?movimiento)\b/.test(text);
 if(!continuous||eventOnly)return 'Para verificar '+need+', confirma si la grabación es continua o por eventos y cuánto espacio ocupa.';
 const rates=[...new Set([...text.matchAll(/\b(\d{1,3}(?:[.,]\d{1,3})?)\s*(?:mbps|mbit\/s)\s+(?:totales (?:de grabacion|grabados)|de media total grabada)\b/g)].map(m=>Number(m[1].replace(',','.'))))];
 if(rates.length!==1||!rates[0])return 'Para verificar '+need+' de grabación continua, indica el bitrate medio total grabado (Mbps).';
 const disks=all.flatMap(p=>{
  const d=facetas?.diskItem(p);
  return d?.type?[{capacity:d.capacity,qty:p.qty}]:[];
 });
 if(!disks.length||disks.some(d=>!(d.capacity>0)))return 'Confirma el almacenamiento disponible para '+need+' de grabación.';
 const mirror=/\b(?:en espejo|raid\s*1|archivo duplicado)\b/.test(text);
 const count=disks.reduce((n,d)=>n+d.qty,0);
 if(mirror&&count!==2)return 'Confirma el par de discos y su capacidad en espejo para '+need+'.';
 const upperTB=(mirror?Math.min(...disks.map(d=>d.capacity)):disks.reduce((n,d)=>n+d.qty*d.capacity,0))/1000;
 const required=rates[0]*0.0108*days[0];
 const fmtTB=n=>n.toLocaleString('es-ES',{maximumFractionDigits:3})+' TB';
 if(required>upperTB+1e-8){
  return need+' necesitan '+fmtTB(required)+' antes de margen; con los discos elegidos el máximo nominal'+(mirror?' en espejo':'')+' es '+fmtTB(upperTB)+'.';
 }
 return 'Para '+need+': '+fmtTB(required)+' estimados antes de margen. Confirma la capacidad utilizable'+(count>1?' y el modo de los discos':'')+'.';
}
// Inbound load is not output bandwidth, channel count, recording rate or live decode.
function videoRateReview(rec,recorders,raw){
 const text=normalize(raw);
 if(!/\b(?:nvr|grabador)\b/.test(text)&&!rec)return '';
 const inbound=[...text.matchAll(inboundRequest())];
 if(inbound.length){
  const product=rec&&chosen(rec);
  const desc=normalize(product?.description);
  const documented=[...desc.matchAll(/\b(?:ancho de banda (?:total )?(?:de entrada|entrante)|(?:entrada|entrante)\s*:)\s*:?\s*(?:hasta\s+)?(\d{1,4}(?:[.,]\d{1,3})?)\s*(?:mbps|mbit\s*\/\s*s)\b/g)].map(m=>Number(m[1].replace(',','.')));
  const negated=/\b(?:sin|no quiero|no necesito|no hace falta|en vez de)\b/.test(text);
  if(negated||recorders!==1||documented.length!==1||!product)return 'Confirma el ancho de banda de entrada del grabador; no basta con el dato de salida.';
  for(const [,qualifier,value] of inbound){
   const required=Number(value.replace(',','.'));
   if(!required)return 'Confirma el ancho de banda de entrada solicitado.';
   if(documented[0]<required||qualifier==='mas de'&&documented[0]===required)
    return 'No cumple: el grabador admite '+documented[0]+' Mbps de entrada; se pidieron '+(qualifier==='mas de'?'más de ':'')+required+' Mbps.';
  }
 }
 const wantsFullView=text.split(/[;,.!?]/).some(clause=>{
  const view=/\b(?:ver(?:los?|las?)?|visualizar(?:los?|las?)?|mostrar(?:los?|las?)?|en directo|vista en vivo)\b/.exec(clause);
  if(!view||/\b(?:no necesito|no quiero|sin necesidad de)\b/.test(clause.slice(0,view.index)))return false;
  const detail=clause.slice(view.index).split(/\s+y\s+(?=(?:\d+|uno?|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(?:camaras?|grabador|nvr|switch|disco|detector)\b)/)[0];
  return /\b(?:simultane[ao](?:s|mente)?|a la vez|al mismo tiempo)\b/.test(detail)&&/\b(?:resolucion (?:completa|maxima|original)|(?:senal|flujo) principal|\d{1,2}\s*(?:mpx?|megapixels?|k|fps)\b)/.test(detail);
 });
 if(wantsFullView)
  return 'Confirma cuántas señales principales puede mostrar a la vez el grabador a esa resolución y fps. La salida HDMI no confirma esa capacidad.';
 return '';
}
// A stated split allocates existing cameras, not additional order lines.
// Only accept a complete, unambiguous sentence containing both destinations.
function poeSplitSentence(){
 const endpoint='(?:al|en el)\\s+(grabador|nvr|switch)';
 const amount='('+number+')\\s+(?:camaras?\\s+)?(?:(?:van|conectadas?)\\s+)?'+endpoint;
 return new RegExp('^(?:repart[oe]\\s*:?\\s*|de esas\\s+)?'+amount+'\\s+y\\s+'+amount+'$');
}
function poeSplitReview(raw, cameraRows, rec, recorders, switches){
 const text=normalize(raw);
 const rx=poeSplitSentence();
 const matches=text.split(/[.;!?]+/).map(x=>rx.exec(x.trim())).filter(Boolean);
 if(!matches.length)return null;
 if(matches.length!==1||!rec||recorders!==1||switches.length!==1||units(switches[0])!==1)
  return 'Confirma el reparto en un grabador y un switch concretos.';
 const [,first,dst1,second,dst2]=matches[0];
 const names=[dst1==='nvr'?'grabador':dst1,dst2==='nvr'?'grabador':dst2];
 const amounts=[words[first]??Number(first),words[second]??Number(second)];
 if(names[0]===names[1]||amounts.some(n=>!Number.isInteger(n)||n<0||n>99))
  return 'Confirma el reparto de cámaras entre el grabador y el switch.';
 const count=cameraRows.reduce((n,r)=>n+r.qty,0);
 const distribution=names[0]==='grabador'?amounts:[amounts[1],amounts[0]];
 const summary='Reparto: '+distribution[0]+' al grabador y '+distribution[1]+' al switch.';
 if(distribution[0]+distribution[1]!==count)return summary+' No coincide con las '+count+' cámaras del presupuesto.';
 const products=[chosen(rec),chosen(switches[0])];
 for(let i=0;i<2;i++){
  const name=i?'switch':'grabador', ports=products[i]?poePortCount(products[i]):null;
  if(ports!==null&&distribution[i]>ports)return summary+' No cumple: '+distribution[i]+' cámaras para '+ports+' puertos PoE del '+name+'.';
 }
 if(products.some(p=>!p||poePortCount(p)===null))return summary+' Confirma los puertos PoE de ambas referencias.';
 // Only use explicitly documented PoE maxima and total budgets. Never use general input consumption.
 const watts=(p,rx)=>{
  const facts=[...normalize(p?.description).matchAll(rx)].map(m=>Number(m[1].replace(',','.')));
  return facts.length===1&&facts[0]>0?facts[0]:null;
 };
 const cameraRefs=new Set(cameraRows.map(r=>r.product?.ref));
 if(cameraRefs.size===1&&cameraRows[0]?.product){
  const max=watts(cameraRows[0].product,/\bconsumo maximo poe\s*:?\s*(\d{1,3}(?:[.,]\d+)?)\s*w\b/g);
  let verified=Boolean(max);
  for(let i=0;i<2;i++){
   if(!distribution[i])continue;
   const name=i?'switch':'grabador';
   const port=watts(products[i],/\bpotencia poe maxima por puerto\s*:?\s*(\d{1,3}(?:[.,]\d+)?)\s*w\b/g);
   const total=watts(products[i],/\bpresupuesto poe total\s*:?\s*(\d{1,4}(?:[.,]\d+)?)\s*w\b/g);
   if(max&&port&&max>port)return summary+' No cumple: '+max+' W por cámara frente a '+port+' W por puerto del '+name+'.';
   if(max&&total&&max*distribution[i]>total)return summary+' No cumple: '+Number((max*distribution[i]).toFixed(2))+' W frente a '+total+' W PoE totales del '+name+'.';
   verified=verified&&Boolean(port&&total);
  }
  if(verified)return summary+' Puertos y potencia nominal documentada suficientes; falta confirmar estándar PoE y compatibilidad de red.';
 }
 // A port count alone does not establish power, PoE standard, or network interoperability.
 return summary+' Puertos suficientes; falta confirmar potencia por puerto y total, estándar PoE y compatibilidad de red.';
}
function refresh(){
 for(const row of state){
  if(!row.centralQuestion)continue;
  const q=centralQuestionState(row);
  row.centralQuestion.summary.textContent=q||'Corregir central';
  row.centralQuestion.question.textContent=q||'¿Qué quieres cambiar de esta central?';
 }
 for(const s of state){if(s.caption){const n=units(s);s.caption.textContent=s.part.quantityMode==='explicit'?'Referencia · cantidad independiente':'Referencia · '+(n>0?n+' uds., una por cámara':'una por cámara');}}
 const all=quantities(),ready=all.length>0&&all.every(Boolean);
 const cameraRows=state.filter(s=>s.part.kind==='camara'||/^camaras? ip\b/.test(normalize(chosen(s)?.description)))
  .map(s=>({product:chosen(s),qty:units(s)||0}));
 const cameras=cameraRows.reduce((n,r)=>n+r.qty,0);
 const nvrs=state.flatMap(s=>{
  const product=chosen(s);
  const description=normalize(product?.description);
  if(s.part.kind!=='grabador'&&!/^grabador nvr\b/.test(description))return [];
  const capacity=Number(/^grabador nvr\s*[-|·:]?\s*(\d{1,3})\s*(?:canales?|ch)\b/.exec(description)?.[1])||s.part.channels||0;
  return [{capacity,qty:s.qty?(units(s)||0):s.part.qty}];
 });
 const capacity=nvrs.reduce((n,rec)=>n+rec.capacity*rec.qty,0);
 const recordings=recordingReview(cameraRows,quoteText,capacity,nvrs.reduce((n,r)=>n+r.qty,0));
 const conflict=Boolean(cameras&&nvrs.length&&nvrs.every(x=>x.capacity)&&capacity&&cameras>capacity);
 const bundle=ready?checkBundle(all):{};
 installedError=installedConstraint(installed,quoteText,all.filter(Boolean),cameras,nvrs.length);
 const switches=state.filter(s=>s.part.kind==='switch-poe'||isPoeSwitch(chosen(s)));
 let poeNotice='';
 const rec=state.find(s=>s.part.kind==='grabador'||/^grabador nvr\b/.test(normalize(chosen(s)?.description)));
 const allocation=poeSplitReview(quoteText,cameraRows,rec,nvrs.reduce((n,r)=>n+r.qty,0),switches);
 if(cameras&&nvrs.length===1&&!switches.length&&/\bcon (?:puertos? )?poe\b/.test(rec?.part.term||'')){
  const ports=chosen(rec||{})?poePortCount(chosen(rec)):null;
  if(ports!==null&&ports<cameras)poeNotice='Conexión directa: '+cameras+' cámaras para '+ports+' puertos PoE del grabador. Confirma la alimentación de las restantes.';
  else poeNotice='Confirma la alimentación y potencia PoE del grabador antes de añadir.';
 }
 if(cameras&&switches.length){
  const sw=switches.length===1&&units(switches[0])===1?chosen(switches[0]):null;
  const ports=sw?poePortCount(sw):null;
  const partial=/\b(?:externamente|alimentacion externa|alimentacion aparte|no todas|por separado)\b/.test(normalize(quoteText));
  if(nvrs.length&&rec&&((chosen(rec)&&poePortCount(chosen(rec))>0)||/\bcon (?:puertos? )?poe\b/.test(rec.part.term||'')))
   poeNotice='Confirma cuántas cámaras se alimentarán desde el grabador y cuántas desde el switch.';
  else if(!sw||partial)poeNotice='Confirma qué cámaras se alimentarán desde cada switch.';
  else if(ports!==null&&ports<cameras)poeNotice='Si todas van al switch: '+cameras+' cámaras para '+ports+' puertos PoE. Confirma la alimentación.';
  else poeNotice='Confirma los puertos PoE utilizables y la potencia antes de añadir.';
 }
 if(allocation)poeNotice=allocation;
 if(!poeNotice)poeNotice=switches.map(s=>switchTopologyHold(s.part,chosen(s))).find(Boolean)||'';
 const events=recorderEventReview(rec,quoteText,input.value);
 const videoRate=videoRateReview(rec,nvrs.reduce((n,r)=>n+r.qty,0),input.value);
 const retention=retentionReview(all.filter(Boolean),input.value);
 const power=powerReview(quoteText,all.filter(Boolean));
 const correctionPending=state.some(s=>s.correctionPending);
 const recorderContextHold=state.find(s=>s.part.recorderContext)?.part.recorderContext.question||'';
 for(const row of state)if(row.contextConfirm)row.contextConfirm.disabled=!canConfirmNewRecorder(row);
 add.disabled=lookupOnly||Boolean(recorderContextHold)||correctionPending||!ready||conflict||Boolean(bundle.error)||priceCaps.length>0||Boolean(installedError)||Boolean(poeNotice)||Boolean(recordings)||Boolean(events)||Boolean(videoRate)||Boolean(retention)||Boolean(power.hold);
 total.textContent=(correctionPending?'Aplica o cancela la corrección pendiente.':'')||(recorderContextHold?'Pendiente de confirmar el grabador.':'')||bundle.error||recordings||events||videoRate||retention||installedError||poeNotice||power.hold||(
  conflict?cameras+' cámaras · '+capacity+' canales':ready?[bundle.note,power.note,fmt(unitTotal(bundle.lines))+' PVP'].filter(Boolean).join(' · '):'');

}
const correctionExamples={
 'detector-ambiguo':'Ej.: apertura de puerta con vibración',
 apertura:'Ej.: sin vibración, negro, puerta o ventana',
 movimiento:'Ej.: exterior, doble tecnología, negro',
 foto:'Ej.: bajo demanda, solo con alarma, exterior',
 'combi-alarma':'Ej.: solo movimiento, rotura de cristal',
 humo:'Ej.: humo y calor, batería sellada',
 cortina:'Ej.: exterior, interior, sin cámara',
 cristal:'Ej.: detector de rotura de cristal',
 inundacion:'Ej.: detector de inundación'
};
function detectorClarifier(s){
 if(!state.includes(s)||!detectorEditKinds.has(s.part.kind)||s.part.scope)return;
 const unknown=s.part.kind==='detector-ambiguo';
 const box=el('details',undefined,'hxad-clarification'),summary=el('summary',unknown?'Responder a la pregunta':'Corregir partida');
 const field=el('input');field.type='text';field.placeholder=correctionExamples[s.part.kind]||'Ej.: negro, exterior';field.setAttribute('aria-label',unknown?'Qué quieres detectar':'Nueva descripción del detector');
 const label=el('label');label.append(el('span',unknown?'¿Qué quieres detectar?':'¿Qué quieres cambiar de «'+s.part.title+'»?'),field);
 const help=el('p',unknown?'Especifica el tipo de detector y, si lo sabes, sus características.':'Escribe solo el cambio que necesitas o un modelo distinto. Se conservan las unidades y las demás partidas salvo que indiques otras unidades.','hxad-correction-help');
 const btn=el('button','Aplicar');btn.type='button';btn.className='hxad-primary';
 const cancel=el('button','Cancelar');cancel.type='button';
 const msg=el('p',undefined,'hxad-note');msg.setAttribute('role','status');
 box.append(summary,label,help,btn,cancel,msg);s.card.append(box);
 field.addEventListener('input',()=>{s.correctionPending=Boolean(field.value.trim());msg.textContent='';refresh();});
 cancel.onclick=()=>{field.value='';s.correctionPending=false;box.open=false;msg.textContent='';refresh();summary.focus();};
 function apply(){
  const current=s.qty?units(s):s.part.qty;
  const changed=clarifyDetector(s.part,field.value,source,current,chosen(s));
  if(changed.error){msg.textContent=changed.error;s.correctionPending=true;refresh();return;}
  s.part=changed.part;s.correctionPending=false;pins.delete(s.key);draw(s);refresh();s.select?.focus();
 }
 btn.onclick=apply;field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});
}
function currentPhotoNeed(){return state.some(row=>row.part.kind==='foto'||/^AJ-MOTIONCAM/i.test(chosen(row)?.ref||''));}
function centralQuestionState(s){
 const panel=chosen(s), one=state.filter(row=>centralEditPart(row.part)).length===1;
 const photo=one&&(currentPhotoNeed()||s.part.requiresPhotoPanel);
 if(!panel)return photo?'¿Qué Hub compatible con detectores de foto necesitas: 2G o 4G?':'¿Qué central necesitas: básica, Hub 2, 2G o 4G?';
 if(photo&&hubBasicRef.test(panel.ref))return 'El Hub original no admite MotionCam. ¿Quieres una Hub 2 compatible?';
 return '';
}
function centralClarifier(s){
 if(!state.includes(s)||!centralEditPart(s.part))return;
 const box=el('details',undefined,'hxad-clarification'),summary=el('summary','Corregir central');
 const field=el('input');field.type='text';field.placeholder='Ej.: Hub 2 4G blanca, o 2G negra';field.setAttribute('aria-label','Nueva descripción de la central');
 const question=el('span','¿Qué quieres cambiar de esta central?'),label=el('label');label.append(question,field);
 const help=el('p','Indica el modelo, la conexión (2G o 4G) o el color. Las otras partidas no cambian.','hxad-correction-help');
 const btn=el('button','Aplicar');btn.type='button';btn.className='hxad-primary';const cancel=el('button','Cancelar');cancel.type='button';
 const msg=el('p',undefined,'hxad-note');msg.setAttribute('role','status');
 box.append(summary,label,help,btn,cancel,msg);s.card.append(box);
 s.centralQuestion={summary,question,field};
 field.addEventListener('input',()=>{s.correctionPending=Boolean(field.value.trim());msg.textContent='';refresh();});
 cancel.onclick=()=>{field.value='';s.correctionPending=false;box.open=false;msg.textContent='';refresh();summary.focus();};
 function apply(){
  const current=s.qty?units(s):s.part.qty;
  const one=state.filter(row=>centralEditPart(row.part)).length===1;
  if(!one&&currentPhotoNeed()){msg.textContent='Confirma primero a qué central van los detectores con foto en el texto principal.';s.correctionPending=true;refresh();return;}
  const changed=clarifyCentral(s.part,field.value,source,current,one&&currentPhotoNeed());
  if(changed.error){msg.textContent=changed.error;s.correctionPending=true;refresh();return;}
  s.part=changed.part;s.correctionPending=false;pins.delete(s.key);draw(s);refresh();s.select?.focus();
 }
 btn.onclick=apply;field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});
}
function contextNewRecorderPart(s){
 const ctx=s.part.recorderContext;
 if(!ctx||ctx.owned||s.part.scope||! /^(?:grabador(?: nvr)?|nvr)(?: de)? (?:4|8|16|32) canales?$/.test(ctx.target))return null;
 const part=resolvePart(pick('1 '+ctx.target,source),source);
 return part?.kind==='grabador'&&part.choices.length?part:null;
}
function canConfirmNewRecorder(s){
 return !!contextNewRecorderPart(s)&&!lookupOnly&&!installed.some(x=>recorderWord.test(x))&&
  state.filter(row=>row.part.kind==='camara'||row.part.kind==='referencia'&&row.part.choices.some(item=>engineFor(source).cat.get(item.ref)?.facts.kind?.value==='camera')).length===1&&
  !state.some(row=>row.part.kind==='grabador'||row.part.kind==='referencia'&&row.part.choices.some(item=>engineFor(source).cat.get(item.ref)?.facts.kind?.value==='nvr')||/^grabador nvr\b/.test(normalize(chosen(row)?.description)));
}
function confirmNewRecorder(s){
 if(!canConfirmNewRecorder(s))return;
 const rec=contextNewRecorderPart(s),q=units(s),selected=chosen(s);
 if(!Number.isInteger(q)||q<1||q>99){s.contextConfirm?.focus();return;}
 if(selected)pins.set(s.key,{ref:selected.ref});
 const {recorderContext,...camera}=s.part;
 s.part={...camera,qty:q};
 draw(s);
 const row={part:rec,key:'grabador|confirmado|'+s.key,card:el('section',undefined,'hxad-card'),parent:null};
 state.splice(state.indexOf(s)+1,0,row);draw(row);s.card.after(row.card);
 refresh();row.select?.focus();
}
function draw(s){
 const p=s.part,card=s.card;card.replaceChildren();
 s.select=s.qty=s.caption=s.alternativeRows=s.centralQuestion=s.contextConfirm=null;
 card.className=p.choices.length?'hxad-card hxad-card-ready':'hxad-card hxad-card-pending';
 card.append(el('h3',p.title));
 if(p.recorderContext){
  const help=el('p',p.recorderContext.question,'hxad-note');
  help.setAttribute('role','status');card.append(help);
  if(contextNewRecorderPart(s)){
   const confirm=el('button','Añadir también 1 grabador');confirm.type='button';
   confirm.onclick=()=>confirmNewRecorder(s);s.contextConfirm=confirm;card.append(confirm);
  }
 }
 if(p.alternatives){
  card.className='hxad-card hxad-card-pending';
  card.append(el('p','Marca una opción o las dos.','hxad-note'));
  s.alternativeRows=p.alternatives.map((part,index)=>{
   const child={part,key:s.key+'|opcion|'+index,card:el('section',undefined,'hxad-card')};
   draw(child);
   const label=el('label',part.title+' · incluir');
   const checkbox=el('input');checkbox.type='checkbox';checkbox.disabled=!part.choices.some(v=>v.stock==='available'||v.stock==='low');
   checkbox.onchange=refresh;label.append(checkbox);card.append(label,child.card);
   return Object.assign(child,{checkbox});
  });
  return;
 }
 if(p.approximate)card.append(el('p','Referencia parecida. Confirma cuál querías.'));
 if(!p.choices.length){
  if((p.kind==='camara'||p.kind==='caja-asociada'&&p.quantityMode==='explicit')&&p.qty)card.append(el('p',p.qty+' uds.','hxad-note'));
  card.append(el('p',p.pending,'hxad-note'));
  if(p.fragment&&(p.kind==='cantidad-pendiente'||p.kind==='color-pendiente'||p.kind==='general'))card.append(el('p',p.fragment,'hxad-note'));
  if(p.options?.length){
   const filters=el('div',undefined,'hxad-facets');
   for(const option of p.options){
    const button=el('button',option.short);button.type='button';
    button.onclick=()=>{const v=pick(option.query+' '+p.term.replace(/^(?:detectores?|sensores?)\b/,''),source);s.part=resolvePart({...v,qty:p.qty},source);s.correctionPending=false;draw(s);refresh();};filters.append(button);
   }
   card.append(filters);
  }
  detectorClarifier(s);centralClarifier(s);
  if(p.kind==='grabador'&&p.channels===4){
   const b=el('button','Ver opciones de 8 canales');b.type='button';
   b.onclick=()=>{const v=pick(p.term.replace(/\b(?:4|cuatro)\s+canales?\b/,'8 canales'),source);s.part=resolvePart({...v,qty:p.qty},source);draw(s);refresh();};card.append(b);
  }
  return;
 }
 const fields=el('div',undefined,'hxad-fields');
 if(p.kind!=='caja-asociada'||p.quantityMode==='explicit'){
  const l=el('label','Ud.');s.qty=el('input');s.qty.type='number';s.qty.min='1';s.qty.max='99';s.qty.inputMode='numeric';s.qty.value=p.qty;s.qty.oninput=refresh;l.append(s.qty);fields.append(l);
 }
 const caption=el('span',p.kind==='caja-asociada'?(p.quantityMode==='explicit'?'Referencia · cantidad independiente':'Referencia · una por cámara'):'Referencia');
 const l=el('label');l.append(caption);s.caption=p.kind==='caja-asociada'?caption:null;
 s.select=el('select');s.select.append(el('option','Elige la referencia'));s.select.firstChild.value='';
 const optionGroups=new Map();
 for(const v of p.choices){
  let group=s.select;
  if(v.accessoryGroup){
   if(!optionGroups.has(v.accessoryGroup)){
    const optgroup=el('optgroup');optgroup.label=v.accessoryGroup;
    optionGroups.set(v.accessoryGroup,optgroup);s.select.append(optgroup);
   }
   group=optionGroups.get(v.accessoryGroup);
  }
  const option=el('option',v.ref+' · '+fmt(v.pvp)+(p.kind==='foto'&&v.label?' · '+v.label:'')+(v.form?' · '+v.form:'')+(v.stock==='unavailable'?' · Agotada':''));option.value=v.ref;option.disabled=v.stock==='unavailable';group.append(option);
 }
 const best=p.choices.findIndex(v=>v.stock==='available'||v.stock==='low');
 const pin=pins.get(s.key), pinned=pin?.ref;
 const parentRef=chosen(s.parent)?.ref;
 const pinnedChoice=p.choices.find(v=>v.ref===pinned&&v.stock!=='unavailable'&&(!s.parent||parentRef===pin.parentRef||v.exactRelation||v.mountVerified));
 if(pins.has(s.key))s.select.value=pinnedChoice?.ref||'';
 else if(!p.approximate&&best!==-1&&(p.recommend||(p.kind!=='caja-asociada'&&p.choices.length===1)))s.select.value=p.choices[best].ref;

 s.currentRef=s.select.value;
 l.append(s.select);fields.append(l);card.append(fields);
 const hint=el('p',undefined,'hxad-note hxad-product-note');
 const detail=el('details',undefined,'hxad-detail'), full=el('p');
 detail.append(el('summary','Descripción del catálogo'),full);
 detail.hidden=true;card.append(hint,detail);
 const updateHint=()=>{const v=chosen(s);hint.textContent=v?[String(v.match||v.label||'').slice(0,100),stock(v)].filter(Boolean).join(' · '):pinned&&!pinnedChoice?'La referencia elegida ya no encaja en esta partida.':p.choices.every(x=>x.stock==='unavailable')?'Accesorio sin stock. Elige otra referencia o color.':'';full.textContent=v?.description||'';detail.hidden=!full.textContent;detail.open=false;};
 s.select.onchange=()=>{
  const previous=pins.get(s.key)?.ref??s.currentRef;
  pins.set(s.key,{ref:s.select.value,parentRef:chosen(s.parent)?.ref});
  s.currentRef=s.select.value;
  updateHint();
  for(const child of state.filter(x=>x.parent===s)){
   const existing=chosen(child);
   const stillFits=existing&&boxes(chosen(s),source,child.part.term).some(v=>v.ref===existing.ref&&v.stock!=='unavailable'&&(v.exactRelation||v.mountVerified));
   if(existing&&previous!==s.select.value&&!stillFits)pins.set(child.key,{ref:existing.ref,parentRef:previous});
   updateBoxes(child);
  }
  refresh();
 };
 updateHint();
 detectorClarifier(s);centralClarifier(s);
}
function updateBoxes(s){
 if(s.part.quantityMode==='explicit'&&s.qty)s.part.qty=Number(s.qty.value);
 const v=chosen(s.parent);
 const matches=boxes(v,source,s.part.term);
 if(s.part.inline&&s.parent){
  const t=s.parent.part.term;
  const group=/\b(?:fuera|exterior(?:es)?|outdoor)\b/.test(t)?'exterior':/\b(?:dentro|interior(?:es)?|indoor)\b/.test(t)?'interior':s.parent.part.title;
  s.part.title=(s.part.term.startsWith('soporte')?'Soporte de montaje':'Caja de conexiones')+' · '+group;
 }
 const exact=matches.filter(m=>m.exactRelation&&m.stock!=='unavailable');
 if(s.part.term.startsWith('soporte')&&v)s.part.title='Soporte de montaje · '+v.ref;
 s.part.choices=matches;
 if(genericMountRequest(s.part.term))s.part.title=v?'Accesorio compatible · '+v.ref:'Accesorio compatible';
 s.part.recommend=!genericMountRequest(s.part.term)&&((s.part.term.startsWith('caja')&&matches.length===1)||exact.length===1);
 s.part.pending=v?(s.part.term.startsWith('soporte')&&baselineBulletHlvf.test(v.ref)
  ?'La BulletCam HLVF normal no admite MountCam. No encontré otro soporte verificado en el CSV filtrado.'
  :'Esa cámara no tiene accesorios de este tipo enlazados en el CSV filtrado.'):'Elige primero la cámara.';
 draw(s);
}
const searchButton=form.querySelector?.('button[type="submit"]');
let runningSearch=null;
function clearBusy(job=runningSearch){
 if(!job||runningSearch!==job)return;
 runningSearch=null;
 if(job.ready){window.removeEventListener('hx:price-catalog-ready',job.ready);window.removeEventListener('hx:catalogo-fin-carga',job.ready);}
 if(job.timer)clearTimeout(job.timer);
 job.spin?.cancel();
 searchButton.replaceChildren(...job.label);
 searchButton.disabled=false;
 out.removeAttribute('aria-busy');
 if(notice.textContent==='Buscando…')notice.textContent='';
}
if(searchButton){
 input.addEventListener('input',()=>clearBusy());
 dialog.addEventListener('close',()=>clearBusy());
}
form.addEventListener('submit',e=>{
 e.preventDefault();
 if(runningSearch)return;
 if(document.activeElement===input)input.blur();
 reset();
 if(!searchButton||typeof requestAnimationFrame!=='function'){searchNow();return;}
 const job={label:[...searchButton.childNodes],query:input.value};
 runningSearch=job;
 const wheel=el('span');
 wheel.setAttribute('aria-hidden','true');
 wheel.style.cssText='display:inline-block;width:.82em;height:.82em;margin-right:.45em;vertical-align:-.05em;box-sizing:border-box;border:2px solid currentColor;border-right-color:transparent;border-radius:50%';
 if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  job.spin=wheel.animate?.([{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],{duration:700,iterations:Infinity});
 searchButton.replaceChildren(wheel,document.createTextNode('Buscando…'));
 searchButton.disabled=true;
 out.setAttribute('aria-busy','true');
 const finish=()=>{
  if(runningSearch!==job)return;
  if(!dialog.open||input.value!==job.query){clearBusy(job);return;}
  if(job.ready){window.removeEventListener('hx:price-catalog-ready',job.ready);window.removeEventListener('hx:catalogo-fin-carga',job.ready);job.ready=null;}
  if(job.timer){clearTimeout(job.timer);job.timer=null;}
  try{searchNow();}
  catch(error){reset();notice.textContent='No se pudo completar la búsqueda. Vuelve a intentarlo.';console.error(error);}
  finally{clearBusy(job);}
 };
 // Paint the busy state before the synchronous catalogue scan.
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(runningSearch!==job)return;
  const loading=window.HX_CATALOGO_CARGANDO===true;
  if(loading&&!window.HX_CATALOGO_ASISTENTE?.rows()?.length){
   job.ready=finish;
   window.addEventListener('hx:price-catalog-ready',job.ready,{once:true});
   window.addEventListener('hx:catalogo-fin-carga',job.ready,{once:true});
   job.timer=setTimeout(finish,12000);
  }else finish();
 }));
});
function searchNow(){
 fechaCatalogoAsistente();
 if(notice.textContent==='Buscando…')notice.textContent='';
 source=window.HX_CATALOGO_ASISTENTE?.rows()||[];
 if(!source.length){
  notice.textContent='El catálogo de Visiotech no está disponible. Conserva el presupuesto y reintenta la carga.';
  if(typeof window.HX_CATALOGO_ASISTENTE?.reload==='function'){
   const retry=document.createElement('button');retry.type='button';retry.className='hxad-primary';retry.textContent='Reintentar carga';
   retry.addEventListener('click',async()=>{
    retry.disabled=true;retry.textContent='Cargando…';
    try{await window.HX_CATALOGO_ASISTENTE.reload();}
    catch(_error){}
    if(dialog.open&&retry.isConnected){notice.textContent='';searchNow();}
   });
   notice.append(document.createElement('br'),retry);
  }
  return;
 }
 const counts=new Map();
 for(const p of source){const key=p.ref.trim().toUpperCase();counts.set(key,(counts.get(key)||0)+1);}
 source=source.filter(p=>counts.get(p.ref.trim().toUpperCase())===1);
 const lookup=lookupRequest(input.value);
 lookupOnly=lookup!==null;
 if(lookupOnly&&!lookup){notice.textContent='Haz solo la búsqueda o describe un presupuesto, por separado.';return;}
 const {query,caps}=readPriceCaps(lookupOnly?lookup:input.value);
 const context=readInstalled(query);
 installed=context.owned;quoteText=context.query;
 priceCaps=caps;
 const parts=parse(quoteText,source);
 if(caps.length)notice.textContent='Límite: '+caps.join(' · ')+'. Falta comprobar el precio final.';
 if(!parts.length){if(!caps.length)notice.textContent=installed.length?'Indica qué quieres añadir al equipo que ya tienes.':'Describe el material que necesitas.';return;}
 
 const associations=associateCameraAccessories(parts);
 for(const p of parts.filter(p=>p.kind==='caja-asociada')){
  if(!associations.has(p)&&!p.accessoryUnresolved)p.pending='Indica para qué grupo de cámaras quieres este accesorio.';
 }
 const keys=new Map(),rows=new Map();
 for(const part of parts){
  const stem=part.kind+'|'+part.term;
  const count=(keys.get(stem)||0)+1;keys.set(stem,count);
  const s={part,key:stem+'|'+count,card:el('section',undefined,'hxad-card'),parent:null};
  state.push(s);rows.set(part,s);
  if(part.kind!=='caja-asociada')draw(s);
  out.append(s.card);
 }
 for(const s of state.filter(s=>s.part.kind==='caja-asociada')){
  s.parent=rows.get(associations.get(s.part))??null;
  if(s.parent)updateBoxes(s);else draw(s);
 }
 if(lookupOnly)notice.textContent='Solo búsqueda · No modifica el presupuesto.';
 footer.hidden=lookupOnly;out.scrollTop=0;refresh();
}
add.onclick=()=>{
 const items=quantities();
 if(lookupOnly||priceCaps.length||installedError||add.disabled||!items.length||items.some(x=>!x))return;
 add.disabled=true;
 const bundle=checkBundle(items);
 if(bundle.error)return refresh();
 const selectedRows=state.flatMap(s=>s.alternativeRows?s.alternativeRows.filter(r=>r.checkbox.checked):[s]);
 const plan=selectedRows.map(s=>({key:s.key,parent:s.parent?.key??null,part:{kind:s.part.kind,term:s.part.term,scope:s.part.scope,intent:s.part.intent,quantityMode:s.part.quantityMode,accessoryTarget:s.part.accessoryTarget,accessoryUnresolved:s.part.accessoryUnresolved},selected:chosen(s),qty:units(s)}));
 if(window.HX_CATALOGO_ASISTENTE?.append(bundle.lines.map(({scope,...item})=>item),plan))dialog.close();
 else notice.textContent=window.HX_CATALOGO_ASISTENTE?.lastError||'No se añadieron las partidas. Revisa las referencias o vuelve a buscar.';
};
})();
