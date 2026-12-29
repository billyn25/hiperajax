const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
global.ajaxFacetas=require('../facetas.js');
global.ajaxCoincidencias=require('../coincidencias.js');
const {parse,boxes,validateDraftPlan}=require('../asistente-presupuesto.js');
const p=(ref,description,stock='available',more={})=>({ref,description,stock,brand:'Ajax',pvp:99,family:'Ajax CCTV',...more});
const white=p('AJ-BULLETCAM-8-W','Cámara IP Bullet 8 Megapixel Ajax - Lente 2.8 mm - Color blanco','available',{related_products:'AJ-JUNCTIONBOX-W'}),
black=p('AJ-BULLETCAM-8-B','Cámara IP Bullet 8 Megapixel Ajax - Lente 2.8 mm - Color negro','available',{related_products:'AJ-JUNCTIONBOX-B'}),
wj=p('AJ-JUNCTIONBOX-W','Caja de conexiones - Para cámaras Bullet, Domo y Turret Ajax - Color blanco','low'),
bj=p('AJ-JUNCTIONBOX-B','Caja de conexiones - Para cámaras Bullet, Domo y Turret Ajax - Color negro','unavailable'),
nvr=p('AJ-NVR108-B','Grabador NVR de 8 canales Ajax');
const cat=[white,black,wj,bj,nvr];
test('Five bullets with matching boxes, resolution and colour retained',()=>{
 const [camera,accessory]=parse('5 camaras bulet blancas de 8 megapixeles y su soporte de conexiones',cat);
 assert.equal(camera.qty,5);
 assert.equal(camera.recommend,true);
 assert.deepEqual(camera.choices.map(p=>p.ref),[white.ref]);
 assert.equal(accessory.kind,'caja-asociada');
 assert.deepEqual(boxes(white,cat).map(x=>[x.ref,x.match]),[[wj.ref,'Caja de conexiones · relacionado con '+white.ref+' en el CSV']]);
 assert.equal(boxes(black,cat)[0].stock,'unavailable');
});
test('Do not infer box for an unlisted camera variant',()=>{
 const camera=p('AJ-BULLETCAM-8-HL-W','Cámara IP Bullet 8 MP Ajax');
 assert.deepEqual(boxes(camera,cat),[]);
 assert.deepEqual(boxes({...camera,related_products:wj.ref},cat).map(x=>x.ref),[wj.ref]);
});
test('Do not put 5 cameras on a 4-channel recorder',()=>{
 const [record,camera]=parse('un grabador de 4 canales con 5 bullet',cat);
 assert.equal(record.choices.length,0);
 assert.match(record.pending,/supera/);
 assert.equal(camera.qty,5);
});
test('Filtered bridge validates every line before adding and preserves existing items',()=>{
 const src=fs.readFileSync(require.resolve('../app.js'),'utf8');
 const block=src.slice(src.indexOf('let hxCatalogoParaAsistente='),src.indexOf('function normaliza('));
 const empty={name:'Línea previa'};
 const lineas=[empty], w={HXA_VALIDATE_PLAN:validateDraftPlan};
 const c=vm.createContext({window:w,lineas,hxRefProducto:s=>s.toUpperCase(),normaliza:s=>s.toLowerCase(),hxPrecioIgual:(x,y)=>x===y,hxDescripcionCortaProducto:p=>p.description,hxFamiliaAjax:()=>true,descuentoActual:()=>20,hxToastGlobal:()=>{},render:()=>{}});
 vm.runInContext(block,c);
 c.filtered=[{name:white.ref,description:white.description,pvp:99,stock:'high',brand:white.brand,family:white.family,related_products:wj.ref},{name:wj.ref,description:wj.description,pvp:99,stock:'low',brand:wj.brand,family:wj.family}];
 const plan=[{key:'camera',part:{kind:'camara',term:'cámara bullet 8 MP blanca'},selected:white,qty:5},{key:'box',parent:'camera',part:{kind:'caja-asociada',term:'caja asociada'},selected:wj,qty:5}];
 vm.runInContext('hxCatalogoParaAsistente=filtered;',c);
 assert.equal(w.HX_CATALOGO_ASISTENTE.append([{ref:white.ref,pvp:99,qty:5},{ref:wj.ref,pvp:90,qty:5}],plan),false);
 assert.deepEqual(lineas,[empty]);
 assert.equal(w.HX_CATALOGO_ASISTENTE.append([{ref:white.ref,pvp:99,qty:5},{ref:wj.ref,pvp:99,qty:5}],plan),true);
 assert.equal(lineas[0],empty);
 assert.deepEqual(lineas.slice(1).map(x=>[x.name,x.qty,x.dto]),[[white.ref,5,20],[wj.ref,5,20]]);
 const origin=lineas.slice();
 const items=[{ref:white.ref,pvp:99,qty:5},{ref:wj.ref,pvp:99,qty:5}];
 assert.equal(w.HX_CATALOGO_ASISTENTE.append(items),false);
 c.filtered[0].related_products='';c.filtered[1].related_products=white.ref;
 assert.equal(w.HX_CATALOGO_ASISTENTE.append(items,plan),false);
 assert.match(w.HX_CATALOGO_ASISTENTE.lastError,/compatibilidad/);
 assert.deepEqual(lineas,origin);
 c.filtered[0].related_products=wj.ref;c.filtered[1].related_products='';
 c.filtered.push({name:'UNRELATED',description:'Pila',pvp:99,stock:'high'});
 assert.equal(w.HX_CATALOGO_ASISTENTE.append(items,plan),true);
 assert.equal(lineas.length,5);
});
test('The 1 TB disk summary never copies the long supplier description',()=>{
 const disk=p('HD1TB','Disco duro de 1 TB en formato 3.5" con interfaz SATA. '+ 'Texto largo del proveedor. '.repeat(60),'available',{brand:'Seagate'});
 const result=parse('quiero 1 grabador de 4 canales con 1 disco duro de 1 tera y 6 camaras bullet de 5 megapixel',[...cat,disk]);
 assert.equal(result.length,3);
 assert.match(result[0].pending,/supera/);
 assert.equal(result[1].choices[0].label,'Seagate · 1 TB · SATA · HDD');
 assert.equal(result[2].qty,6);
});
test('Generic supports refer back to the turret cameras even after a disk',()=>{
 const camera=p('AJ-TURRETCAM-5-0400-B','Cámara IP Turret 5 MP Ajax - lente 4 mm - color negro','available',{related_products:'AJ-MOUNTCAM-A1-B;AJ-JUNCTIONBOX-B'});
 const disk=p('HD4TB-T','Disco duro SATA de 4 TB', 'available',{brand:'Toshiba'});
 const mount=p('AJ-MOUNTCAM-A1-B','Soporte - Para cámaras Bullet, Domo y Turret Ajax - Instalación en pared o poste');
 const wrongBrand=p('OTHER-MOUNTCAM','Soporte para cámaras turret', 'available',{brand:'Other'});
 const rows=[camera,disk,mount,wrongBrand,white,wj,bj,nvr];
 const [rec,cam,drive,ac]=parse('quiero un grabador de 4 canales con 5 camaras turret de 5 megapixeles y un disco duro de 4 teras y los soportes de las camaras',rows);
 assert.equal(rec.channels,4);
 assert.equal(cam.qty,5);
 assert.equal(drive.choices[0].ref,disk.ref);
 assert.equal(ac.title,'Soporte de cámara');
 assert.deepEqual(boxes(cam.choices[0],rows,ac.term).map(x=>[x.ref,x.accessoryGroup]),[[bj.ref,'Cajas de conexiones'],[mount.ref,'Soportes de montaje']]);
 assert.deepEqual(boxes(cam.choices[0],rows,'soporte de pared asociado').map(x=>x.ref),[mount.ref]);
 assert.deepEqual(boxes(cam.choices[0],rows,'soporte de techo asociado'),[]);
});
test('Connection support is a box; a compatible support does not assume a box',()=>{
 for(const term of ['su soporte de conexión','soportes de conexion','sus cajas de conexiones']){
  const [,ac]=parse('5 cámaras bullet de 8 MP y '+term,cat);
  assert.equal(ac.term,'caja asociada',term);
 }
 for(const term of ['soportes compatibles','los soportes compatibles con las cámaras','sus soportes para las cámaras']){
  const [,ac]=parse('5 cámaras bullet de 8 MP y '+term,cat);
  assert.equal(ac.term,'soporte asociado',term);
 }
});
test('Opening uses product intent, a bare detector asks rather than guessing',()=>{
 const door=p('AJ-DOORPROTECT-W','Contacto magnético puerta/ventana - Inalámbrico 868 MHz Jeweller');
 const plus=p('AJ-DOORPROTECTPLUS-W','Contacto magnético puerta/ventana - Detector impacto e inclinación - Inalámbrico Jeweller');
 const unrelated=p('AJ-OTHER','Teclado para controlar la puerta de una vivienda');
 const windowAccessories=p('AJ-DUMMY','Lente para contacto magnético puerta/ventana');
 for(const term of ['detector de puerta','detector de ventana','contacto magnético']){
  const [part]=parse('2 '+term,[door,plus,unrelated,windowAccessories]);
  assert.equal(part.qty,2);assert.equal(part.choices[0].ref,door.ref);assert.equal(part.recommend,true);
  assert.deepEqual(part.choices.map(p=>p.ref),[door.ref,plus.ref]);
 }
 assert.deepEqual(parse('detector de ventana con inclinación',[door,plus])[0].choices.map(x=>x.ref),[plus.ref]);
 const [ambiguous]=parse('3 detectores Ajax',[door,plus]);
 assert.equal(ambiguous.qty,3);assert.equal(ambiguous.choices.length,0);assert.ok(ambiguous.options.some(p=>p.short==='Puerta o ventana'));
});
test('A generic domo can present labelled turret alternatives without overriding MP or explicit DomeCam',()=>{
 const dome=p('AJ-DOMECAM-5-W','Cámara IP Domo 5 MP Ajax - Color blanco');
 const turret=p('AJ-TURRETCAM-5-W','Cámara IP Turret 5 MP Ajax - Color blanco');
 const wrong=p('AJ-TURRETCAM-8-W','Cámara IP Turret 8 MP Ajax - Color blanco');
 const r=[dome,turret,wrong];
 assert.deepEqual(parse('domo de 5 MP blanco',r)[0].choices.map(q=>[q.ref,q.form]),[[dome.ref,'Domo'],[turret.ref,'Turret']]);
 assert.deepEqual(parse('domecam de 5 MP',r)[0].choices.map(q=>q.ref),[dome.ref]);
 assert.deepEqual(parse('turret de 5 MP',r)[0].choices.map(q=>q.ref),[turret.ref]);
});
test('Hub context interprets photo sensors without silently making them outdoor',()=>{
 const hub=p('AJ-HUB2-4G-W','Central receptora de alarma de Ajax - Inalámbrico 868 MHz - 4G','available',{family:'Ajax Inalámbrico · Centrales'});
 const inHdr=p('AJ-MOTIONCAM-HDR-W','Fotodetector interior - HDR');
 const inPhod=p('AJ-MOTIONCAM-HDR-PHOD-W','Fotodetector interior - HDR - Foto bajo demanda');
 const outHdr=p('AJ-MOTIONCAMOUTDOOR-W','Fotodetector exterior - foto en alarma','available',{pvp:80});
 const fake=p('AJ-MOTIONCAM-W-DUMMY','Carcasa para fotodetector');
 const q=[hub,inHdr,inPhod,outHdr,fake];
 const r=parse('quiero un hub2 con 5 foto sensores',q);
 assert.equal(r.length,2);assert.equal(r[0].kind,'central');assert.equal(r[1].qty,5);
 assert.equal(r[1].kind,'foto');assert.equal(r[1].choices[0].ref,inHdr.ref);
 assert.deepEqual(new Set(r[1].choices.map(p=>p.ref)),new Set([inHdr.ref,inPhod.ref,outHdr.ref]));
 assert.deepEqual(parse('hub2 con 5 fotosensores de exterior',q)[1].choices.map(p=>p.ref),[outHdr.ref]);
 assert.equal(parse('foto sensores para luz ambiente',q)[0].kind,'general');
});
test('Pasted Ajax alarm requests separate the main hub from accessories and explicit kits',()=>{
 const old=p('AJ-HUB-B','Central de alarma profesional - GPRS','available',{family:'Ajax Inalámbrico · Centrales',pvp:65});
 const hub=p('AJ-HUB2-4G-W','Central receptora de alarma de Ajax - Inalámbrico 868 MHz - 4G','available',{family:'Ajax Inalámbrico · Centrales'});
 const kit=p('AJ-HUB2KIT4G-PHOD-W','Kit de alarma profesional - 4G - Fotodetector PhOD y teclado');
 const keypad=p('AJ-KEYPAD-W','Teclado independiente de alarma - Inalámbrico 868 MHz Jeweller');
 const motion=p('AJ-MOTIONCAM-HDR-W','Fotodetector interior - HDR');
 const leak=p('AJ-LEAKSPROTECT-W','Detector de inundación - Inalámbrico');
 const cat=[old,hub,kit,keypad,motion,leak];
 const exact=parse('quiero una alarma de ajax',cat);
 assert.equal(exact.length,1);assert.equal(exact[0].choices[0].ref,hub.ref);
 assert.equal(parse('quiero un teclado para alarma Ajax',cat)[0].choices[0].ref,keypad.ref);
 assert.equal(parse('kit de alarma Ajax con foto',cat)[0].choices[0].ref,kit.ref);
 const pasted='[08:30, 17/12/2026] Cliente: Hola, necesito presupuesto para una alarma de Ajax con una central Hub 2 y 5 foto sensores, gracias\n• detector de inundación x2\nUn saludo';
 const result=parse(pasted,cat);
 assert.deepEqual(result.map(x=>[x.kind,x.qty,x.choices[0]?.ref]),[['central',1,hub.ref],['foto',5,motion.ref],['inundacion',2,leak.ref]]);
 assert.deepEqual(parse('central hub2',cat)[0].choices.map(x=>x.ref),[hub.ref]);
});
test('The iPhone example retains the context of a misspelled generic central and only offers on-demand photos',()=>{
 const hub=p('AJ-HUB2-4G-W','Central receptora de alarma de Ajax - Inalámbrico 868 MHz - 4G','available',{family:'Ajax Inalámbrico · Centrales'});
 const inHdr=p('AJ-MOTIONCAM-HDR-W','Fotodetector interior - HDR');
 const inPhod=p('AJ-MOTIONCAM-HDR-PHOD-W','Fotodetector interior - HDR - Foto bajo demanda');
 const outside=p('AJ-MOTIONCAMOUTDOOR-PHOD-W','Fotodetector exterior - Foto bajo demanda');
 const q=[hub,inHdr,inPhod,outside];
 const parts=parse('quiero una central de alamarma con 6 foto sensores bajo demanda',q);
 assert.deepEqual(parts.map(p=>[p.qty,p.kind]),[[1,'central'],[6,'foto']]);
 assert.deepEqual(parts[1].choices.map(p=>p.ref),[inPhod.ref,outside.ref]);
 assert.deepEqual(parse('central de alarma y 6 foto sensores de exterior bajo demanda',q)[1].choices.map(p=>p.ref),[outside.ref]);
 assert.equal(parse('fotosensores para luz ambiente',q)[0].kind,'general');
});

