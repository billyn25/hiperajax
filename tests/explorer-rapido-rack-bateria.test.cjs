'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const mk=(name,short_description,category,family,subcategory,more={})=>({name,short_description,description:short_description,pvp:100,stock:'high',category,family,subcategory,...more});
const racks=['RACK-WALL-LOCK-KEY','RACK-WALL-15','RACK-WALL-B','RACK-WALL','UV-RACK-WALL','LOCKBOX-6U-SL','RACK-WALL-PRO'].map((ref,i)=>mk(ref,i===0?'Cerradura para rack de pared':'Armario rack mural para switch y grabador','Accesorios IT y Seguridad','Racks de pared','Racks'));
const switches=['POEXT-4GE-DIN','GAG1105PD','VDMS105GP','VDMS108GP','SW1008POE-100-E','SW0604POE-65-E','SF-SW0604HIPOE-60','SW8FE2FE-100W'].map(ref=>mk(ref,'Switch PoE de 8 puertos','Networking','Switches no gestionables','PoE'));
const stray1=mk('SW-RACK-WALL','Switch PoE de 8 puertos no gestionable para montaje en rack','Accesorios IT y Seguridad','Racks de pared','Racks');
const stray2=mk('RACK-WALL-SWITCH','Rack-mount switch gestionable','Accesorios IT y Seguridad','Racks de pared','Racks');
const unknown=mk('SIN-IDENTIDAD-RACK','Elemento de red sin tipo confirmado','Accesorios IT y Seguridad','Racks de pared','Racks');
const battery=mk('SF-BATT-75V-3200WH','Batería portátil 75 V 3200 Wh para alimentación','Accesorios IT y Seguridad','Alimentación','Baterías y pilas');
const battery2=mk('BATT-12V7AH','Batería de plomo 12 V 7 Ah','Accesorios IT y Seguridad','Alimentación','Baterías y pilas');
const cell=mk('BATT-CR123','Pila CR123A','Accesorios IT y Seguridad','Alimentación','Baterías y pilas');
const altCell=mk('PILATEST','Batería de litio CR123A 4 Wh','Accesorios IT y Seguridad','Alimentación','Baterías y pilas');
const power=mk('DC12V2A','Fuente de alimentación de 12 V','Accesorios IT y Seguridad','Alimentación','Fuentes y alimentadores');
const injector=mk('INJ-POE-30W-V2','Inyector PoE 30 W','Accesorios IT y Seguridad','Alimentación','Fuentes y alimentadores / PoE');
const nvr=mk('AJ-NVR8-W','Grabador NVR 8 canales para montaje en rack','Ajax CCTV','NVRs Profesionales','Rack');
function load(products){
 const scope={productos:products,document:{readyState:'loading',addEventListener(){},getElementById(){return null}},MutationObserver:class{observe(){}},addEventListener(){},requestAnimationFrame(){}};
 scope.window=scope;vm.createContext(scope);vm.runInContext(fs.readFileSync(path.join(root,'explorer.js'),'utf8'),scope);
 return scope.HX_EXPLORER_PRO;
}
const group=(api,family,label)=>Array.from(api.quickAddData([family]).flatMap(f=>f.groups).filter(g=>g.name===label).flatMap(g=>g.products),p=>p.reference);
test('The physical racks and lock accessory remain but switches and unverified racks are excluded',()=>{
 const api=load([...racks,...switches,stray1,stray2,unknown,nvr]);
 assert.deepEqual(group(api,'Racks de pared','Racks'),racks.map(p=>p.name));
 assert.equal(api.audit(stray1.name).family,'Switches no gestionables');
 assert.equal(api.audit(stray2.name).family,'Switches gestionables');
 assert.equal(api.audit(nvr.name).family,'NVR profesionales');
 assert(switches.every(p=>group(api,'Switches no gestionables','PoE').includes(p.name)));
 assert(!group(api,'Switches no gestionables','PoE').includes(stray2.name));
});
test('Separate selected portable battery and genuine rechargeable batteries from cells, sources and injectors',()=>{
 const api=load([battery,battery2,cell,altCell,power,injector]);
 assert.deepEqual(group(api,'Alimentación','Baterías'),[battery.name,battery2.name]);
 assert.deepEqual(group(api,'Alimentación','Pilas'),[cell.name,altCell.name]);
 assert.deepEqual(group(api,'Alimentación','Fuentes y Alimentadores'),[power.name]);
 assert.deepEqual(group(api,'Alimentación','Inyectores PoE'),[injector.name]);
 assert.deepEqual(Array.from(api.audit(battery.name).quickFilters),['Baterías']);
});
