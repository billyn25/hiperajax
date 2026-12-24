(function(){
'use strict';
const norm=x=>String(x??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/\s+/gu,' ').trim();
const photoFeature=/\b(?:phod|(?:foto\w*|imagen(?:es)?)\s+(?:(?:bajo|a)\s+demanda|a\s+peticion)|(?:peticion|solicitud)\s+de\s+(?:foto\w*|imagen(?:es)?))\b/;
const cameraFeature=/\b(?:foto\s*detectores?|motion\s*cam(?:outdoor)?|curtain\s*cam(?:outdoor)?|(?:detectores?|sensores?)\s+(?:(?:de movimiento|(?:de|tipo) cortina)\s+)?(?:con|de)\s+(?:foto\w*|imagen(?:es)?|camara))\b/;
const outdoor=/\b(?:exterior(?:es)?|intemperie|outdoor)\b/;
const indoor=/\b(?:interior(?:es)?|dentro|indoor)\b/;
const noCamera=/\b(?:sin|no quiero)\s+(?:una?\s+)?camara\b|\bsin\s+foto(?:s)?(?!\s+(?:(?:bajo|a)\s+demanda|a\s+peticion))\b/;
const noDemand=/\bsin\s+(?:phod|(?:foto\w*|imagen(?:es)?)\s+(?:(?:bajo|a)\s+demanda|a\s+peticion))\b/;
const zoneRequest=s=>({exterior:outdoor.test(s),interior:indoor.test(s)});
const storageUnit='t\\s*b|teras?|terabytes?|g\\s*b|gigas?|gigabytes?';
const capacityRx=new RegExp('(?:^|[^\\d])([1-9]\\d{0,4}(?:[.,]\\d{1,2})?)\\s*('+storageUnit+')\\b','i');
function capacity(text){
 const m=capacityRx.exec(norm(text));if(!m)return 0;
 const v=Number(m[1].replace(',','.')),unit=m[2][0];
 return Number.isFinite(v)&&v>0?Math.round(v*(unit==='t'?1000:1)):0;
}
function storage(raw){
 const s=norm(raw);
 return {disk:/\b(?:discos?(?:\s+duros?)?|hdd|ssd|almacenamiento)\b/.test(s),
  capacity:capacity(s),
  ssd:/\bssd\b/.test(s),hdd:/\b(?:hdd|discos? duros?)\b/.test(s),
  refurbished:/\b(?:reacondicionado\w*|refurbished|de segunda mano)\b/.test(s)};
}
function diskItem(p){
 const d=norm(p.description||p.short_description);
 const sku=String(p.ref??p.name??'');
 const type=/^(?:disco duro|hdd)\b/.test(d)?'hdd':/^(?:disco\s+ssd|unidad\s+ssd|ssd)\b/.test(d)?'ssd':'';
 return {type,capacity:type?capacity(d):0,refurbished:/refurbished|reacondicionad/i.test(sku+' '+d)};
}
const storageText=n=>n>=1000?(n/1000).toLocaleString('es-ES')+' TB':n+' GB';
function request(raw){
 const s=norm(raw.replace(/[-_/]/g,' '));
 const suffix=/\bmotioncamoutdoor\b|\bcurtaincamoutdoor\b/.test(s);
 const zones=zoneRequest(s);
 return {
   outside:zones.exterior||suffix,inside:zones.interior,
   demand:photoFeature.test(s)&&!noDemand.test(s),
   noDemand:noDemand.test(s),noCamera:noCamera.test(s),
   photo:(cameraFeature.test(s)||photoFeature.test(s))&&!noCamera.test(s),
   curtain:/\bcortina\b|\bcurtain(?:protect|cam)?\b/.test(s)
 };
}
function item(p){
 const sku=String(p.ref??p.name??'').toUpperCase();
 const d=norm(p.description||p.short_description);
 const accessory=/(?:^|-)DUMMY(?:-|$)|(?:^|-)LENS(?:-|$)|^AJ-(?:BRACKET|HOOD|BTOTEM|DEMOCASE)/i.test(sku)
  ||/^(?:lente|carcasa|soporte|repuesto|accesorio|bateria|pila)\b/.test(d);
 const detector=!accessory&&(/^(?:foto\s*detector|detector)\b/.test(d)||/^(?:AJ|FIBRA)-(?:MOTIONCAM|CURTAINCAM|MOTIONPROTECT|OUTDOORPROTECT|CURTAINPROTECT)/.test(sku));
 const photo=detector&&(cameraFeature.test(d)||/^foto\s*detector/.test(d)||/\b(?:peticion de imagen|verificacion fotografica)\b/.test(d)||/^(?:AJ|FIBRA)-(?:MOTIONCAM|CURTAINCAM)/.test(sku));
 const demand=photo&&(photoFeature.test(d)||/-PHOD(?:-|$)/.test(sku));
 const outside=outdoor.test(d)||/OUTDOOR|^AJ-OUTDOORPROTECT/.test(sku);
 // Only label indoor as inferred for indoor reference families, not for unclassified catalogue items.
 const inside=indoor.test(d)||(!outside&&/^(?:AJ|FIBRA)-(?:MOTIONCAM-(?:HDR-)?(?:PHOD-)?[BW]$|MOTIONPROTECT(?:PLUS)?-[BW]$|CURTAINPROTECT-[BW]$)/.test(sku));
 const curtain=/\bcortina\b/.test(d)||/CURTAIN/.test(sku);
 return {accessory,detector,photo,demand,outside,inside,curtain};
}
function satisfies(f,s){
 if(f.accessory)return false;
 return (!s.outside||f.outside)&&(!s.inside||f.inside)&&(!s.photo||f.photo)&&(!s.noCamera||!f.photo)&&(!s.demand||f.demand)&&(!s.noDemand||!f.demand)&&(!s.curtain||f.curtain);
}
function details(f){
 if(!f.detector)return [];
 return [f.outside?'Exterior':f.inside?'Interior':'',f.demand?'Foto bajo demanda':f.photo?'Foto en alarma':'Sin cámara'].filter(Boolean);
}
const api={request,item,satisfies,details,capacity,storage,diskItem,storageText};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof window!=='undefined')window.ajaxFacetas=api;
})();
