import { authFailure } from '../lib/ajax-session.mjs';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { parse as csvRows } from 'csv-parse';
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
  const signal=AbortSignal.timeout(49000);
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
export function clasificarDisponibilidad(value){
  const text=String(value??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(/^(?:0+(?:[.,]0+)?|agotado|sin stock|out of stock|unavailable|no disponible|none|zero|no stock)$/.test(text)) return 'unavailable';
  if(/^(?:low|limited|bajo|poco|poco stock|stock bajo|limited stock)$/.test(text)) return 'low';
  if(/^(?:available|in stock|stock|en stock|disponible|high|medium|alto|medio|mucho|yes|si)$/.test(text)) return 'available';
  if(/^[+>]?[\s]*[1-9]\d*(?:[.,]0+)?(?:\s*(?:uds?\.?|unidades|units))?$/.test(text)) return 'available';
  return 'unknown';
}
export async function leerIndice(response, {includeNetCost=false}={}) {
  if(!response.ok||Number(response.headers.get('content-length'))>MAX_BYTES||!response.body){
    throw new Error('cabeceras');
  }
  async function* bounded(){
    let bytes=0;
    for await(const chunk of response.body){
      bytes+=chunk.byteLength;
      if(bytes>MAX_BYTES) throw new Error('tamaño');
      yield chunk;
    }
  }
  const input=Readable.from(bounded());
  const parser=csvRows({delimiter:';',bom:true,skip_empty_lines:true,relax_quotes:true,max_record_size:2*1024*1024});
  input.on('error',error=>parser.destroy(error));
  input.pipe(parser);
  let index;
  try{
    for await(const row of parser){
      if(!index) index=catalog.indexCsv(row);
      else index.add(row);
    }
    const rows=index?.finish()??[];
    if(!rows.length) throw new Error('sin filas');
    return rows.map(({needle,name,alias,brand,pvp,description,short_description,category,family,subcategory,conflict,stock,precio_neto_compra})=>({
      needle,name,alias,brand,pvp,...(includeNetCost&&!conflict&&Number.isFinite(precio_neto_compra)&&precio_neto_compra>0?{precio_neto_compra}:{}),description:description.slice(0,800),short_description:short_description.slice(0,320),category,family,subcategory,conflict,availability:clasificarDisponibilidad(stock)
    }));
  }finally{input.destroy();parser.destroy();}
}
export function createHandler({env=process.env,fetchCsv=fetch,now=Date.now,originalCsvUrl='',includeNetCost=false}={}) {
  let snapshot=null,pending=null;
  async function load(url){
    const id=digest(url.href).toString('hex');
    if(snapshot?.id===id && now()-snapshot.checkedAt<TTL) return snapshot;
    if(pending?.id===id) return pending.promise;
    const promise=(async()=>{
      const response=await fetchFeed(url,fetchCsv);
      // Procesar el CSV completo en flujo, sin acumular todas sus celdas.
      const indexedRows=await leerIndice(response,{includeNetCost});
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
    if(!url) return reply(503,{error:'El conector de Visiotech no está disponible.'});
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
  const denied = await authFailure(event);
  if(denied) return denied;
  if(!productionHandler){
    const {obtenerUrlCsvOriginal}=await import('./catalogo-remoto.mjs');
    productionHandler=createHandler({originalCsvUrl:obtenerUrlCsvOriginal(),includeNetCost:true});
  }
  return productionHandler(event);
}
