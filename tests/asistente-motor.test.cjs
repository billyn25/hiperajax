const {test}=require('node:test');
const assert=require('node:assert/strict');
global.ajaxCoincidencias=require('../coincidencias.js');
global.ajaxFacetas=require('../facetas.js');
const {parse,clarifyDetector,checkBundle,boxes,readInstalled,installedConstraint}=require('../asistente-presupuesto.js');
const {createEngine}=require('../asistente-motor.js');
const row=(ref,description,family='Detectores',more={})=>({ref,description,family,brand:'Ajax',pvp:99,stock:'available',...more});
const fixture=()=>[
 row('AJ-HUB-W','Central receptora de alarma Ajax Hub blanca 2G GPRS','Centrales'),
 row('AJ-HUB2-W','Central de alarma Ajax Hub 2 2G GPRS color blanco','Centrales'),
 row('AJ-HUB2-4G-W','Central de alarma Ajax Hub 2 4G color blanco','Centrales'),
 row('AJ-HUBBP-W','Central de alarma autónoma Ajax 4G','Centrales'),
 row('AJ-MOTIONPROTECT-W','Detector de movimiento PIR interior color blanco'),
 row('AJ-MOTIONPROTECTPLUS-W','Detector de movimiento interior doble tecnología color blanco'),
 row('AJ-OUTDOORPROTECT-W','Detector de movimiento exterior color blanco'),
 row('AJ-MOTIONCAM-HDR-W','Fotodetector interior HDR color blanco'),
 row('AJ-MOTIONCAM-HDR-PHOD-W','Fotodetector interior HDR foto bajo demanda color blanco'),
 row('AJ-MOTIONCAMOUTDOOR-PHOD-W','Fotodetector exterior foto bajo demanda color blanco'),
 row('AJ-DOORPROTECT-W','Contacto magnético puerta/ventana color blanco'),
 row('AJ-DOORPROTECTPLUS-W','Contacto magnético puerta/ventana vibración color blanco'),
 row('AJ-COMBIPROTECT-W','Detector de movimiento y rotura de cristal color blanco'),
 row('AJ-KEYPAD-W','Teclado interior por código color blanco','Accesorios'),
 row('AJ-KEYPADPLUS-W','Teclado interior con lector RFID tarjetas y tags color blanco','Accesorios'),
 row('AJ-KEYPADCOMBI-W-DUMMY','Carcasa demostración teclado Combi con lector RFID','Repuestos'),
 row('AJ-PASS-W','Tarjeta RFID de proximidad color blanco','Accesorios'),
 row('10XAJ-TAG-W','Pack 10 llaveros Tag RFID color blanco','Accesorios'),
 row('AJ-STREETSIREN-W','Sirena exterior inalámbrica color blanco','Accesorios'),
 row('BATT-CR2','Pila para detectores de movimiento','Baterías y Pilas',{brand:'Otra'}),
 row('AJ-BULLETCAM-5-W','Cámara IP Bullet 5 MP lente fija color blanco','CCTV',{related_products:'AJ-JUNCTIONBOX-W'}),
 row('AJ-BULLETCAM-5-B','Cámara IP Bullet 5 MP lente fija color negro','CCTV',{related_products:'AJ-JUNCTIONBOX-B'}),
 row('AJ-JUNCTIONBOX-W','Caja de conexiones color blanco para cámaras','Accesorios'),
 row('AJ-JUNCTIONBOX-B','Caja de conexiones color negro para cámaras','Accesorios'),
 row('AJ-NVR104','Grabador NVR de 4 canales','Grabadores'),
 row('AJ-NVR108','Grabador NVR de 8 canales','Grabadores')
];
const first=(q,rows=fixture())=>parse(q,rows)[0];
test('Motor de movimiento: entiende lenguaje coloquial y deja fuera pilas y repuestos',()=>{
 for(const q of ['detectores movimiento','sensores movimiento','dos volumetricos','detector movimiento exterior','detector movimiento interior']){
  const p=first(q);assert.ok(p.choices.length,q);assert.ok(p.choices.every(x=>/^AJ-(MOTIONPROTECT(PLUS)?|OUTDOORPROTECT)-W$/.test(x.ref)),q);
 }
 assert.equal(first('pilas para detector de movimiento').choices.length,0);
 assert.equal(first('foto sensores para luz ambiente').kind,'general');
});
test('Fotodetectores y cambios de una palabra mantienen cantidad y función',()=>{
 const rows=fixture(),p=first('5 foto sensores',rows);
 assert.equal(p.kind,'foto');assert.equal(p.qty,5);
 const next=clarifyDetector(p,'demanda',rows,5,p.choices[0]);
 assert.equal(next.part.qty,5);assert.ok(next.part.choices.every(x=>/PHOD/.test(x.ref)));
 assert.equal(next.part.choices[0].ref,'AJ-MOTIONCAM-HDR-PHOD-W');
 assert.ok(clarifyDetector(p,'demanda y un grabador',rows,5,p.choices[0]).error);
 const opening=first('2 detectores de ventana',rows);
 assert.deepEqual(opening.choices.map(x=>x.ref),['AJ-DOORPROTECT-W','AJ-DOORPROTECTPLUS-W']);
 assert.equal(clarifyDetector(opening,'con vibracion',rows,2,opening.choices[0]).part.choices[0].ref,'AJ-DOORPROTECTPLUS-W');
});
test('Teclado con llavero exige referencia real y Hub compatible, sin añadir pack ni cambiar a 4G',()=>{
 const rows=fixture();
 const quote=parse('quiero 1 central con 2g, 5 detectores de movimiento y 2 de ventana con un teclado con llaveros y 1 sirena de exterior',rows);
 assert.deepEqual(quote.map(x=>[x.qty,x.choices[0]?.ref]),[[1,'AJ-HUB2-W'],[5,'AJ-MOTIONPROTECT-W'],[2,'AJ-DOORPROTECT-W'],[1,'AJ-KEYPADPLUS-W'],[1,'AJ-STREETSIREN-W']]);
 assert.equal(first('keypadcombi',rows).choices.length,0);
 assert.equal(parse('teclado con 2 llaveros',rows)[1].choices.length,0);
 assert.match(checkBundle([{ref:'AJ-HUB-W',qty:1},{ref:'AJ-KEYPADPLUS-W',qty:1}]).error,/no admite/);
});
test('Una nueva consulta emplea sus propias filas, precios y stock; no hay catálogo fijo',()=>{
 const old=fixture(),current=old.filter(x=>x.ref!=='AJ-MOTIONPROTECT-W').map(x=>({...x,pvp:111}));
 const a=first('detectores movimiento',old),b=first('detectores movimiento',current);
 assert.equal(a.choices[0].ref,'AJ-MOTIONPROTECT-W');assert.ok(b.choices.length);
 assert.ok(b.choices.every(x=>x.ref!=='AJ-MOTIONPROTECT-W'&&x.pvp===111));
 const duplicated=[...current,current.find(x=>x.ref==='AJ-MOTIONPROTECTPLUS-W')];
 assert.equal(createEngine(duplicated,global.ajaxFacetas).cat.get('AJ-MOTIONPROTECTPLUS-W'),null);
});
test('Hub instalado no se añade; más de una central obliga a concretar',()=>{
 const rows=fixture(),q='El cliente ya tiene AJ-HUB2-W y AJ-HUB2-4G-W. Ahora necesita 2 detectores interiores con foto bajo demanda';
 const c=readInstalled(q),lines=parse(c.query,rows).map(x=>({...x.choices[0],qty:x.qty}));
 assert.equal(lines.length,1);assert.equal(lines[0].ref,'AJ-MOTIONCAM-HDR-PHOD-W');
 assert.match(installedConstraint(c.owned,c.query,lines,0,0),/Indica con qué central/);
});
test('Accesorios conservan vínculo CSV exacto de cada cámara y no se mezclan por nombre',()=>{
 const rows=fixture(),white=rows.find(x=>x.ref==='AJ-BULLETCAM-5-W'),black=rows.find(x=>x.ref==='AJ-BULLETCAM-5-B');
 assert.deepEqual(boxes(white,rows,'soporte asociado').map(x=>x.ref),['AJ-JUNCTIONBOX-W']);
 assert.deepEqual(boxes(black,rows,'soporte asociado').map(x=>x.ref),['AJ-JUNCTIONBOX-B']);
 assert.deepEqual(boxes({...black,related_products:''},rows,'soporte asociado'),[]);
});

test('Bullet o domo con zoom de verdad conserva ambas alternativas y no obliga a dos partidas',()=>{
 const rows=[row('TEST-BULLET-VF','Cámara IP Bullet 5 MP lente varifocal','CCTV'),row('TEST-DOMO-VF','Cámara IP Domo 5 MP lente varifocal','CCTV')];
 const quote=parse('dos cámaras bullet o domo con zoom de verdad',rows);
 assert.equal(quote.length,1);assert.equal(quote[0].qty,2);assert.equal(quote[0].recommend,false);
 assert.deepEqual(new Set(quote[0].choices.map(x=>x.ref)),new Set(rows.map(x=>x.ref)));
});
