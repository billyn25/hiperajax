import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import {fileURLToPath} from 'node:url';
import {configFrom,makeCookie} from '../lib/ajax-session.mjs';
const filename=fileURLToPath(new URL('../functions/guardar-presupuesto.js',import.meta.url));
const source=fs.readFileSync(filename,'utf8');
const raw=JSON.stringify({password:'fixture-only-123',signingKey:'7f'.repeat(32)});
const origin='https://ajaxcalc.example';
const id='a'.repeat(24), missing='b'.repeat(24);
const quote={_id:id,numero:'FICTICIO-001',identificador:'Antes',validez:'15',observaciones:'Nota de prueba',lineas:[{qty:2,pvp:100,dto:25}],dtoGeneral:0,iva:21,cliente:'Ficticio',untouched:true};
test('renombrar is authenticated, atomic field-only and never overwrites newer quote data',async()=>{
 const prev={access:process.env.AJAXCALC_ACCESS,uri:process.env.MONGODB_URI};
 let data=structuredClone(quote),calls=[];
 const fakeCollection={updateOne:async(f,u)=>{calls.push({f,u});if(f._id.toString()!==id)return {matchedCount:0};Object.assign(data,u.$set);return {matchedCount:1}}};
 class MongoClient{constructor(uri){assert.equal(uri,'mongodb://fixture.invalid');}async connect(){return this;}db(name){assert.equal(name,'hiperajax');return {collection(n){assert.equal(n,'presupuestos');return fakeCollection}}}}
 class ObjectId{constructor(v){this.v=v}toString(){return this.v}}
 const mod=new Module(filename);mod.filename=filename;const originalRequire=mod.require.bind(mod);mod.require=name=>name==='mongodb'?{MongoClient,ObjectId}:originalRequire(name);mod._compile(source,filename);
 try{
  process.env.AJAXCALC_ACCESS=raw;process.env.MONGODB_URI='mongodb://fixture.invalid';
  const cookie=(await makeCookie(configFrom(raw),origin)).split(';')[0];
  const request=(body,access=true)=>mod.exports.handler({httpMethod:'POST',rawUrl:origin+'/.netlify/functions/guardar-presupuesto',headers:access?{origin,cookie}:{origin},body:JSON.stringify(body)});
  const payload={accion:'renombrar',mongoId:id,identificador:' Después ',presupuesto:{validez:'60',observaciones:'Estale',numero:'Incorrecto',lineas:[]}};
  assert.equal((await request(payload,false)).statusCode,401);assert.equal(calls.length,0);
  for(const p of [{...payload,mongoId:'x'}, {...payload,identificador:' '},{...payload,identificador: 'a'.repeat(251)},{...payload,identificador:{}}]) assert.equal((await request(p)).statusCode,400);
  assert.equal(calls.length,0);
  data.observaciones='Cambio posterior desde otro equipo'; data.validez='25'; const before=structuredClone(data);
  const result=await request(payload);assert.equal(result.statusCode,200);const out=JSON.parse(result.body);assert.equal(out.operacion,'renombrado');assert.equal(out.identificador,'Después');assert.equal(out.mongoId,id);
  assert.deepEqual(Object.keys(calls[0].u.$set).sort(),['identificador','updatedAt']);assert.deepEqual({...data,identificador:before.identificador,updatedAt:undefined},{...before,updatedAt:undefined});
  assert.equal((await request({...payload,mongoId:missing})).statusCode,404); assert.equal(data.observaciones,'Cambio posterior desde otro equipo');
 }finally{for(const [k,v] of [['AJAXCALC_ACCESS',prev.access],['MONGODB_URI',prev.uri]]) if(v===undefined)delete process.env[k]; else process.env[k]=v;}
});
test('list projection and mapper return document terms with explicit legacy defaults',()=>{
 const s=fs.readFileSync(new URL('../functions/listar-presupuestos.mjs',import.meta.url),'utf8');
 assert.match(s,/validez: 1, observaciones: 1/);
 const a=s.indexOf('const presupuestos = docs.map'),b=s.indexOf('\n\n    return json',a);
 const mapper=new Function('docs',s.slice(a,b)+'\nreturn presupuestos;');
 const [full,legacy,blank]=mapper([quote,{_id:missing,lineas:[]},{_id:'c'.repeat(24),validez:'',observaciones:''}]);
 assert.equal(full.validez,'15');assert.equal(full.observaciones,'Nota de prueba');assert.equal(legacy.validez,'30');assert.equal(legacy.observaciones,'');assert.equal(blank.validez,'');
});
