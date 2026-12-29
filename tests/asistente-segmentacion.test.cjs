const {test}=require('node:test');
const assert=require('node:assert/strict');
global.ajaxCoincidencias=require('../coincidencias.js');
global.ajaxFacetas=require('../facetas.js');
const {parse,boxes}=require('../asistente-presupuesto.js');
// Synthetic supplier snapshot: all candidate references must be present in these rows.
const rows=[
 {
  "ref": "AJ-HUB-W",
  "description": "Central de alarma Ajax Hub 2G GPRS color blanco",
  "family": "Centrales",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-HUB2-W",
  "description": "Central de alarma Ajax Hub 2 2G GPRS color blanco",
  "family": "Centrales",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-HUB2-4G-W",
  "description": "Central de alarma Ajax Hub 2 4G color blanco",
  "family": "Centrales",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-MOTIONPROTECT-W",
  "description": "Detector de movimiento PIR interior color blanco",
  "family": "Detectores",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-DOORPROTECT-W",
  "description": "Contacto magnético puerta/ventana color blanco",
  "family": "Detectores",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-DOORPROTECTPLUS-W",
  "description": "Contacto magnético puerta/ventana sensor de vibración color blanco",
  "family": "Detectores",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-HOMESIREN-W",
  "description": "Sirena interior inalámbrica color blanco",
  "family": "Accesorios",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-STREETSIREN-W",
  "description": "Sirena exterior inalámbrica color blanco",
  "family": "Accesorios",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-BULLETCAM-5-W",
  "description": "Cámara IP Bullet 5 MP lente 2.8 mm ranura microSD color blanco",
  "family": "CCTV",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available",
  "related_products": "AJ-JUNCTIONBOX-W"
 },
 {
  "ref": "AJ-JUNCTIONBOX-W",
  "description": "Caja de conexiones cámara blanca",
  "family": "Accesorios",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-NVR104",
  "description": "Grabador NVR de 4 canales",
  "family": "Grabadores",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "BATT-CR2",
  "description": "Pila para detectores movimiento",
  "family": "Repuestos",
  "brand": "Otra",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "TEST-SWITCH",
  "description": "Switch 4 puertos PoE Gigabit",
  "family": "CCTV",
  "brand": "Safire",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-FIREPROTECT2-HS-RB-W",
  "description": "Detector de humo y termovelocimétrico · Bidireccional · Inalámbrico 868 MHz Jeweller · Sirena incorporada · Alimentación 2 pilas CR123A (preinstaladas) · Color blanco",
  "family": "Detectores",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-NVR116-W",
  "description": "Grabador NVR de 16 canales Ajax color blanco",
  "family": "Grabadores",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "AJ-DOMECAM-MINI-5-0400-W",
  "description": "Cámara IP Domo 5 Megapixel Ajax - Lente 4 mm - Ranura MicroSD hasta 256GB - Color blanco",
  "family": "CCTV",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available",
  "related_products": "AJ-JUNCTIONBOX-W;AJ-MOUNTCAM-A1-W"
 },
 {
  "ref": "AJ-MOUNTCAM-A1-W",
  "description": "Soporte para cámaras Bullet, Domo y Turret Ajax - Instalación en pared o poste - Color blanco",
  "family": "Accesorios",
  "brand": "Ajax",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "TEST-HD2TB",
  "description": "Disco duro SATA de 2 TB",
  "family": "Almacenamiento",
  "brand": "Seagate",
  "pvp": 99,
  "stock": "available"
 },
 {
  "ref": "TEST-HD12TB",
  "description": "Disco duro SATA de 12 TB",
  "family": "Almacenamiento",
  "brand": "Seagate",
  "pvp": 99,
  "stock": "available"
 }
];
const shape=parts=>parts.map(p=>[p.qty,p.kind]);
const first=parts=>parts.map(p=>[p.qty,p.choices[0]?.ref]);
const full='quiero 1 alarma con 5 detetores de movimiento , 5 de ventana 1 sirena de interior y 2 detetores de humo con temperatura y 1 grabador de 16 canales con 5 domos sus soportes y 1 disco duro de 2 teras';
test('List with missing punctuation: exact reported request separates nine parts',()=>{
 const p=parse(full,rows);
 assert.deepEqual(shape(p),[[1,'central'],[5,'movimiento'],[5,'apertura'],[1,'sirena-alarma'],[2,'humo'],[1,'grabador'],[5,'camara'],[1,'caja-asociada'],[1,'disco']]);
 assert.equal(p[0].recommend,false); // generic panel: ask whether basic, 2G or 4G
 assert.deepEqual(first(p).slice(1,7),[[5,'AJ-MOTIONPROTECT-W'],[5,'AJ-DOORPROTECT-W'],[1,'AJ-HOMESIREN-W'],[2,'AJ-FIREPROTECT2-HS-RB-W'],[1,'AJ-NVR116-W'],[5,'AJ-DOMECAM-MINI-5-0400-W']]);
 assert.deepEqual(boxes(p[6].choices[0],rows,p[7].term).map(x=>x.ref).sort(),['AJ-JUNCTIONBOX-W','AJ-MOUNTCAM-A1-W']);
 assert.equal(p[7].inline,true);
 assert.deepEqual(p[8].choices.map(x=>x.ref),['TEST-HD2TB']);
});
for (const q of [
 '1 central 4g 5 sensores de movimiento 5 de ventana 1 sirena interior',
 'central 4g cinco sensores de movimiento cinco de ventana una sirena interior',
 'central 4g, 5 sensores de movimiento, 5 de ventana y 1 sirena interior',
 'central 4g 5 uds de sensores de movimiento 5 uds de ventana 1 sirena interior',
 'central 4g 5x sensores de movimiento 5 de ventana 1 sirena interior',
]){
 test('Independent explicit quantities: '+q,()=>{
  const p=parse(q,rows);
  assert.deepEqual(first(p),[[1,'AJ-HUB2-4G-W'],[5,'AJ-MOTIONPROTECT-W'],[5,'AJ-DOORPROTECT-W'],[1,'AJ-HOMESIREN-W']]);
 });
}
test('Technical numbers remain attributes, not line quantities',()=>{
 const p=parse('1 grabador de 16 canales 5 domos de 5 MP 4 mm 1 disco duro de 2 TB',rows);
 assert.deepEqual(first(p),[[1,'AJ-NVR116-W'],[5,'AJ-DOMECAM-MINI-5-0400-W'],[1,'TEST-HD2TB']]);
});
test('Unconnected detector ellipsis without explicit panel',()=>{
 const p=parse('5 volumétricos 5 de ventana 1 sirena de interior',rows);
 assert.deepEqual(first(p),[[5,'AJ-MOTIONPROTECT-W'],[5,'AJ-DOORPROTECT-W'],[1,'AJ-HOMESIREN-W']]);
});
test('Do not convert alternative quantities into additional sirens',()=>{
 const p=parse('2 sirenas exterior o 1 sirena interior',rows);
 assert.equal(p.length,1);assert.equal(p[0].kind,'sirena-alternativas');
 assert.deepEqual(p[0].alternatives.map(x=>x.qty),[2,1]);
});
test('Do not add an existing recorder when buying cameras',()=>{
 const p=parse('2 domos para mi grabador de 4 canales',rows);
 assert.equal(p.length,1);assert.ok(p[0].recorderContext);
});
test('Each possessive support follows its own camera group',()=>{
 const p=parse('2 domos sus soportes 3 bullet sus soportes',rows);
 assert.deepEqual(shape(p),[[2,'camara'],[1,'caja-asociada'],[3,'camara'],[1,'caja-asociada']]);
 assert.ok(p[1].inline&&p[3].inline);
});
test('Missing supplier reference is not replaced by a 12 TB disk',()=>{
 const p=parse(full,rows.filter(r=>r.ref!=='TEST-HD2TB'));
 assert.equal(p.at(-1).kind,'disco');assert.equal(p.at(-1).choices.length,0);
});