test('MountCam compatibility distinguishes the standard BulletCam HLVF from Superior',()=>{
 const mount=p('AJ-MOUNTCAM-B2-W','Soporte para cámaras Ajax');
 const wrong=p('AJ-MOUNTCAM-A1-W','Soporte para cámaras Ajax');
 const standard=p('AJ-BULLETCAM-5-HLVF-W','Cámara IP Bullet 5 MP Ajax','available',{related_products:mount.ref});
 const superior=p('AJ-BULLETCAM-8-HLVF-S-W','Cámara IP Bullet 8 MP Ajax');
 assert.deepEqual(boxes(standard,[mount,wrong],'soporte de pared asociado'),[]);
 assert.deepEqual(boxes(superior,[mount,wrong],'soporte de pared asociado'),[]);
 assert.deepEqual(boxes({...superior,related_products:mount.ref},[mount,wrong],'soporte de pared asociado').map(row=>row.ref),[mount.ref]);
});

test('Only exact forward references and actual camera mount accessories are offered',()=>{
 const mount=p('AJ-MOUNTCAM-A1-W','Soporte para cámaras Ajax');
 const reverse=p('TEST-REVERSE','Soporte para cámaras','available',{related_products:white.ref});
 const guessed=p('SAME-XYZ','Caja de conexiones para cámaras');
 const sw=p('TEST-SWITCH','Switch PoE Gigabit');
 const door=p('AJ-DOORPROTECT-W','Detector de apertura');
 const kit=p('TEST-OTHER','Soporte de red UN');
 const camera={...white,related_products:[mount.ref,sw.ref,door.ref,'SAMEXYZ'].join(',')};
 assert.deepEqual(boxes(camera,[mount,reverse,guessed,sw,door,kit],'soporte asociado').map(x=>x.ref),[mount.ref]);
 assert.deepEqual(boxes({...white,related_products:''},[mount,reverse,guessed],'soporte asociado'),[]);
});

