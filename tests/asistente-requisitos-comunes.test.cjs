const {test}=require('node:test');const assert=require('node:assert/strict');
const root='../';
global.ajaxCoincidencias=require(root+'coincidencias.js');global.ajaxFacetas=require(root+'facetas.js');
const {parse,checkBundle,clarifyDetector,boxes}=require(root+'asistente-presupuesto.js');
const r=(ref,description,family='Detectores',extra={})=>({ref,description,family,brand:'Ajax',pvp:99,stock:'available',...extra});
const rows=[
r('AJ-HUB-W','Central de alarma Ajax Hub 2G GPRS color blanco','Centrales'),
r('AJ-HUB-B','Central de alarma Ajax Hub 2G GPRS color negro','Centrales'),
r('AJ-HUB2-W','Central de alarma Ajax Hub 2 2G GPRS color blanco','Centrales'),
r('AJ-HUB2-4G-W','Central de alarma Ajax Hub 2 4G color blanco','Centrales'),
r('AJ-HUB2-4G-B','Central de alarma Ajax Hub 2 4G color negro','Centrales'),
r('AJ-MOTIONPROTECT-W','Detector de movimiento PIR interior color blanco'),
r('AJ-MOTIONPROTECT-B','Detector de movimiento PIR interior color negro'),
r('AJ-MOTIONPROTECTPLUS-W','Detector de movimiento PIR interior doble tecnología color blanco'),
r('AJ-MOTIONPROTECTPLUS-B','Detector de movimiento PIR interior doble tecnología color negro'),
r('AJ-OUTDOORPROTECT-W','Detector de movimiento exterior color blanco'),
r('AJ-MOTIONCAM-HDR-W','Fotodetector interior HDR color blanco'),
r('AJ-MOTIONCAM-HDR-PHOD-W','Fotodetector interior HDR foto bajo demanda color blanco'),
r('AJ-MOTIONCAMOUTDOOR-PHOD-W','Fotodetector exterior foto bajo demanda color blanco'),
r('AJ-DOORPROTECT-W','Contacto magnético puerta/ventana color blanco'),
r('AJ-DOORPROTECTPLUS-W','Contacto magnético puerta/ventana sensor de vibración color blanco'),
r('AJ-COMBIPROTECT-W','Detector de movimiento y rotura de cristal color blanco'),
r('AJ-GLASSPROTECT-W','Detector de rotura de cristal color blanco'),
r('AJ-LEAKSPROTECT-W','Detector de inundación color blanco'),
r('AJ-HOMESIREN-W','Sirena interior inalámbrica color blanco','Accesorios'),
r('AJ-STREETSIREN-W','Sirena exterior inalámbrica color blanco','Accesorios'),
r('AJ-KEYPADPLUS-W','Teclado interior con lector RFID y llaveros color blanco','Accesorios'),
r('AJ-CURTAINPROTECT-W','Detector de movimiento tipo cortina interior color blanco'),
r('AJ-BULLETCAM-5-W','Cámara IP Bullet 5 MP lente 2.8 mm ranura microSD color blanco','CCTV',{related_products:'AJ-JUNCTIONBOX-W'}),
r('AJ-BULLETCAM-8-W','Cámara IP Bullet 8 MP lente 2.8 mm ranura microSD color blanco','CCTV'),
r('AJ-TURRETCAM-5-W','Cámara IP Turret 5 MP lente 2.8 mm ranura microSD color blanco','CCTV'),
r('AJ-JUNCTIONBOX-W','Caja de conexiones cámara blanca','Accesorios'),
r('AJ-NVR104','Grabador NVR de 4 canales','Grabadores'),
r('AJ-NVR108','Grabador NVR de 8 canales','Grabadores'),
r('FIBRA-DOORPROTECT-W','Detector de apertura cableado Fibra color blanco'),
r('BATT-CR2','Pila para detectores movimiento','Repuestos',{brand:'Otra'}),
r('TEST-SWITCH','Switch 4 puertos PoE Gigabit','CCTV',{brand:'Safire'}),
];
const ref=p=>p?.choices?.[0]?.ref; const summary=p=>p.map(x=>({kind:x.kind,qty:x.qty,first:ref(x),options:x.choices.map(r=>r.ref),recommend:x.recommend,pending:x.pending,context:x.recorderContext?.question}));
const only=(p,qty,refs)=>p.length===1&&p[0].qty===qty&&p[0].choices.length>0&&p[0].choices.every(x=>refs.includes(x.ref));
const safe=(p)=>p.some(x=>x.choices.length===0||x.recorderContext);
const motion=['AJ-MOTIONPROTECT-W','AJ-MOTIONPROTECT-B'], allMotion=[...motion,'AJ-MOTIONPROTECTPLUS-W','AJ-MOTIONPROTECTPLUS-B','AJ-OUTDOORPROTECT-W'];
const cases=[
 ['2 volumétricos interiores sin doble tecnología',p=>only(p,2,motion)||safe(p)],
 ['2 detectores de movimiento sin doble tecnología',p=>only(p,2,[...motion,'AJ-OUTDOORPROTECT-W'])||safe(p)],
 ['2 sensores de movimiento de doble tecnología negros',p=>only(p,2,['AJ-MOTIONPROTECTPLUS-B'])],
 ['3 contactos de ventana sin vibración',p=>only(p,3,['AJ-DOORPROTECT-W'])||safe(p)],
 ['3 detectores de apertura sin golpes',p=>only(p,3,['AJ-DOORPROTECT-W'])||safe(p)],
 ['2 volumétricos que hagan fotos cuando yo quiera',p=>only(p,2,['AJ-MOTIONCAM-HDR-PHOD-W','AJ-MOTIONCAMOUTDOOR-PHOD-W'])],
 ['2 sensores de movimiento con foto solo cuando se dispara la alarma',p=>only(p,2,['AJ-MOTIONCAM-HDR-W'])],
 ['2 detectores con foto al desarmar',p=>safe(p)],
 ['2 sensores interiores que fotografíen si hay alarma y no a petición',p=>only(p,2,['AJ-MOTIONCAM-HDR-W'])],
 ['2 detectores movimiento y rotura de vidrio',p=>only(p,2,['AJ-COMBIPROTECT-W'])||safe(p)],
 ['un detector para los cristales, no quiero volumétrico',p=>only(p,1,['AJ-GLASSPROTECT-W'])],
 ['un hub 4g negro y 2 detectores de ventana',p=>p.length===2&&ref(p[0])==='AJ-HUB2-4G-B'&&p[1].qty===2&&ref(p[1])==='AJ-DOORPROTECT-W'],
 ['2 de apertura y 3 volumétricos interiores y una alarma 4g blanca',p=>p.length===3&&p[0].qty===2&&ref(p[0])==='AJ-DOORPROTECT-W'&&p[1].qty===3&&allMotion.includes(ref(p[1]))&&ref(p[2])==='AJ-HUB2-4G-W'],
 ['2 sensores de agua, uno de rotura de cristal y 3 de puerta',p=>p.length===3&&ref(p[0])==='AJ-LEAKSPROTECT-W'&&ref(p[1])==='AJ-GLASSPROTECT-W'&&ref(p[2])==='AJ-DOORPROTECT-W'],
 ['2 baterías para detectores de movimiento',p=>safe(p)||only(p,2,['BATT-CR2'])],
 ['2 cámaras de 5 megapíxeles excepto bullet',p=>only(p,2,['AJ-TURRETCAM-5-W'])],
 ['2 cámaras turret de 5 MP y sus cajas',p=>p.length===2&&p[0].qty===2&&ref(p[0])==='AJ-TURRETCAM-5-W'&&p[1].kind==='caja-asociada'],
 ['quiero 3 cámaras para el NVR de 4 canales',p=>p.length===1&&p[0].qty===3&&!!p[0].recorderContext],
 ['grabador de 4 canales y cinco cámaras',p=>p.length===2&&p[0].choices.length===0],
 ['2 detectores de movimiento sin cámara y una sirena interior',p=>p.length===2&&p[0].choices.length>0&&p[0].choices.every(x=>allMotion.includes(x.ref))&&ref(p[1])==='AJ-HOMESIREN-W'],
 ['2 AJ-MOTIONPROTECT-W',p=>only(p,2,['AJ-MOTIONPROTECT-W'])],
 ['2 AJ-MOTIONPROTECT-W',p=>p[0].choices.length===0,[...rows,r('AJ-MOTIONPROTECT-W','Detector de movimiento PIR interior color blanco','Detectores',{pvp:123})]],
 ['2 central 4g',p=>p[0].qty===2],
 ['2 detectores de movimiento exterior e interior',p=>safe(p)],
 ['2 sensores de movimiento con foto y sin foto',p=>safe(p)],
 ['2 cámaras ip con zoom óptico',p=>safe(p)],
 ['1 switch poe gigabit de 4 puertos',p=>only(p,1,['TEST-SWITCH'])||safe(p)],
 ['2 cámaras 5 mp sin tarjeta',p=>p.length===1&&p[0].qty===2&&p[0].choices.every(x=>/CAM-5-/.test(x.ref))||safe(p)],
 ['2 detectores de puerta sin vibración y 3 sensores de movimiento negros',p=>p.length===2&&(p[0].choices.every(x=>x.ref==='AJ-DOORPROTECT-W')||safe([p[0]]))&&p[1].choices.every(x=>/-B$/.test(x.ref))],
 ['2 cámaras 5mp 4mm',p=>p.length===1&&p[0].choices.length===0],
];
for(const [q,ok,fixture] of cases){
 test('Requisito general: '+q,()=>{const p=parse(q,fixture||rows);assert.ok(ok(p),JSON.stringify(summary(p)));});
}
for(const [q,ref1,ref2] of [
 ['Hub original negro con MotionCam HDR PhOD','AJ-HUB-B','AJ-MOTIONCAM-HDR-PHOD-W'],
 ['Hub original blanco con MotionCam HDR PhOD','AJ-HUB-W','AJ-MOTIONCAM-HDR-PHOD-W'],
 ['Hub 2 4G negro con DoorProtect Fibra','AJ-HUB2-4G-B','FIBRA-DOORPROTECT-W'],
 ['Hub 2 4G blanco con DoorProtect Fibra','AJ-HUB2-4G-W','FIBRA-DOORPROTECT-W'],
 ['Hub original negro con KeyPad Plus','AJ-HUB-B','AJ-KEYPADPLUS-W']
]){
 test('Compatibilidad independiente del color: '+q,()=>assert.ok(checkBundle([{ref:ref1,qty:1},{ref:ref2,qty:2}]).error));
}
for(const [q,qty,expected] of [
 ['tres contactos magnéticos sin sensor de impacto',3,['AJ-DOORPROTECT-W']],
 ['4 detectores de movimiento que no tengan doble tecnología',4,motion],
 ['3 cámaras IP 5 mp menos turret',3,['AJ-BULLETCAM-5-W']],
 ['2 detectores de ventana sin vibración ni inclinación',2,['AJ-DOORPROTECT-W']],
 ['5 sensores que tomen fotos cuando se lo pida',5,['AJ-MOTIONCAM-HDR-PHOD-W','AJ-MOTIONCAMOUTDOOR-PHOD-W']],
 ['2 detectores de movimiento con doble tecnología y sin doble tecnología',2,[]],
 ['detector de ventana con vibración sin golpes',1,[]],
 ['2 cámaras bullet sin bullet',2,[]],
 ['2 sensores de movimiento que no tengan cámara',2,allMotion],
 ['2 detectores con foto cuando se desarme la alarma',2,[]],
]){
 test('Variante reservada: '+q,()=>{const p=parse(q,rows);assert.equal(p.length,1);assert.equal(p[0].qty,qty);assert.ok(expected.length?only(p,qty,expected):!p[0].choices.length,JSON.stringify(summary(p)));});
}
for(const [q,a,expected] of [
 ['2 detectores de ventana con vibración','sin vibración',['AJ-DOORPROTECT-W']],
 ['2 sensores de movimiento con doble tecnología','sin doble tecnología',['AJ-MOTIONPROTECT-W']],
 ['2 sensores de movimiento sin doble tecnología','negro',['AJ-MOTIONPROTECT-B']],
 ['2 detectores con foto bajo demanda','solo fotos cuando salte la alarma',['AJ-MOTIONCAM-HDR-W']],
]){
 test('Corrección conversacional: '+q+' → '+a,()=>{const p=parse(q,rows)[0],next=clarifyDetector(p,a,rows,2,p.choices[0]);assert.ok(!next.error,next.error);assert.ok(only([next.part],2,expected),JSON.stringify(summary([next.part])));});
}
test('Datos contradictorios no son evidencia positiva ni negativa',()=>{
 const bad=rows.map(r=>r.ref==='AJ-DOORPROTECTPLUS-W'?{...r,description:'Contacto magnético puerta/ventana sin vibración color blanco'}:r);
 assert.ok(!parse('2 detectores de puerta con vibración',bad)[0].choices.length);
 assert.deepEqual(parse('2 detectores de puerta sin vibración',bad)[0].choices.map(x=>x.ref),['AJ-DOORPROTECT-W']);
});
