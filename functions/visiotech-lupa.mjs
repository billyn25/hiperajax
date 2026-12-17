import { createHash, timingSafeEqual } from 'node:crypto';
import catalog from '../visiotech_lupa.js';

const MAX_BYTES = 72 * 1024 * 1024;
const TTL = 48 * 60 * 60 * 1000;
const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff'
};
const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });
const digest = value => createHash('sha256').update(value).digest();
function allowedUrl(value) {
  try {
    const url=new URL(value);
    return url.protocol==='https:' && !url.username && !url.password && !url.port &&
      (url.hostname==='visiotechsecurity.com' || url.hostname.endsWith('.visiotechsecurity.com')) ? url : null;
  } catch { return null; }
}
async function fetchFeed(url,fetchCsv){
  const origin=url.origin;
  const signal=AbortSignal.timeout(21000);
  for(let hop=0;hop<=3;hop++){
    const response=await fetchCsv(url,{headers:{
      'User-Agent':'HiperAjax-CatalogUpdater/2.0',
      Accept:'text/csv,text/plain,*/*'
    },redirect:'manual',cache:'no-store',signal});
    if(![301,302,303,307,308].includes(response.status)) return response;
    const location=response.headers.get('location');
    if(response.body) await response.body.cancel();
    if(!location) throw new Error();
    const next=allowedUrl(new URL(location,url).href);
    if(!next || next.origin!==origin) throw new Error();
    url=next;
  }
  throw new Error();
}
async function boundedAnswer(response) {
  if (!response.ok || Number(response.headers.get('content-length'))>MAX_BYTES || !response.body) throw new Error();
  const reader=response.body.getReader(), chunks=[];
  let size=0;
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>MAX_BYTES){await reader.cancel();throw new Error();}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const buffer=Buffer.concat(chunks,size);
  try{return new TextDecoder('utf-8',{fatal:true}).decode(buffer);}
  catch{return new TextDecoder('windows-1252').decode(buffer);}
}
export function createHandler({env=process.env,fetchCsv=fetch,now=Date.now,originalCsvUrl=''}={}) {
  let snapshot=null,pending=null;
  async function load(url){
    const id=digest(url.href).toString('hex');
    if(snapshot?.id===id && now()-snapshot.checkedAt<TTL) return snapshot;
    if(pending?.id===id) return pending.promise;
    const promise=(async()=>{
      const response=await fetchFeed(url,fetchCsv);
      // Same strict field handling as the local Lupa; never use the filtered Ajax feed.
      const rows=catalog.parse(await boundedAnswer(response));
      if(!rows.length) throw new Error();
      const indexedRows=rows.map(({precio_neto_compra,related_products,...p})=>p);
      snapshot={id,checkedAt:now(),rows:indexedRows};
      return snapshot;
    })();
    pending={id,promise};
    try{return await promise;}
    finally{if(pending?.promise===promise)pending=null;}
  }
  return async function handler(event) {
    if(event.httpMethod!=='POST') return {...reply(405,{error:'Método no permitido.'}),headers:{...headers,Allow:'POST'}};
    const url=allowedUrl(env.VISIOTECH_CSV_URL || originalCsvUrl);
    const secret=String(env.VISIOTECH_LUPA_ACCESS_KEY||'');
    if(!url || secret.length<32) return reply(503,{error:'El acceso privado al conector todavía no está activado.'});
    const auth=String(event.headers?.authorization||event.headers?.Authorization||'');
    const token=auth.startsWith('Bearer ')?auth.slice(7):'';
    if(token.length<32 || token.length>256 || !timingSafeEqual(digest(token),digest(secret))) return reply(401,{error:'Introduce la clave de acceso de la lupa.'});
    if(event.isBase64Encoded || typeof event.body!=='string' || event.body.length>1024) return reply(400,{error:'Búsqueda no válida.'});
    let q;
    try{q=JSON.parse(event.body)?.q;}catch{return reply(400,{error:'Búsqueda no válida.'});}
    if(typeof q!=='string' || q.length>100 || !/[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(q)) return reply(400,{error:'Escribe al menos dos caracteres de búsqueda.'});
    try{
      const data=await load(url);
      const products=catalog.find(data.rows,q).map(({needle,...product})=>product);
      return reply(200,{products,consultedAt:new Date(data.checkedAt).toISOString()});
    }catch{
      return reply(502,{error:'No se pudo leer el CSV del conector. Prueba más tarde.'});
    }
  };
}
// Reutiliza el origen del conector anterior, no su respuesta filtrada.
let productionHandler;
export async function handler(event) {
  if(!productionHandler){
    const {obtenerUrlCsvOriginal}=await import('./catalogo-remoto.mjs');
    productionHandler=createHandler({originalCsvUrl:obtenerUrlCsvOriginal()});
  }
  return productionHandler(event);
}
