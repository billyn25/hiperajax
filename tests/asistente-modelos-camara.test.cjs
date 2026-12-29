const {test}=require('node:test');
const assert=require('node:assert/strict');
global.ajaxCoincidencias=require('../coincidencias.js');
global.ajaxFacetas=require('../facetas.js');
const {parse,boxes}=require('../asistente-presupuesto.js');
const row=(ref,description,more={})=>({ref,description,family:'CCTV',brand:'Ajax',pvp:99,stock:'available',...more});
const fixture=()=>[
 row('AJ-BULLETCAM-5-W','Cámara IP Bullet 5 MP lente 2.8 mm ranura microSD color blanco',{pvp:257,related_products:'AJ-JUNCTIONBOX-W'}),
 row('AJ-BULLETCAM-5-B','Cámara IP Bullet 5 MP lente 2.8 mm ranura microSD color negro',{pvp:220,related_products:'AJ-JUNCTIONBOX-B'}),
 row('AJ-BULLETCAM-5-0400-W','Cámara IP Bullet 5 MP lente 4 mm ranura microSD color blanco',{pvp:200,related_products:'AJ-JUNCTIONBOX-W'}),
 row('AJ-BULLETCAM-8-W','Cámara IP Bullet 8 MP lente 2.8 mm ranura microSD color blanco',{pvp:190}),
 row('AJ-TURRETCAM-5-W','Cámara IP Turret 5 MP lente 2.8 mm ranura microSD color blanco',{pvp:240,related_products:'AJ-MOUNTCAM-A1-W'}),
 row('AJ-DOMECAM-5-W','Cámara IP Domo 5 MP lente 2.8 mm ranura microSD color blanco',{pvp:235}),
 row('AJ-JUNCTIONBOX-W','Caja de conexiones cámara blanca'),row('AJ-JUNCTIONBOX-B','Caja de conexiones cámara negra'),
 row('AJ-MOUNTCAM-A1-W','Soporte para cámara color blanco'),
 row('AJ-NVR104','Grabador NVR de 4 canales',{family:'Grabadores'})];
const refs=p=>p.choices.map(x=>x.ref);
test('Alias de familia y sufijo mantiene modelo exacto, cantidad, rol y relación',()=>{
 const rows=fixture();
 for(const [q,ref] of [['2 bulletcam 5w','AJ-BULLETCAM-5-W'],['2 bulletcam 5b','AJ-BULLETCAM-5-B'],['2 turretcam5 w','AJ-TURRETCAM-5-W'],['2 domecam 5w','AJ-DOMECAM-5-W'],['2 bulletcam 8w','AJ-BULLETCAM-8-W']]){
  const p=parse(q,rows)[0];
  assert.equal(p.kind,'camara',q);assert.equal(p.qty,2,q);assert.deepEqual(refs(p),[ref],q);
 }
 const parts=parse('necesito 2 bulletcam 5w con sus cajas y grabador de 4 canales',rows);
 assert.deepEqual(parts.map(p=>[p.qty,p.kind]),[[2,'camara'],[1,'caja-asociada'],[1,'grabador']]);
 assert.deepEqual(boxes(parts[0].choices[0],rows,parts[1].term).map(x=>x.ref),['AJ-JUNCTIONBOX-W']);
 assert.deepEqual(boxes(rows[4],rows,'soporte asociado').map(x=>x.ref),['AJ-MOUNTCAM-A1-W']);
});
test('Alias ausente, duplicado, agotado, coloreado u óptica incompatible no sustituye',()=>{
 const rows=fixture();
 for(const cat of [rows.filter(r=>r.ref!=='AJ-BULLETCAM-5-W'),[...rows,rows[0]],rows.map(r=>r===rows[0]?{...r,stock:'unavailable'}:r),rows.map(r=>r===rows[0]?{...r,pvp:0}:r)]){
  const p=parse('bulletcam 5w',cat)[0];assert.deepEqual(refs(p),[]);assert.match(p.pending,/no se sustituye/);
 }
 for(const q of ['bulletcam 5w negra','bulletcam 5w 4 mm','bulletcam 5w varifocal','bulletcam 5w hikvision'])assert.deepEqual(refs(parse(q,rows)[0]),[],q);
 assert.deepEqual(refs(parse('bulletcam de 5 w de consumo',rows)[0]),[]);
 assert.deepEqual(refs(parse('AJ-BULLETCAM-5-W',rows)[0]),['AJ-BULLETCAM-5-W']);
});
test('Óptica separada por coma no es una partida de cuatro unidades, conserva otras líneas',()=>{
 const rows=fixture();
 const p=parse('2 bulletcam 5 mp, 4 mm y un grabador de 4 canales',rows);
 assert.deepEqual(p.map(x=>[x.kind,x.qty,refs(x)]),[['camara',2,['AJ-BULLETCAM-5-0400-W']],['grabador',1,['AJ-NVR104']]]);
 assert.deepEqual(refs(parse('2 bulletcam 5w, 2,8 mm con tarjeta sd',rows)[0]),['AJ-BULLETCAM-5-W']);
 assert.equal(parse('2 bulletcam 5w, 2,8 mm con tarjeta sd',rows).length,1);
});
