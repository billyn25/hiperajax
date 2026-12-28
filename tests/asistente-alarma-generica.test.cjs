const {test}=require('node:test'),assert=require('node:assert/strict');
global.ajaxFacetas=require('../facetas.js');global.ajaxCoincidencias=require('../coincidencias.js');
const {parse,clarifyCentral,clarifyDetector,checkBundle}=require('../asistente-presupuesto.js');
const p=(ref,description,family='Ajax Inalámbrico · Centrales',brand='Ajax',pvp=100)=>({ref,description,family,brand,pvp,stock:'available'});
const hub=p('AJ-HUB-W','Central receptora de alarma Ajax Hub blanco 2G GPRS');
const hub2=p('AJ-HUB2-4G-W','Central de alarma Ajax Hub 2 4G Color blanco');
const hub2b=p('AJ-HUB2-4G-B','Central de alarma Ajax Hub 2 4G Color negro');
const bp=p('AJ-HUBBP-W','Central de alarma Ajax 4G autónoma');
const dc=p('AJ-HUB2-DC6V-W','Central de alarma Ajax Hub 2 6 V DC');
const kit=p('AJ-HUB2KIT4G-PHOD-W','Kit de alarma profesional - 4G - Fotodetector PhOD','Kits');
const bat=p('AJ-BATT-W','Pila para alarma Ajax','Pilas');
const keypad=p('AJ-KEYPAD-W','Teclado de alarma Ajax','Teclados');
const door=p('AJ-DOORPROTECT-W','Contacto magnético puerta/ventana - Inalámbrico 868 MHz Jeweller','Ajax');
const motion=p('AJ-MOTIONPROTECT-W','Detector de movimiento interior - Inalámbrico','Detectores');
const rows=[hub,hub2,hub2b,bp,dc,kit,bat,keypad,door,motion];
const refs=x=>x.choices.map(p=>p.ref);
test('Exact customer request: alarm is central and generic detectors retain five units',()=>{
 const [panel,det]=parse('quiero una alarma con 5 detectores',rows);
 assert.equal(panel.kind,'central');assert.equal(panel.qty,1);assert.equal(panel.recommend,false);
 assert.deepEqual(new Set(refs(panel)),new Set([hub.ref,hub2.ref,hub2b.ref]));
 assert.equal(det.kind,'detector-ambiguo');assert.equal(det.qty,5);
 assert.equal(det.choices.length,0);assert(det.options.some(x=>x.query==='detector de movimiento'));
 const c=clarifyCentral(panel,'4g blanca',rows,1);
 assert.deepEqual(refs(c.part),[hub2.ref]);assert.equal(c.part.qty,1);
 const d=clarifyDetector(det,'movimiento',rows,5);
 assert.equal(d.part.qty,5);assert.deepEqual(refs(d.part),[motion.ref]);
});
test('Generic alarm intent works across common phrasings and preserves color and shorthand',()=>{
 for(const q of ['quiero una alarma','un sistema de alarma con 5 sensores','equipo de alarma para una vivienda','panel de control','una alarma para mi casa','una alarma con dos de ventana']){
  const [panel]=parse(q,rows);assert.equal(panel.kind,'central',q);assert(!refs(panel).some(r=>[bp.ref,dc.ref,kit.ref,bat.ref,keypad.ref].includes(r)),q);
 }
 const [panel,window]=parse('una alarma blanca con dos de ventana',rows);
 assert.deepEqual(new Set(refs(panel)),new Set([hub.ref,hub2.ref]));assert.equal(window.kind,'apertura');assert.equal(window.qty,2);assert.deepEqual(refs(window),[door.ref]);
});
test('Explicit 4G and kit remain different, smoke is not a panel, accessory alone cannot substitute',()=>{
 assert.equal(parse('alarma 4g con dos de puerta',rows)[0].choices[0].ref,hub2.ref);
 assert.equal(parse('kit de alarma Ajax con foto',rows)[0].kind,'kit-alarma');
 assert.equal(parse('alarma de humo',rows)[0].kind,'humo');
 assert.notEqual(parse('pila para alarma',rows)[0].kind,'central');
 const [p,d]=parse('quiero una alarma con 5 detectores',[bat,keypad,door]);
 assert.equal(p.kind,'central');assert.equal(p.choices.length,0);assert.equal(d.qty,5);
});
