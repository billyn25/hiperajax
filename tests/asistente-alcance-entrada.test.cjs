const {test}=require('node:test'),assert=require('node:assert/strict');
global.ajaxFacetas=require('../facetas.js');global.ajaxCoincidencias=require('../coincidencias.js');
const {parse,validateDraftPlan,readInstalled,installedConstraint,associateCameraAccessories,boxes}=require('../asistente-presupuesto.js');
const K=require('../asistente-conocimiento.js');
const item=(ref,description,brand='Ajax',family='CCTV',related_products='')=>({ref,description,related_products,family,brand,pvp:99,stock:'available'});
const rows=[
 item('AJ-NVR116-W','Grabador NVR de 16 canales Ajax'),
 item('AJ-DOMECAM-MINI-5-0400-W','Cámara IP Domo 5 Megapixel Ajax - Color blanco','Ajax','Cámaras IP','AJ-MOUNTCAM-A1-W'),
 item('AJ-BULLETCAM-5-W','Cámara IP Bullet 5 Megapixel Ajax - Color blanco','Ajax','Cámaras IP'),
 item('TEST-HDD-2TB','Disco duro HDD SATA 2 TB para videovigilancia','Fixture'),
 item('TEST-HDD-4TB','Disco duro HDD SATA 4 TB para videovigilancia','Fixture'),
 item('AJ-MOUNTCAM-A1-W','Soporte de pared para cámara Ajax - Color blanco'),
 item('AJ-HOMESIREN-W','Sirena interior Ajax - Color Blanco','Ajax','Accesorios inalámbricos'),
 item('AJ-MOTIONPROTECT-W','Detector de movimiento PIR Ajax interior blanco','Ajax','Detectores'),
 item('AJ-MOTIONCAM-W','Detector de movimiento con foto Ajax - interior blanco','Ajax','Detectores'),
 item('TEST-NVR80','Grabador NVR de 8 canales - Ancho de banda de entrada: 80 Mbps - salida 160 Mbps','Fixture'),
 item('TEST-NVR100','Grabador NVR de 8 canales - 100 Mbps de entrada','Fixture'),
 item('TEST-NVR125','Grabador NVR de 8 canales - ancho de banda entrante 125 Mbps','Fixture'),
 item('TEST-NVROUT','Grabador NVR de 8 canales - 160 Mbps de salida','Fixture'),
 item('TEST-NVRBAD','Grabador NVR de 8 canales - entrada: 80 Mbps - ancho de banda de entrada 160 Mbps','Fixture')
];
const plan=parts=>parts.map((part,i)=>({key:String(i+1),part,selected:part.choices[0],qty:part.qty}));
const roles=p=>p.map(x=>[x.kind,x.qty]);
const refs=p=>p.choices.map(x=>x.ref).sort();
test('Commercial exclusions retain requested heads and quantities before any product resolution',()=>{
 for(const q of ['quiero un grabador de 16 canales con 5 domos y no quiero disco duro de 2 teras','quiero un grabador de 16 canales con 5 domos, no necesito disco de 2 teras']){
  const p=parse(q,rows);assert.deepEqual(roles(p),[['grabador',1],['camara',5]],q);assert.equal(validateDraftPlan(plan(p),rows).ok,true);
 }
 for(const q of ['5 domos y no hace falta disco duro de 2 teras','5 domos y ya tengo disco de 2 TB','5 domos y no quiero un disco de 2 TB ni dos soportes','cinco domos no necesito el disco de dos teras']){
  const p=parse(q,rows);assert.deepEqual(roles(p),[['camara',5]],q);assert.equal(validateDraftPlan(plan(p),rows).ok,true);
 }
});
test('Owned recorder is not a priced line; installed capacity is still checked',()=>{
 const c=readInstalled('5 domos y ya tengo grabador de 8 canales, 4 ocupados');
 const p=parse(c.query,rows);
 assert.deepEqual(roles(p),[['camara',5]]);assert.ok(c.owned.length);
 // Capacity with an explicit unambiguous inline ownership statement.
 const d=readInstalled('5 domos y ya tengo grabador de 8 canales con 4 ocupados');
 assert.match(installedConstraint(d.owned,d.query,[{...rows[1],qty:5}],5,0),/4 canales libres/);
});
test('Existing supports follow the chosen camera independently of excluded HDD',()=>{
 const p=parse('5 domos con sus soportes y no necesito disco de 2 TB',rows);
 assert.deepEqual(roles(p),[['camara',5],['caja-asociada',1]]);
 assert.equal(associateCameraAccessories(p).get(p[1]),p[0]);
 const mount=boxes(p[0].choices[0],rows,p[1].term)[0];assert.equal(mount.ref,'AJ-MOUNTCAM-A1-W');
 assert.equal(validateDraftPlan([{...plan(p)[0]},{...plan(p)[1],qty:5,parent:'1',selected:mount}],rows).ok,true);
});
test('A replacement after explicit contrast uses only its own quantity/capacity',()=>{
 for(const q of ['5 domos, no quiero disco de 2 TB, sí uno de 4 TB','5 domos y no necesito disco de 2 TB pero sí quiero 1 disco de 4 TB','5 domos no hace falta disco de 2TB y quiero uno de 4TB']){
  const p=parse(q,rows);
  assert.deepEqual(roles(p),[['camara',5],['disco',1]],q);assert.deepEqual(refs(p[1]),['TEST-HDD-4TB']);assert.equal(validateDraftPlan(plan(p),rows).ok,true);
 }
});
test('A relative storage condition is not a priced disk; unclear exclusions ask before transfer',()=>{
 for(const q of ['5 domos que no necesiten disco','5 domos y no quiero disco duro y 2 soportes','5 domos y no quiero cámaras']){
  const p=parse(q,rows);assert.equal(p[0].kind,'camara');assert.equal(p[0].qty,5);assert.ok(p.some(x=>x.kind==='alcance-pendiente'));assert.ok(!p.some(x=>x.kind==='disco'));assert.equal(validateDraftPlan(plan(p),rows).ok,false);
 }
});
test('Exclude product, not technical condition, and do not lose an affirmative line',()=>{
 const p=parse('5 domos y no quiero disco duro ni soportes, 1 sirena interior',rows);assert.deepEqual(roles(p),[['camara',5],['sirena-alarma',1]]);
 const c=parse('5 cámaras, no quiero domos',rows)[0];assert.deepEqual(refs(c),['AJ-BULLETCAM-5-W']);
 const d=parse('1 detector de movimiento, no quiero cámara',rows)[0];assert.deepEqual(refs(d),['AJ-MOTIONPROTECT-W']);
});
test('Equivalent inbound orders retain camera units and positive documented capacity only',()=>{
 for(const q of ['1 grabador de 8 canales con 100 Mbps de entrada y 5 domos','1 grabador de 8 canales con un ancho de banda de entrada de 100 Mbps y 5 domos','1 grabador de 8 canales con 100 Mbps de ancho de banda entrante, 5 domos']){
  const p=parse(q,rows);assert.deepEqual(roles(p),[['grabador',1],['camara',5]],q);
  assert.deepEqual(refs(p[0]),['TEST-NVR100','TEST-NVR125']);assert.equal(validateDraftPlan(plan(p),rows).ok,true);
  const wrong=plan(p);wrong[0].selected=rows.find(x=>x.ref==='TEST-NVR80');assert.equal(validateDraftPlan(wrong,rows).ok,false);
  const current=rows.map(x=>x.ref===p[0].choices[0].ref?{...x,description:'Grabador NVR de 8 canales - 160 Mbps de salida'}:x);
  assert.equal(validateDraftPlan(plan(p),current).ok,false);
 }
});
test('Strict decimal rate, contradictory proof and output-only facts are not interchangeable',()=>{
 for(const q of ['1 grabador de 8 canales ancho de banda entrante más de 100 Mbps','1 grabador de 8 canales con ancho de banda de entrada: 100,5 Mbps','1 grabador de 8 canales con más de 100 Mbps de entrada']){
  const p=parse(q,rows);assert.equal(p.length,1,q);assert.deepEqual(refs(p[0]),['TEST-NVR125'],q);
 }
 assert.equal(K.inboundEvidence('Entrada: 80 Mbps, 80 Mbps de entrada').value,80);
 assert.equal(K.inboundEvidence('Entrada: 80 Mbps, 100 Mbps de entrada').value,null);
 assert.equal(K.inboundEvidence('Salida: 160 Mbps; Gigabit').value,null);
});
test('Multiple recorders and scope uncertainty do not silently assign a rate',()=>{
 const p=parse('1 grabador de 8 canales con 100 Mbps de entrada y 1 grabador de 8 canales',rows);
 assert.deepEqual(roles(p),[['grabador',1],['grabador',1],['alcance-pendiente',null]]);
 assert.equal(validateDraftPlan(plan(p),rows).ok,false);
});
test('A later conflicting material exclusion cannot still silently charge that family',()=>{
 for(const q of ['5 domos con sus soportes y no quiero soportes','1 disco de 2 TB y no quiero disco de 2 TB','5 detectores de movimiento con foto y no quiero detector con foto']){
  const p=parse(q,rows);assert.ok(p.some(x=>x.kind==='alcance-pendiente'),q);assert.equal(validateDraftPlan(plan(p),rows).ok,false);
 }
 const p=parse('1 disco de 4 TB, no quiero disco de 2 TB',rows);assert.deepEqual(roles(p),[['disco',1]]);assert.deepEqual(refs(p[0]),['TEST-HDD-4TB']);
});
