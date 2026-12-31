const {test}=require('node:test'),assert=require('node:assert/strict');
global.ajaxFacetas=require('../facetas.js');global.ajaxCoincidencias=require('../coincidencias.js');
const {parse,validateDraftPlan}=require('../asistente-presupuesto.js');
const K=require('../asistente-conocimiento.js');
const row=(ref,description,extra={})=>({ref,description,pvp:100,brand:'Safire',family:'CCTV',stock:'available',...extra});
const rows=[
 row('TEST-NO','Switch de 8 puertos RJ45 Gigabit sin PoE'),
 row('TEST-UNKNOWN','Switch de 8 puertos Gigabit'),
 row('TEST-INPUT','Switch de 8 puertos Gigabit, 1 puerto PoE de entrada'),
 row('TEST-FOUR','Switch - 4 puertos PoE Gigabit'),
 row('TEST-FIVE','Switch - 5 puertos PoE Gigabit'),
 row('TEST-EIGHT','Switch - 8 puertos PoE+ Gigabit'),
 row('TEST-TOTAL','Switch de 8 puertos RJ45 - 4 puertos PoE 10/100 Mbps - 1 uplink gigabit'),
 row('TEST-CONTRADICT','Switch - Sin PoE - 4 puertos PoE Gigabit'),
 row('TEST-ACCESSORY','Soporte para switch 8 puertos PoE'),
 row('TEST-NVR-NO','Grabador NVR de 8 canales - sin PoE'),
 row('TEST-NVR-YES','Grabador NVR de 8 canales - 4 puertos PoE'),
 row('TEST-NVR-UNKNOWN','Grabador NVR de 8 canales'),
 row('TEST-PD','Switch - 1 puerto PoE++ de entrada - 4 puertos PoE+ Gigabit'),
 row('AJ-BULLETCAM-5-W','Cámara IP Bullet 5 Megapixel Ajax - Color Blanco',{brand:'Ajax',family:'Cámaras IP'})
];
const refs=(q,data=rows)=>{const p=parse(q,data);assert.equal(p.length,1,q);return p[0].choices.map(x=>x.ref).sort();};
const check=(q,expected,data=rows)=>assert.deepEqual(refs(q,data),expected.sort());
const plans=(q,ref,data=rows)=>[{key:'A',qty:1,part:parse(q,data)[0],selected:data.find(x=>x.ref===ref)}];
test('negative output is never a powered switch, input only or unknown',()=>{for(const t of ['1 switch sin PoE','switch no PoE','switch sin puertos PoE','switch de 8 puertos sin PoE','conmutador sin PoE'])check(t,['TEST-NO']);});
test('negative with unspecified other capability asks instead of assuming',()=>{for(const q of ['switch no necesito PoE','switch sin PoE y con PoE','switch sin PoE de entrada'])check(q,[]);});
test('positive output requires actual count, not input, unknown, contradictory, accessory',()=>check('switch PoE',['TEST-FOUR','TEST-FIVE','TEST-EIGHT','TEST-TOTAL','TEST-PD']));
test('minimum count uses greater or equal, with no exact count in CSV',()=>{check('switch de al menos 6 puertos PoE',['TEST-EIGHT']);check('switch de al menos 5 puertos PoE',['TEST-EIGHT'],rows.filter(x=>x.ref!=='TEST-FIVE'));check('switch de mínimo seis puertos PoE',['TEST-EIGHT']);});
test('maximum bounds inclusive but still positive PoE output',()=>{check('switch de máximo 5 puertos PoE',['TEST-FOUR','TEST-FIVE','TEST-TOTAL','TEST-PD']);check('switch de hasta 4 puertos PoE',['TEST-FOUR','TEST-TOTAL','TEST-PD']);});
test('exact unqualified count keeps equality; total RJ45 count does not equal powered output',()=>{check('switch de 5 puertos PoE',['TEST-FIVE']);check('switch de 8 puertos PoE',['TEST-EIGHT']);check('switch PoE gigabit de 4 puertos',['TEST-FOUR','TEST-PD']);});
test('recorder uses same output constraints, independently of channels',()=>{check('grabador de 8 canales sin PoE',['TEST-NVR-NO']);check('grabador de 8 canales con PoE',['TEST-NVR-YES']);check('grabador de 8 canales con al menos 5 puertos PoE',[]);check('grabador de 8 canales con máximo 4 puertos PoE',['TEST-NVR-YES']);});
test('gigabit uplink only cannot meet powered gigabit and output tier cannot use input tier',()=>{check('switch de 4 puertos PoE+ giga',['TEST-PD']);check('switch de 4 puertos PoE++ giga',[]);check('switch de 4 puertos PoE de salida y 1 puerto PoE de entrada',['TEST-PD']);});
test('binary positive and negative evidence is independently typed',()=>{const f=K.compile(rows,'supplier',global.ajaxFacetas);assert.equal(f.get('TEST-NO').facts.poeOutput.value,false);assert.equal(f.get('TEST-INPUT').facts.poeOutput,undefined);assert.equal(f.get('TEST-CONTRADICT').facts.poeOutputs,undefined);assert.equal(f.get('TEST-TOTAL').facts.poeOutputs.value,4);assert.equal(f.get('TEST-TOTAL').facts.ethernetPorts.value,8);});
test('same snapshot pinned wrong candidate rejected atomically',()=>{for(const [q,wrong] of [['switch sin PoE','TEST-FOUR'],['switch PoE','TEST-INPUT'],['switch de al menos 6 puertos PoE','TEST-FIVE'],['switch de maximo 5 puertos PoE','TEST-EIGHT'],['switch de 8 puertos PoE','TEST-TOTAL'],['switch de 4 puertos PoE giga','TEST-TOTAL'],['grabador de 8 canales sin PoE','TEST-NVR-YES']])assert.equal(validateDraftPlan(plans(q,wrong),rows).ok,false,q);});
test('same snapshot correct selections transfer; changed output proof blocks whole plan',()=>{for(const [q,ref] of [['switch sin PoE','TEST-NO'],['switch de al menos 6 puertos PoE','TEST-EIGHT'],['switch de máximo 5 puertos PoE','TEST-FOUR']]){const plan=plans(q,ref);assert.equal(validateDraftPlan(plan,rows).ok,true,q);const changed=rows.map(r=>r.ref===ref?{...r,description:'Switch con 8 puertos RJ45'}:r);assert.equal(validateDraftPlan(plan,changed).ok,false,q);}});
test('stock and PVP remain strict; duplicate references cannot transfer',()=>{check('switch de 8 puertos PoE',[],rows.map(r=>r.ref==='TEST-EIGHT'?{...r,pvp:0}:r));check('switch de 8 puertos PoE',[],rows.map(r=>r.ref==='TEST-EIGHT'?{...r,stock:'unavailable'}:r));check('switch de 8 puertos PoE',[],[...rows,rows[5]]);});
test('real colloquial recorder plus five bullet plus swith pòe stays three separate quantities',()=>{const p=parse('quiero 1 grabador de 8 canales con 5 ip bullet y un swith pòe',rows);assert.deepEqual(p.map(x=>x.qty),[1,5,1]);assert.deepEqual(p.map(x=>x.kind),['grabador','camara','switch-poe']);assert(!p[2].choices.some(x=>x.ref==='TEST-INPUT'));});
