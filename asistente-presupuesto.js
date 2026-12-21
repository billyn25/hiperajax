(function(){
'use strict';
const normalize=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
const compact=s=>normalize(s).replace(/[^a-z0-9]/g,'');
const words={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
const number='(?:\\d{1,3}|'+Object.keys(words).join('|')+')';
const start='central|grabador|nvr\\b|camara|detector|sensor|foto\\s*detector|hub|domo|turret|bullet|motion|door|contacto|sirena|teclado|keypad|home\\s*siren|fire\\s*protect|disco|bateria|pila|switch|fuente|inyector|router|sai\\b|tarjeta|soporte|extensor|referencia';
const boundary=new RegExp('\\s*[+;,\\n]\\s*|\\s+(?:y|con)\\s+(?=(?:'+number+'\\s+)?(?:'+start+')|'+number+'\\s+(?!(?:canales?|mpx?|megapixels?|puertos?|vatios?|mm|dias?|v|w|tb|gb|teras?|terabytes?|gigas?|gigabytes?)\\b)[a-z])');
const qtyRx=new RegExp('^('+number+')\\s+');
const data=[];
const rankStock={available:0,low:1,unknown:2,unavailable:3};
// Ajax colour suffixes identify the actual variant, not another colour mentioned in the description.
const ajaxColour=p=>/^AJ-/i.test(p.ref)&&normalize(p.brand).startsWith('ajax')?/-([BW])$/i.exec(p.ref)?.[1]?.toUpperCase():undefined;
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
 if(kind==='humo'&&/^AJ-FIREPROTECT2-HS/i.test(sku))return 'FireProtect 2 · humo y calor'+(/-HSC-/i.test(sku)?' + CO':'')+colour;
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
  intent:/\b(?:glass\s*protect|rotura\s+(?:de\s+)?(?:cristal|vidrio))\b/,
  actual:/^(?:detector|sensor)\b/,proof:/\brotura\s+(?:de\s+)?(?:cristal|vidrio)\b/}
];
const genericDetector=/^(?:detector(?:es)?|sensor(?:es)?)(?:\s+(?:ajax|interior|exterior|de|negros?|blancos?|inalambricos?|cableados?))*$/;
const detectorChoice=[...detectorProfiles.map(({short,query})=>({short,query})),{short:'Movimiento',query:'detector de movimiento'},{short:'Con foto',query:'detector con foto'},{short:'Humo',query:'detector de humo'}];
const detectorName={
 apertura:r=>/DOORPROTECTPLUS/i.test(r)?'DoorProtect Plus':/DOORPROTECT/i.test(r)?'DoorProtect':'',
 inundacion:r=>/LEAKSPROTECT/i.test(r)?'LeaksProtect':'',
 cortina:r=>/DUALCURTAIN/i.test(r)?'DualCurtain Outdoor':/CURTAINPROTECT/i.test(r)?'CurtainProtect':'',
 cristal:r=>/GLASSPROTECT/i.test(r)?'GlassProtect':''
};
// Classify the requested equipment role before matching catalogue words.
const alarmSystem=/^(?:(?:sistemas?|equipos?)\s+de\s+(?:seguridad\s+|intrusion\s+)?alarmas?|alarmas?|panel(?:es)?\s+de\s+(?:control|alarma|intrusion)|central(?:es)?\s+(?:receptora(?:s)?|de alarma)|hub(?:\s*2(?:\s*plus)?)?)\b/;
const alarmKit=/^(?:kit(?:s)?|pack(?:s)?)\b.*\b(?:alarma|ajax|hub\s*2)\b/;
const requestLead=/^(?:(?:hola|buenas(?: tardes| dias| noches)?|quiero|querria|necesito|ponme|pon|mete|dame|presupuestame|me(?:\s+puedes)?\s+presupuestas?|un presupuesto(?: para| de)?|presupuesto(?: para| de)?|para presupuestar)[,:.!?\s]+)+/;
function pastedRequest(value){
 return String(value??'').replace(/\r/g,'').split('\n').map(line=>line
  .replace(/^\s*>+\s*/,'').replace(/^\s*\[\d{1,2}:\d{2}[^\]\n]{0,40}\]\s*[^:\n]{1,60}:\s*/,'')
  .replace(/^\s*(?:[•*–-]\s+|\d{1,2}[.)]\s+)/,'')
  .replace(/^\s*(?:hola|buen[oa]s(?:\s+d[ií]as|\s+tardes|\s+noches)?)(?:\s+[\p{L}]+)?[,!:]\s*/iu,'').trim()
 ).filter(line=>line&&!/^(?:(?:gracias|muchas gracias|un saludo|saludos|hola|buenas(?: tardes| dias| noches)?)\s*[.!]*$|(?:enviado desde|mensaje reenviado|de:|para:|asunto:|fecha:|from:|subject:|tel[eé]fono:))/i.test(line))
 .map(line=>{
   // Explicit trailing multiplication, not a bare number (which may be capacity).
   const q=/^(.+?)\s+[x×]\s*(\d{1,2})\s*(?:ud(?:s)?\.?|unidades)?$/i.exec(line);
   return q&&!/^\d+\s/.test(q[1])?q[2]+' '+q[1]:line;
 }).join('\n');
}
function pick(text,source=data,replaceBrand=false){
 const q=normalize(text).replace(requestLead,'').replace(/\s+(?:etc\.?|y demas)$/,'').trim();
 const m=qtyRx.exec(q),qty=m?(words[m[1]]??Number(m[1])):1;
 const term=(m?q.slice(m[0].length):q).replace(/^(?:referencia|ref\.?|codigo)\s+/,'').replace(/[.!?]+$/,'');
 const key=compact(term);
 if(!key||qty<1||qty>99)return {title:term||'Partida sin nombre',qty:1,choices:[],pending:'Revisa descripción y cantidad.'};
 const nvr=/\b(?:grabador(?:es)?|nvr)\b/.test(term);
 const ch=/\b(4|8|16|32|cuatro|ocho)\s+canales?\b/.exec(term)?.[1];
 const channels=(words[ch]??Number(ch))||0;
 const brand=replaceBrand?'':/\b(ajax|hikvision|safire|dahua|hiwatch|x-security|uniview|ezviz|reyee)\b/.exec(term)?.[1]??'';
 const required=/\b(4g|2g|phod|co|fibra|hdr)\b/.exec(term)?.[1];
 const demand=facetas?.request(term);
 if(demand?.photo&&!demand.noDemand&&!demand.noCamera&&/\b(?:(?:bajo|a)\s+demanda|a\s+peticion)\b/.test(term))demand.demand=true;
 const storage=facetas?.storage(term);
 const profile=detectorProfiles.find(p=>p.intent.test(term));
 const colour=/\b(negro|negra|blanco|blanca)s?\b/.exec(term)?.[1];
 const sku=source.find(p=>compact(p.ref)===key);
 let kind='general',title=term,candidates=[],pending='',approximate=false,domoAlternatives=false;
 const wantsKit=alarmKit.test(term);
 const cellularAlarm=alarmSystem.test(term)&&/\b(?:4g|2g)\b/.test(term);
 const asAlarmBase=(brand==='ajax'||cellularAlarm)&&alarmSystem.test(term)&&!wantsKit;
 const explicitHub=/\bhub\s*2\b|\bhub\s*plus\b/.test(term);
 const desc=p=>normalize(p.description+' '+p.family);
 const isCentral=p=>/\bcentrales\b/.test(normalize(p.family))&&/^central\s+(?:receptora|de alarma)/.test(normalize(p.description));
 if(sku){title=sku.ref;candidates=available(sku)?[sku]:[];if(!candidates.length)pending='Sin disponibilidad en esta prueba.';kind='referencia';}
 else if(/^[a-z0-9]{2,9}-[a-z0-9-]+(?:\([a-z0-9]+\))?$/i.test(term)){
  candidates=globalThis.ajaxCoincidencias?.build(source)?.approximateRef(term,source.filter(isProduct))??[];
  approximate=candidates.length>0;
  pending='La referencia no está en el catálogo filtrado.';
 }
 else if(/^(?:sin|no quiero|ya tengo)\b/.test(term)){return null;}
 else if(/^(?:caja|soporte(?: de (?:pared|poste|techo))?) (?:asociada|asociado)$/.test(term)){
  kind='caja-asociada';title=term.startsWith('caja')?'Caja de conexiones':'Soporte de cámara';pending='Elige la cámara a la que corresponde.';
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
  else candidates=source.filter(p=>isProduct(p)&&/^AJ-NVR\d|^DS-7\d|NVR/i.test(p.ref)&&/^grabador nvr\b/i.test(normalize(p.description))&&new RegExp('(?:^|[^0-9])'+channels+'\\s*(?:canales?|ch)\\b').test(normalize(p.description).slice(0,65))&&(!/\bpoe\b/.test(term)||/puertos poe/.test(desc(p))));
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
 else if(asAlarmBase||/^(?:central(?:es)?|hub(?:\s*2(?:\s*plus)?)?|hubplus)\b/.test(term)){
  kind='central';const h2=/\bhub\s*2\b/.test(term);const plus=/\bplus\b/.test(term);title=h2?'Central Hub 2'+(plus?' Plus':''):('Central de alarma'+(brand==='ajax'?' Ajax':''));
  if(cellularAlarm)title+=' · '+(/\b4g\b/.test(term)?'4G':'2G');
  candidates=source.filter(p=>isProduct(p)&&isCentral(p)&&(!explicitHub||(h2&&(/^AJ-HUB2-/i.test(p.ref)&&!plus||/^AJ-HUB2PLUS-/i.test(p.ref)&&plus))||(!h2&&/^AJ-HUBPLUS-/i.test(p.ref))));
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
 else if(/\b(?:detector(?:es)?|sensor(?:es)?)\s+de\s+movimiento\b|\bmotion\s*protect\b|\bdetector(?:es)? pir\b/.test(term)||/\b(?:detectores?|sensores?)\s+(?:de\s+)?(?:interior|exterior)(?:es)?\b/.test(term)){
  kind='movimiento';title='Detector de movimiento';
  const exterior=/\b(?:exterior|outdoor)\b/.test(term), interior=/\binterior\b/.test(term), plus=/\bplus\b/.test(term);
  candidates=source.filter(p=>isProduct(p)&&/^AJ-(?:MOTIONPROTECT(?:PLUS)?|OUTDOORPROTECT)-[BW]$/i.test(p.ref)&&(!exterior||/^AJ-OUTDOORPROTECT/.test(p.ref))&&(!interior||!/^AJ-OUTDOORPROTECT/.test(p.ref))&&(!plus||/PLUS-/.test(p.ref)));
 }
 else if(profile){
  kind=profile.id;title=profile.title;
  const plus=/\bplus\b|\bdoorprotectplus\b|\b(?:impacto|inclinacion)\b/.test(term);
  const external=/\b(?:exterior|outdoor)\b/.test(term),inside=/\binterior\b/.test(term);
  const wireless=/\b(?:inalambric\w*|jeweller)\b/.test(term),wired=!wireless&&/\b(?:cablead\w*|fibra)\b/.test(term);
  candidates=source.filter(p=>{
   if(!isProduct(p))return false;
   const d=normalize(p.description),body=normalize(d+' '+p.ref+' '+p.family);
   if(!profile.actual.test(d)||(profile.proof&&!profile.proof.test(body)))return false;
   if(plus&&profile.id==='apertura'&&!/\b(?:impacto|inclinacion)\b|doorprotectplus/.test(body))return false;
   if(external&&!/\b(?:exterior|outdoor)\b/.test(body)||inside&&/\b(?:exterior|outdoor)\b/.test(body)&&!/\binterior\b/.test(d))return false;
   if(wireless&&!/\b(?:inalambric\w*|jeweller)\b/.test(body)||wired&&!/\b(?:fibra|cableado)\b/.test(d.split(/\s+-\s+/).slice(0,3).join(' ')))return false;
   return true;
  });
 }
 else if(genericDetector.test(term)){
  kind='detector-ambiguo';title='Detector';pending='¿Qué quieres detectar?';
 }
 else if(/\bhumo\b|\bfire\s*protect/.test(term)){
  kind='humo';title='Detector de humo';
  candidates=source.filter(p=>isProduct(p)&&/^AJ-FIREPROTECT/.test(p.ref)&&/detector de humo/.test(normalize(p.description))&&(!required||required!=='co'||/\bco\b/.test(normalize(p.description))));
 }
 else if(/\b(?:domos?|domecam|turret|turretcam|bullets?|bulletcam)\b/.test(term)){
  kind='camara';
  const group=/\b(?:turrets?|turretcam)\b/.test(term)&&!/\bsin\s+turrets?\b/.test(term)?'TURRETCAM':/\b(?:domos?|domecam)\b/.test(term)?'DOMECAM':'BULLETCAM';
  domoAlternatives=group==='DOMECAM'&&/\bdomos?\b/.test(term)&&!/\b(?:domecam|cupula)\b|\bsin\s+turrets?\b/.test(term);
  title='Cámara '+(group==='DOMECAM'?(domoAlternatives?'domo o turret':'domo'):group==='TURRETCAM'?'turret':'bullet');
  const mp=/\b(\d{1,2})\s*(?:mpx?|megap[ií]xeles?|megapixels?|megas?)\b/.exec(term)?.[1];
  candidates=source.filter(p=>{
   if(!isProduct(p))return false;
   const type=/^AJ-(DOMECAM|TURRETCAM|BULLETCAM)-/i.exec(p.ref)?.[1]?.toUpperCase();
   if(type!==group&&!(domoAlternatives&&type==='TURRETCAM'))return false;
   return !mp||new RegExp('^AJ-'+type+'-(?:MINI-)?'+mp+'(?:-|$)','i').test(p.ref);
  });

 }else{
  const ignore=new Set(['de','del','la','el','los','las','para','con','un','una','ajax','equipo','material','por','favor']);
  const terms=normalize(term).split(/[^a-z0-9]+/).filter(t=>t.length>=2&&!ignore.has(t)).map(t=>t.length>4?t.replace(/s$/,''):t);
  if(terms.length)candidates=source.filter(p=>isProduct(p)&&terms.every(t=>desc(p).includes(t)||compact(p.ref).includes(t)));
 }
 const lensRequest=/\b(\d+(?:[.,]\d+)?)\s*mm\b/.exec(term)?.[1];
 if(kind==='camara'&&lensRequest)candidates=candidates.filter(p=>{
  const wanted=Number(lensRequest.replace(',','.'));
  const lens=/\blente\s*(\d+(?:[.,]\d+)?)\s*mm\b/.exec(desc(p))?.[1];
  return lens&&Number(lens.replace(',','.'))===wanted;
 });
 if(brand)candidates=candidates.filter(p=>normalize(p.brand).includes(brand));
 if(colour){
  const wanted=/negr/.test(colour)?'B':'W';
  const suffix=new RegExp('-'+wanted+'$','i');
  candidates=candidates.filter(p=>ajaxColour(p)?ajaxColour(p)===wanted:suffix.test(p.ref)||normalize(p.description).includes(colour));
 }
 if(required&&kind!=='humo'&&!(kind==='foto'&&required==='phod'))candidates=candidates.filter(p=>required==='2g'?!/-4g-/i.test(p.ref)&&/gprs/i.test(p.description):normalize(p.ref+' '+p.description).includes(required));
 if(kind==='central'&&!/\b6\s*v\b/.test(term))candidates=candidates.filter(p=>!/-DC6V-/i.test(p.ref));
 if(kind==='central'&&cellularAlarm&&!/\b(?:autonom\w*|sin (?:luz|corriente|electricidad)|battery hub|bateria)\b/.test(term))candidates=candidates.filter(p=>!/^AJ-HUBBP(?:-|$)/i.test(p.ref));
 const typedExtra=p=>kind==='central'&&asAlarmBase&&!explicitHub&&!/^AJ-HUB2-/i.test(p.ref)?1:kind==='apertura'&&!/\b(?:plus|impacto|inclinacion)\b|doorprotectplus/.test(term)&&/DOORPROTECTPLUS/i.test(p.ref)?1:0;
 const typeRank=p=>domoAlternatives&&/^AJ-TURRETCAM-/i.test(p.ref)?1:0;
 const all=candidates.sort((a,b)=>typedExtra(a)-typedExtra(b)||(rankStock[a.stock]??2)-(rankStock[b.stock]??2)||typeRank(a)-typeRank(b)||(kind==='foto'&&!demand?.outside?Number(Boolean(facetas?.item(a).outside))-Number(Boolean(facetas?.item(b).outside)):0)||(kind==='foto'&&!demand?.demand?Number(Boolean(facetas?.item(a).demand))-Number(Boolean(facetas?.item(b).demand)):0)||a.pvp-b.pvp||a.ref.localeCompare(b.ref));
 // Prefer white within the same model and availability, without changing the model recommendation.
 if(!colour&&kind!=='referencia'){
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
 const choices=domoAlternatives?[...all.filter(p=>typeRank(p)===0).slice(0,8),...all.filter(p=>typeRank(p)===1).slice(0,4)]:all.slice(0,12);
 return {title,qty,kind,term,channels,brand,approximate,choices:choices.map(p=>({...p,label:label(p,kind),form:domoAlternatives?(typeRank(p)?'Turret':'Domo'):''})), options:kind==='detector-ambiguo'?detectorChoice:[],recommend:(asAlarmBase&&kind==='central')||/^(?:sirena|teclado)-alarma$/.test(kind)||Boolean(profile)||kind==='referencia'||kind==='camara'||kind==='grabador'||kind==='disco'||kind==='movimiento'||kind==='humo'||kind==='foto'||(kind==='central'&&/\bhub\s*2\b|\b4g\b/.test(term)),pending:all.length?'':pending||(nvr&&channels===4?'No hay grabadores de 4 canales que cumplan en el catálogo filtrado.':'No encontré coincidencias en el catálogo filtrado.')};
}
function interpret(text,source=data){
 const matcher=globalThis.ajaxCoincidencias?.build(source);
 return matcher?.interpret(text)??{text,changes:[]};
}
function parse(text,source=data,correct=true){
 const cleaned=pastedRequest(text);
 let corrected=normalize(String(correct?interpret(cleaned,source).text:cleaned).replace(/\n/g,' ; '));
 // "Alarma Ajax con central Hub 2" specifies the main product, not two.
 corrected=corrected.replace(/\b(?:(?:sistema|equipo) de )?alarma(?: de)? ajax\s+con\s+(?:(?:una?|1)\s+)?((?:central(?: de alarma)?\s+)?hub\s*2(?:\s*plus)?)(?![a-z0-9])/g,'$1 Ajax');
 const accessory=/(?:^|\b(?:y|con)\s+|[;+,]\s*)(?:(sus?|las?|los?)\s+)?(cajas?|soportes?)(?:\s+de\s+(conexion(?:es)?|pared|poste|techo))?(?:\s+(compatibles?))?(?:\s+(?:(?:de|para|con)\s+(?:las?\s+)?(camaras?|ellas?)))?(?=\s*(?:[,;.+!?]|\b(?:y|con)\s+|$))/g;
 corrected=corrected.replace(accessory,(whole,article,name,mount,compatible,camera)=>{
  if(!camera&&!article&&!mount&&!compatible)return whole;
  const type=name.startsWith('caja')||mount?.startsWith('conexion')?'caja asociada':'soporte'+(mount?' de '+mount:'')+' asociado';
  return '; '+type;
 });
 const chunks=corrected.replace(/(\d),(\d)(?=\s*(?:tb|gb|teras?|gigas?)\b)/gi,'$1.$2').replace(/\s+(?:etc\.?|y demas)\s*$/,'').split(boundary).map(s=>s.trim()).filter(s=>s&&!/^(?:gracias|muchas gracias|por favor|un saludo|saludos)[.!]*$/.test(s));
 // In an Ajax alarm request, "foto sensores" describes the later detector line,
 // not the type of the hub and not a photocell. Do not touch unrelated parts.
 let ajaxAlarm=false, alarmContext=false;
 const result=chunks.slice(0,10).map(clause=>{
  if(/\bhub\s*2(?:\s*plus)?\b|\b(?:hub|central|alarma)\b[^+;,.]*\bajax\b/.test(clause))ajaxAlarm=true;
  const shorthand=/\b(?:foto\s*sensor(?:es)?|sensor(?:es)?\s+foto)\b/i.test(clause);
  const onDemand=/\b(?:bajo demanda|a demanda|a peticion|phod)\b/.test(clause);
  if(shorthand&&(alarmContext||ajaxAlarm||onDemand||/\bajax\b/.test(clause))&&!/\b(?:fotocelula|barrera|crepuscular|luz ambiente|hikvision|safire|dahua|hiwatch|x-security|uniview|ezviz|reyee)\b/.test(clause)){
   clause=clause.replace(/\b(?:foto\s*sensor(?:es)?|sensor(?:es)?\s+foto)\b/gi,'detectores con foto');
   if(ajaxAlarm&&!/\bajax\b/.test(clause))clause+=' Ajax';
  }
  const part=pick(clause,source);
  // Carry the central's meaning forward, even when the original text
  // used an unbranded or misspelled description instead of "Hub Ajax".
  if(part?.kind==='central'){
   alarmContext=true;
   const brand=part.brand;
   ajaxAlarm=brand?brand==='ajax':part.choices.length>0&&part.choices.every(p=>/^ajax(?: systems)?$/i.test(p.brand));
  }
  return part;
 }).filter(Boolean);
 if(chunks.length>10)result.push({title:'Resto de la lista',qty:1,choices:[],pending:'Divide este pedido en dos búsquedas.'});
 const cameras=result.reduce((a,x)=>a+(x.kind==='camara'?x.qty:0),0);
 const rec=result.find(x=>x.kind==='grabador');
 if(rec&&rec.channels&&cameras>rec.qty*rec.channels){rec.choices=[];rec.pending='La cantidad de cámaras supera los canales del grabador.';}
 return result;
}

const baselineBulletHlvf=/^AJ-BULLETCAM-(?:5|8)-HLVF-[BW]$/i;
const superiorBulletHlvf=/^AJ-BULLETCAM-(?:4|8)-HLVF-S-[BW]$/i;
const genericMountRequest=term=>term==='soporte asociado';
function boxes(camera,source,request='caja'){
 if(!camera)return [];
 if(genericMountRequest(request))return [
  ...boxes(camera,source,'caja asociada').map(p=>({...p,accessoryGroup:'Cajas de conexiones'})),
  ...boxes(camera,source,'soporte de montaje asociado').map(p=>({...p,accessoryGroup:'Soportes de montaje'})),
 ];
 const key=compact(camera.ref), color=/(?:-|_)(B|W)$/i.exec(camera.ref)?.[1]?.toUpperCase();
 const links=p=>String(p.related_products||'').split(/[;,|]+/).map(compact);
 const sameBrand=b=>normalize(b.brand)===normalize(camera.brand);
 const mount=request.startsWith('soporte');
 const location=/\b(?:pared|poste|techo)\b/.exec(request)?.[0];
 const type=b=>/^(?:caja de conexiones|junction box)\b/.test(normalize(b.description))?'caja':/^soporte\b/.test(normalize(b.description))?'soporte':'';
 const mountCamRef=/^AJ-MOUNTCAM-[AB]([12])-([BW])$/i;
 // Their data sheet explicitly specifies wall mounting. Supplier CSV can omit that phrase.
 const fitsLocation=b=>!location||new RegExp('\\b'+location+'\\b').test(normalize(b.description))||
   (mount&&location==='pared'&&mountCamRef.test(b.ref)&&/^ajax(?: systems)?$/.test(normalize(b.brand)));
 const candidates=source.filter(b=>b?.ref&&Number.isFinite(b.pvp)&&b.pvp>0&&b.ref!==camera.ref&&type(b)===(mount?'soporte':'caja')&&fitsLocation(b));
 const standard=/^AJ-(BULLET|TURRET|DOME)CAM-(?:4|5|8)(?:-0400)?-[BW]$/i.exec(camera.ref)?.[1]?.toLowerCase();
 const alias=standard==='dome'?'domo':standard;
 // Ajax MountCam matrix: 1 = fixed/HL only; 2 = fixed/HL and HLVF.
 // Related-products may contain upsells, so cannot override a documented exclusion.
 const mountCamera=/^AJ-(?:SUPERIOR-)?(?:BULLET|TURRET|DOME)CAM(?:-MINI)?-(?:4|5|8)(?:-(?:0280|0400))?(?:-(HLVF|HL))?-[BW]$/i.exec(camera.ref);
 const cameraVariant=mountCamera?.[1]?.toUpperCase();
 const brandAjax=p=>/^ajax(?: systems)?$/.test(normalize(p.brand));
 return candidates.flatMap(b=>{
  const label=mount?'Soporte de montaje':'Caja de conexiones';
  const model=mount&&mountCamRef.exec(b.ref);
  if(model&&brandAjax(camera)&&brandAjax(b)){
   if(baselineBulletHlvf.test(camera.ref))return [];
   const superior=superiorBulletHlvf.test(camera.ref);
   if(mountCamera||superior){
    if((cameraVariant==='HLVF'||superior)&&model[1]==='1')return [];
    if(model[2].toUpperCase()!==color)return [];
    return [{...b,mountVerified:true,exactRelation:links(camera).includes(compact(b.ref))||links(b).includes(key),match:label+' · compatible con '+camera.ref}];
   }
  }
  if(links(camera).includes(compact(b.ref))||links(b).includes(key))return [{...b,exactRelation:true,match:label+' · referencia relacionada en el CSV'}];
  const known=mount?/^AJ-MOUNTCAM-[AB][12]-[BW]$/i:/^AJ-JUNCTIONBOX-[BW]$/i;
  if(alias&&sameBrand(b)&&known.test(b.ref)&&b.ref.endsWith('-'+color)&&new RegExp('\\b'+alias+'\\b').test(normalize(b.description))&&/\bajax\b/i.test(b.description)){
   return [{...b,exactRelation:false,match:label+' · compatibilidad indicada por familia'}];
  }
  return [];
 }).sort((a,b)=>Number(b.exactRelation)-Number(a.exactRelation)||(rankStock[a.stock]??2)-(rankStock[b.stock]??2)||a.pvp-b.pvp);
}
if(typeof module!=='undefined'&&module.exports)module.exports={pick,parse,interpret,unitTotal,boxes,pastedRequest};

if(typeof document==='undefined')return;
const $=id=>document.getElementById('hxaDraft'+id);
const dialog=$('Dialog'),open=$('Open'),form=$('Form'),input=$('Text'),out=$('Results'),notice=$('Notice'),footer=$('Footer'),total=$('Total'),add=$('Add');
if(!dialog||!open||!form)return;
let state=[],source=[],pins=new Map();
const el=(tag,text,className)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;if(className)a.className=className;return a;};
const stock=p=>({available:'Disponible',low:'Stock bajo',unknown:'Stock por confirmar',unavailable:'Agotada'})[p.stock]||'';
function reset(){state=[];source=[];out.replaceChildren();notice.textContent='';footer.hidden=true;add.disabled=true;out.scrollTop=0;}
open.onclick=()=>{reset();pins.clear();input.value='';dialog.showModal();$('Title').focus({preventScroll:true});};
$('Close').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{reset();pins.clear();input.value='';open.focus({preventScroll:true});});
input.addEventListener('input',reset);
function chosen(s){const ref=s?.select?.value;return ref?s.part.choices.find(p=>p.ref===ref)??null:null;}
function units(s){return !s?NaN:s.qty?Number(s.qty.value):units(s.parent);}
function quantities(){
 return state.map(s=>{const p=chosen(s),q=units(s);return p&&p.stock!=='unavailable'&&Number.isInteger(q)&&q>=1&&q<=99?{...p,qty:q}:null;});
}
function refresh(){
 for(const s of state){if(s.caption){const n=units(s);s.caption.textContent='Referencia · '+(n>0?n+' uds., una por cámara':'una por cámara');}}
 const all=quantities(),ready=all.length>0&&all.every(Boolean);
 const cameras=state.filter(s=>s.part.kind==='camara').reduce((n,s)=>n+(units(s)||0),0);
 const nvrs=state.filter(s=>s.part.kind==='grabador');
 const capacity=nvrs.reduce((n,s)=>n+s.part.channels*(s.qty?(units(s)||0):s.part.qty),0);
 const conflict=Boolean(cameras&&nvrs.length&&capacity&&cameras>capacity);
 add.disabled=!ready||conflict;
 total.textContent=conflict?cameras+' cámaras · '+capacity+' canales':ready?fmt(unitTotal(all))+' PVP':'';
}
function draw(s){
 const p=s.part,card=s.card;card.replaceChildren();
 s.select=s.qty=s.caption=null;
 card.className=p.choices.length?'hxad-card hxad-card-ready':'hxad-card hxad-card-pending';
 card.append(el('h3',p.title));
 if(p.approximate)card.append(el('p','Referencia parecida. Confirma cuál querías.'));
 if(!p.choices.length){
  card.append(el('p',p.pending,'hxad-note'));
  if(p.options?.length){
   const filters=el('div',undefined,'hxad-facets');
   for(const option of p.options){
    const button=el('button',option.short);button.type='button';
    button.onclick=()=>{const v=pick(option.query+' '+p.term.replace(/^(?:detectores?|sensores?)\b/,''),source);s.part={...v,qty:p.qty};draw(s);refresh();};filters.append(button);
   }
   card.append(filters);
  }
  if(p.kind==='grabador'&&p.channels===4){
   const b=el('button','Ver opciones de 8 canales');b.type='button';
   b.onclick=()=>{const v=pick(p.term.replace(/\b(?:4|cuatro)\s+canales?\b/,'8 canales'),source);s.part={...v,qty:p.qty};draw(s);refresh();};card.append(b);
  }
  return;
 }
 const fields=el('div',undefined,'hxad-fields');
 if(p.kind!=='caja-asociada'){
  const l=el('label','Ud.');s.qty=el('input');s.qty.type='number';s.qty.min='1';s.qty.max='99';s.qty.inputMode='numeric';s.qty.value=p.qty;s.qty.oninput=refresh;l.append(s.qty);fields.append(l);
 }
 const caption=el('span',p.kind==='caja-asociada'?'Referencia · una por cámara':'Referencia');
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
}
function updateBoxes(s){
 const v=chosen(s.parent);
 const matches=boxes(v,source,s.part.term);
 const exact=matches.filter(m=>m.exactRelation&&m.stock!=='unavailable');
 s.part.choices=matches;
 if(s.part.term.startsWith('soporte')&&v)s.part.title='Soporte de montaje · '+v.ref;
 if(genericMountRequest(s.part.term))s.part.title=v?'Accesorio compatible · '+v.ref:'Accesorio compatible';
 s.part.recommend=!genericMountRequest(s.part.term)&&((s.part.term.startsWith('caja')&&matches.length===1)||exact.length===1);
 s.part.pending=v?(s.part.term.startsWith('soporte')&&baselineBulletHlvf.test(v.ref)
  ?'La BulletCam HLVF normal no admite MountCam. No encontré otro soporte verificado en el CSV filtrado.'
  :'No hay una coincidencia para esa cámara en el CSV filtrado.'):'Elige primero la cámara.';
 draw(s);
}
const searchButton=form.querySelector?.('button[type="submit"]');
let runningSearch=null;
function clearBusy(job=runningSearch){
 if(!job||runningSearch!==job)return;
 runningSearch=null;
 if(job.ready)window.removeEventListener('hx:price-catalog-ready',job.ready);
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
 notice.textContent='Buscando…';
 out.setAttribute('aria-busy','true');
 const finish=()=>{
  if(runningSearch!==job)return;
  if(!dialog.open||input.value!==job.query){clearBusy(job);return;}
  if(job.ready){window.removeEventListener('hx:price-catalog-ready',job.ready);job.ready=null;}
  if(job.timer){clearTimeout(job.timer);job.timer=null;}
  try{searchNow();}
  catch(error){reset();notice.textContent='No se pudo completar la búsqueda. Vuelve a intentarlo.';console.error(error);}
  finally{clearBusy(job);}
 };
 // Paint the busy state before the synchronous catalogue scan.
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(runningSearch!==job)return;
  const loading=/comprobando catalogo|descargando catalogo/.test(normalize(document.getElementById('previewProducto')?.textContent));
  if(loading&&!window.HX_CATALOGO_ASISTENTE?.rows()?.length){
   job.ready=finish;
   window.addEventListener('hx:price-catalog-ready',job.ready,{once:true});
   job.timer=setTimeout(finish,12000);
  }else finish();
 }));
});
function searchNow(){
 if(notice.textContent==='Buscando…')notice.textContent='';
 source=window.HX_CATALOGO_ASISTENTE?.rows()||[];
 if(!source.length){notice.textContent='El catálogo filtrado no está disponible.';return;}
 const counts=new Map();
 for(const p of source){const key=p.ref.trim().toUpperCase();counts.set(key,(counts.get(key)||0)+1);}
 source=source.filter(p=>counts.get(p.ref.trim().toUpperCase())===1);
 const parts=parse(input.value,source);
 if(!parts.length){notice.textContent='Describe el material que necesitas.';return;}
 
 const cameraPart=p=>p.kind==='camara'||(p.kind==='referencia'&&p.choices.length===1&&/^camara\s+(?:ip|bullet|turret|domo|dome)\b/.test(normalize(p.choices[0].description))&&isProduct(p.choices[0]));
 const cameraCount=parts.filter(cameraPart).length;
 const accessoryPart=parts.find(p=>p.kind==='caja-asociada');
 let previousCamera;
 const keys=new Map();
 for(const part of parts){
  const stem=part.kind+'|'+part.term;
  const count=(keys.get(stem)||0)+1;keys.set(stem,count);
  const s={part,key:stem+'|'+count,card:el('section',undefined,'hxad-card'),parent:part.kind==='caja-asociada'&&cameraCount===1?previousCamera:null};
  if(part.kind==='caja-asociada'&&cameraCount>1)part.pending='Hay varios grupos de cámaras. Indica los soportes por grupo.';
  if(cameraPart(part)&&cameraCount===1&&accessoryPart){
   const viable=p=>boxes(p,source,accessoryPart.term).some(b=>b.stock==='available'||b.stock==='low');
   part.choices.sort((a,b)=>Number(viable(b))-Number(viable(a)));
  }
  
  state.push(s);if(cameraPart(part))previousCamera=s;
  if(s.parent)updateBoxes(s);else draw(s);
  out.append(s.card);
 }
 footer.hidden=false;out.scrollTop=0;refresh();
}
add.onclick=()=>{
 const items=quantities();
 if(add.disabled||!items.length||items.some(x=>!x))return;
 add.disabled=true;
 if(window.HX_CATALOGO_ASISTENTE?.append(items))dialog.close();
 else notice.textContent='No se añadieron las partidas. Revisa las referencias o vuelve a buscar.';
};
})();
