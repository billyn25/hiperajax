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

test('Cámaras genéricas: todas las cámaras válidas, sin pilas ni accesorios, y elección explícita',()=>{
 const rows=fixture();
 const cameraRows=Array.from({length:20},(_,i)=>row('TEST-CAMERA-'+i,'Cámara IP Bullet 5 MP lente 2.8 mm color blanco',{brand:'Safire',family:'Cámaras IP',pvp:120+i}));
 const junk=[
  row('TEST-BATT','Batería para cámaras IP',{family:'Pilas'}),
  row('TEST-SPARE','Cámara IP de demostración',{family:'Repuestos'}),
  row('TEST-MOUNT','Soporte universal de cámaras',{family:'Accesorios CCTV'}),
  row('TEST-CAMERA-UNPRICED','Cámara IP Bullet 5 MP',{pvp:0}),
  row('TEST-CAMERA-EMPTY','Cámara IP Bullet 5 MP',{stock:'unavailable'}),
  row('TEST-MOTIONCAM','Detector de movimiento con foto para cámaras',{family:'Detectores'})];
 const cat=[...rows,...cameraRows,...junk];
 const p=parse('quiero 2 camaras',cat)[0];
 assert.equal(p.kind,'camara');assert.equal(p.qty,2);assert.equal(p.recommend,false);
 assert.equal(p.choices.length,26);
 assert.deepEqual(new Set(refs(p)),new Set([...rows.slice(0,6),...cameraRows].map(x=>x.ref)));
 const req=parse('2 camaras ip 5 mp',cat)[0];
 assert.equal(req.qty,2);assert.equal(req.recommend,false);assert.equal(req.choices.length,25);
 assert.ok(req.choices.every(x=>x.description.includes('5 MP')));
 const combo=parse('un grabador de 4 canales y 2 camaras',cat);
 assert.deepEqual(combo.map(p=>[p.kind,p.qty]),[['grabador',1],['camara',2]]);
 assert.equal(combo[1].choices.length,26);
 assert.deepEqual(refs(parse('2 camaras de consumo solar especial',cat)[0]),[]);
 assert.deepEqual(refs(parse('2 camaras sin ip',cat)[0]),[]);
});

test('La cámara es el producto y un grabador indicado como destino nunca hereda su cantidad',()=>{
 const rows=fixture();
 for(const q of ['quiero 2 cámaras para un grabador de 4 canales','2 cámaras para el grabador de 4 canales','2 cámaras para mi NVR de 4 canales','2 BulletCam 5W para mi grabador de 4 canales','dos cámaras para conectar al grabador de 4 canales','2 cámaras compatibles con mi grabador de 4 canales','2 cámaras para mi DVR de 4 canales','2 AJ-BULLETCAM-5-W para mi AJ-NVR104']){
  const parts=parse(q,rows);
  assert.equal(parts.length,1,q);
  const x=parts[0];assert.equal(x.kind,'camara',q);assert.equal(x.qty,2,q);assert.ok(x.recorderContext?.question,q);
  assert.ok(x.choices.length,q);assert.ok(x.choices.every(p=>/^Cámara IP/.test(p.description)),q);
  if(q.includes('BulletCam')||q.includes('AJ-BULLETCAM'))assert.deepEqual(refs(x),['AJ-BULLETCAM-5-W'],q);
  if(q.includes('mi '))assert.equal(x.recorderContext.owned,true,q);
 }
 for(const q of ['2 camaras y un grabador de 4 canales','2 camaras con un grabador de 4 canales']){
  assert.deepEqual(parse(q,rows).map(p=>[p.kind,p.qty]),[['camara',2],['grabador',1]],q);
  assert.equal(parse(q,rows)[0].recorderContext,undefined,q);
 }
 assert.deepEqual(parse('grabador de 4 canales',rows).map(p=>[p.kind,p.qty]),[['grabador',1]]);
 assert.deepEqual(parse('2 camaras sin grabador',rows).map(p=>[p.kind,p.qty]),[['camara',2]]);
 assert.equal(parse('2 camaras sin grabador',rows)[0].recorderContext,undefined);
 const absent=rows.filter(p=>p.ref!=='AJ-BULLETCAM-5-W');
 const missing=parse('2 bulletcam 5w para mi grabador de 4 canales',absent)[0];
 assert.equal(missing.kind,'camara');assert.equal(missing.qty,2);assert.deepEqual(refs(missing),[]);
 assert.ok(missing.recorderContext);
});
