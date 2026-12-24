const {test}=require('node:test');
const assert=require('node:assert/strict');
global.ajaxCoincidencias=require('../coincidencias');
global.ajaxFacetas=require('../facetas');
const {parse,clarifyDetector}=require('../asistente-presupuesto');
const row=(ref,description,extra={})=>({ref,description,family:'Detectores',brand:'Ajax',pvp:99,stock:'available',...extra});
const rows=()=>[
 row('AJ-HUB2-4G-W','Central receptora de alarma Ajax Hub 2 4G color blanco',{family:'Centrales'}),
 row('AJ-CURTAINOUTDOOR-W','Ajax CurtainOutdoor es un detector de movimiento de cortina para exterior · dos sensores PIR y microondas · Color blanco'),
 row('AJ-CURTAINOUTDOOR-MINI-W','Ajax Curtain Outdoor Mini Jeweller es un detector de movimiento para exterior · microondas y PIR · Color blanco'),
 row('AJ-DUALCURTAINOUTDOOR-W','Ajax DualCurtain Outdoor Jeweller es un detector de movimiento tipo cortina exterior · cuatro PIR en dos lados'),
 row('AJ-CURTAINPROTECT-W','Detector tipo cortina · Doble PIR tipo cortina · Color blanco'),
 row('AJ-CURTAINPROTECT-B','Detector tipo cortina · Doble PIR tipo cortina · Color negro'),
 row('AJ-CURTAINCAMOUTDOOR-HIGHMOUNT-PHOD-W','Ajax CurtainCam Outdoor HighMount es un detector de movimiento tipo cortina exterior con imágenes bajo demanda'),
 row('AJ-DUALCURTAINOUTDOOR-W-DUMMY','Carcasa de repuesto para detector cortina',{family:'Repuestos'}),
 row('AJ-FIREPROTECT2-HS-RB-W','Detector de humo y termovelocimétrico · Bidireccional · Inalámbrico 868 MHz Jeweller · Sirena incorporada · Alimentación 2 pilas CR123A (preinstaladas) · Color blanco'),
 row('AJ-FIREPROTECT2-HS-SB-W','Detector de humo y termovelocimétrico · Bidireccional · Inalámbrico 868 MHz Jeweller · Sirena incorporada · Alimentación 2 baterías de litio no reemplazables · Color blanco'),
 row('AJ-FIREPROTECT2-C-SB-W','Detector de CO · Bidireccional · Alimentación 2 baterías de litio no reemplazables · Color blanco'),
 row('AJ-FIREPROTECT2-HC-AC-W','Ajax FireProtect 2 AC (Heat/CO) Jeweller es un detector diseñado para la detección de calor y monóxido de carbono (CO). · El detector está alimentado por la red eléctrica e incorpora batería de respaldo integrada. · Alimentación 110~240 V AC'),
 row('AJ-FIREPROTECT2-HSC-RB-W','Detector de humo, termovelocimétrico y CO · Alimentación 2 pilas CR123A (preinstaladas) · Color blanco'),
 row('AJ-LEAKSPROTECT-W','Detector de inundación · Alimentación 2 pilas AAA · Color blanco'),
 row('CR123A','Pila para FireProtect 2',{family:'Baterías y Pilas'}),
];
const chosen=p=>[p.qty,p.choices[0]?.ref];
test('pedido coloquial, por función y cantidad, con cortina, incendio y agua',()=>{
 const r=rows();
 const q=parse('quiero 1 hub2 4g blanco, 2 cortinas para fuera, 3 de humo y calor con pilas reemplazables y 1 detector agua',r);
 assert.deepEqual(q.map(chosen),[[1,'AJ-HUB2-4G-W'],[2,'AJ-CURTAINOUTDOOR-W'],[3,'AJ-FIREPROTECT2-HS-RB-W'],[1,'AJ-LEAKSPROTECT-W']]);
 assert.equal(q[1].choices.some(x=>/DUMMY|CURTAINCAM|CURTAINPROTECT/.test(x.ref)),false);
 const next=clarifyDetector(q[2],'mejor selladas',r,3,q[2].choices[0]);
 assert.deepEqual(chosen(next.part),[3,'AJ-FIREPROTECT2-HS-SB-W']);
});
test('Cortinas interior, exterior, doble tecnología, cámaras y colores no se mezclan',()=>{
 const r=rows(),first=q=>parse(q,r)[0];
 assert.equal(first('2 detectores de cortina exterior').choices[0].ref,'AJ-CURTAINOUTDOOR-W');
 assert.deepEqual(first('2 detectores de cortina interior').choices.map(x=>x.ref),['AJ-CURTAINPROTECT-W','AJ-CURTAINPROTECT-B']);
 assert.equal(first('2 detectores de cortina').recommend,false);
 assert.equal(first('2 detectores de cortina interior sin blanco').choices[0].ref,'AJ-CURTAINPROTECT-B');
 const dual=first('2 detectores de cortina exterior doble tecnologia').choices.map(x=>x.ref);
 assert.deepEqual(dual,['AJ-CURTAINOUTDOOR-W','AJ-CURTAINOUTDOOR-MINI-W']);
 assert.equal(first('2 detectores de cortina exterior con foto a demanda').choices[0].ref,'AJ-CURTAINCAMOUTDOOR-HIGHMOUNT-PHOD-W');
});
test('La alimentación se confirma en campos tardíos del CSV y contradicciones se rechazan',()=>{
 const r=rows(),first=q=>parse(q,r)[0];
 assert.equal(first('detector de calor y CO a 230 V').choices[0].ref,'AJ-FIREPROTECT2-HC-AC-W');
 assert.equal(first('2 detectores de humo y calor con pilas reemplazables').choices[0].ref,'AJ-FIREPROTECT2-HS-RB-W');
 assert.equal(first('detector solo de co con bateria sellada').choices[0].ref,'AJ-FIREPROTECT2-C-SB-W');
 const bad=[row('AJ-FIREPROTECT2-HS-RB-W','Detector de humo y termovelocimétrico · Alimentación 2 baterías de litio no reemplazables')];
 assert.equal(parse('detector de humo y calor con pilas reemplazables',bad)[0].choices.length,0);
 const missing=[row('AJ-FIREPROTECT2-HS-RB-W','Detector de humo y termovelocimétrico')];
 assert.equal(parse('detector de humo y calor con pilas reemplazables',missing)[0].choices.length,0);
 assert.equal(parse('detector de cortina exterior',[row('AJ-CURTAINOUTDOOR-W','Batería para detector de cortina exterior',{family:'Baterías y Pilas'})])[0].choices.length,0);
});
test('CO₂ never substitutes carbon monoxide or splits the sealed battery qualifier',()=>{
 const r=rows().concat([
  row('AJ-DOORPROTECT-W','Detector magnético de apertura de puerta y ventana · Color blanco'),
  row('AJ-LIFEQUALITY-W','Ajax LifeQuality Jeweller es un monitor de temperatura, humedad y dióxido de carbono (CO2) · Alimentación 2 pilas CR123A · Uso interior · Color blanco'),
  row('AJ-LIFEQUALITY-LITE-W','Ajax LifeQuality Lite Jeweller es un monitor de temperatura y humedad · Alimentación 2 pilas CR123A · Color blanco')
 ]);
 for(const spelling of ['CO₂','CO2','dióxido de carbono']){
  for(const correct of [true,false]){
   const q=parse('un hub 4g y dos sensores de '+spelling+' con batería sellada y 2 de ventana',r,correct);
   assert.equal(q.length,3,spelling);
   assert.equal(q[0].choices[0].ref,'AJ-HUB2-4G-W');
   assert.equal(q[1].qty,2);
   assert.equal(q[1].choices.length,0);
   assert.match(q[1].pending,/CO₂.*no CO/);
   assert.equal(q[2].choices[0].ref,'AJ-DOORPROTECT-W');
   const plain=parse('2 sensores de '+spelling,r,correct);
   assert.deepEqual(plain.map(chosen),[[2,'AJ-LIFEQUALITY-W']]);
  }
 }
 assert.deepEqual(parse('2 sensores solo de CO con batería sellada',r).map(chosen),[[2,'AJ-FIREPROTECT2-C-SB-W']]);
 assert.equal(parse('2 sensores de CO₂',rows())[0].choices.length,0);
});
test('CO₂ combined with unrelated fire or motion functions stays unresolved',()=>{
 for(const term of ['2 sensores de movimiento con CO₂','2 sensores de humo y CO2','2 sensores de CO₂ exterior']){
  const q=parse(term,rows());
  assert.equal(q.length,1,term);
  assert.equal(q[0].choices.length,0,term);
 }
});