test('Movement plus glass breakage in the same part uses CombiProtect and window shorthand is DoorProtect',()=>{
 const h=p('AJ-HUB2-4G-W','Central receptora de alarma de Ajax - Inalámbrico 868 MHz - 4G','available',{family:'Centrales'});
 const combi=p('AJ-COMBIPROTECT-W','Detector de movimiento PIR y rotura de cristal Ajax interior');
 const blackCombi=p('AJ-COMBIPROTECT-B','Detector de movimiento PIR y rotura de cristal Ajax interior negro','available',{pvp:90});
 const motion=p('AJ-MOTIONPROTECT-W','Detector de movimiento PIR Ajax interior');
 const glass=p('AJ-GLASSPROTECT-W','Detector de rotura de cristal Ajax interior');
 const door=p('AJ-DOORPROTECT-W','Contacto magnético de apertura para puertas y ventanas Ajax');
 const plus=p('AJ-DOORPROTECTPLUS-W','Contacto magnético de apertura para puertas y ventanas Ajax con sensor de vibración e inclinación');
 const rows=[h,combi,blackCombi,motion,glass,door,plus];
 const prefix='quiero una alarma con 4g y ';
 const q=prefix+'5 sensores de movimiento con rotura cristal y 2 de ventana';
 const refs=(text,data=rows)=>parse(text,data).map(x=>[x.choices[0]?.ref,x.qty]);
 assert.deepEqual(refs(q),[[h.ref,1],[combi.ref,5],[door.ref,2]]);
 assert.deepEqual(refs(q.replace('movimiento con rotura cristal','rotura de cristal y movimiento')),[[h.ref,1],[combi.ref,5],[door.ref,2]]);
 assert.deepEqual(refs(q.replace('con rotura','sin rotura')),[[h.ref,1],[motion.ref,5],[door.ref,2]]);
 assert.deepEqual(refs(q.replace('con rotura cristal','y 3 de rotura cristal')),[[h.ref,1],[motion.ref,5],[glass.ref,3],[door.ref,2]]);
 assert.deepEqual(refs(q+' con vibración'),[[h.ref,1],[combi.ref,5],[plus.ref,2]]);
 assert.deepEqual(refs(q.replace('rotura cristal','rotura cristal negros')),[[h.ref,1],[blackCombi.ref,5],[door.ref,2]]);
 assert.equal(parse(q.replace('rotura cristal','rotura cristal de exterior'),rows)[1].choices.length,0);
 assert.equal(parse(q,rows.filter(x=>![combi.ref,blackCombi.ref].includes(x.ref)))[1].choices.length,0);
});
