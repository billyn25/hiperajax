const {test}=require('node:test');
const assert=require('node:assert/strict');
global.ajaxCoincidencias=require('../coincidencias.js');
global.ajaxFacetas=require('../facetas.js');
const {parse,boxes,associateCameraAccessories,validateDraftPlan}=require('../asistente-presupuesto.js');
const p=(ref,description,related_products='')=>({ref,description,related_products,family:'CCTV',brand:'Ajax',pvp:99,stock:'available'});
const dome=p('AJ-DOMECAM-MINI-5-0400-W','Cámara IP Domo 5 Megapixel Ajax - Color blanco','AJ-MOUNTCAM-A1-W;AJ-JUNCTIONBOX-W;TEST-SWITCH');
const turret=p('AJ-TURRETCAM-5-W','Cámara IP Turret 5 MP - Color blanco','AJ-JUNCTIONBOX-W');
const bullet=p('AJ-BULLETCAM-5-W','Cámara IP Bullet 5 MP - Color blanco','AJ-JUNCTIONBOX-W');
const mount=p('AJ-MOUNTCAM-A1-W','Soporte de pared para cámara Ajax - Color blanco');
const box=p('AJ-JUNCTIONBOX-W','Caja de conexiones cámara blanca');
const reverse=p('TEST-REVERSE','Soporte para domo de pared',dome.ref);
const sw=p('TEST-SWITCH','Switch PoE para cámaras domo');
const rows=[dome,turret,bullet,mount,box,reverse,sw];
const explicitCases=[
 ['5 domos y 2 soportes para domos','soporte asociado',2],
 ['5 domos, dos soportes de pared para los domos','soporte de pared asociado',2],
 ['5 domos con 2 soportes compatibles','soporte asociado',2],
 ['5 domos, soportes para domos x2','soporte asociado',2],
 ['5 domos; 2 uds de soportes de pared para domos','soporte de pared asociado',2],
 ['5 domos 2 cajas de conexiones para ellas','caja asociada',2],
 ['5 domos y 3 cajas para las cámaras domo','caja asociada',3],
 ['5 domos y 2× soportes de techo para cámaras domo','soporte de techo asociado',2]
];
for(const [q,term,qty] of explicitCases)test('separate head and explicit units: '+q,()=>{
 const parts=parse(q,rows);
 assert.equal(parts.length,2);
 const [camera,child]=parts;
 assert.equal(camera.kind,'camara');assert.equal(camera.qty,5);
 assert.equal(child.kind,'caja-asociada');assert.equal(child.term,term);assert.equal(child.qty,qty);assert.equal(child.quantityMode,'explicit');
 assert.equal(associateCameraAccessories(parts).get(child),camera);
 assert.equal(child.choices.length,0);
});
test('implicit support still follows the chosen camera group',()=>{
 const parts=parse('5 domos sus soportes',rows);
 assert.equal(parts[1].quantityMode,'per-camera');
 assert.equal(associateCameraAccessories(parts).get(parts[1]),parts[0]);
 assert.deepEqual(boxes(dome,rows,parts[1].term).map(x=>x.ref).sort(),[mount.ref,box.ref].sort());
});
test('two actual camera groups remain two groups',()=>{
 const parts=parse('5 domos y 2 domos',rows);
 assert.deepEqual(parts.map(p=>[p.kind,p.qty]),[['camara',5],['camara',2]]);
});
test('scoped request with multiple groups finds only the intended group',()=>{
 const parts=parse('5 domos y 3 bullet y dos soportes para domos',rows);
 assert.deepEqual(parts.map(p=>[p.kind,p.qty]),[['camara',5],['camara',3],['caja-asociada',2]]);
 assert.equal(associateCameraAccessories(parts).get(parts[2]),parts[0]);
});
for(const q of ['5 domos y 3 domos y dos soportes para domos','3 bullet y dos soportes para domos','5 domos y 2 soportes negros para domos','2 soportes para domos'])test('uncertainty holds explicit accessory: '+q,()=>{
 const parts=parse(q,rows),child=parts.at(-1);
 assert.equal(child.kind,'caja-asociada');assert.equal(child.qty,2);assert.equal(child.quantityMode,'explicit');assert.equal(child.choices.length,0);
 assert.equal(associateCameraAccessories(parts).has(child),false);
});
function plan(text, camera=dome, accessory=mount, cameraQty=5, childQty=2){
 const [a,b]=parse(text,rows);
 return [{key:'a',part:a,selected:camera,qty:cameraQty},{key:'b',parent:'a',part:b,selected:accessory,qty:childQty}];
}
test('explicit subset validates exact directed link and independent edited quantities',()=>{
 const a=plan(explicitCases[1][0]);
 assert.deepEqual(validateDraftPlan(a,rows).lines.map(x=>[x.ref,x.qty]),[[dome.ref,5],[mount.ref,2]]);
 a[0].qty=7;
 assert.deepEqual(validateDraftPlan(a,rows).lines.map(x=>x.qty),[7,2]);
 a[1].qty=3;assert.equal(validateDraftPlan(a,rows).ok,true);
});
test('per-camera quantity still enforced atomically',()=>{
 const a=plan('5 domos sus soportes',dome,mount,5,5);
 assert.equal(validateDraftPlan(a,rows).ok,true);
 a[1].qty=2;assert.equal(validateDraftPlan(a,rows).ok,false);
});
test('wrong parent, reverse link, wrong type, stock, price or deleted link all hold',()=>{
 const a=plan(explicitCases[1][0]);
 for(const selected of [reverse,box,sw])assert.equal(validateDraftPlan([a[0],{...a[1],selected}],rows).ok,false);
 for(const replacement of [{...mount,stock:'unavailable'},{...mount,pvp:100},{...mount,pvp:0},{...dome,related_products:''}])assert.equal(validateDraftPlan(a,rows.map(r=>r.ref===replacement.ref?replacement:r)).ok,false);
 assert.equal(validateDraftPlan([{...a[0],part:{kind:'camara',term:'bullet'},selected:bullet},a[1]],rows).ok,false);
 assert.equal(validateDraftPlan([a[0],{...a[1],parent:null}],rows).ok,false);
 assert.equal(validateDraftPlan([a[0],{...a[1],parent:'b'}],rows).ok,false);
});
