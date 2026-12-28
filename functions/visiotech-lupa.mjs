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
import { allowedFeedUrl, fetchFeed } from '../lib/visiotech-feed.mjs';
import { loadVisiotechSnapshot } from '../lib/visiotech-snapshot.mjs';
import { crearCatalogoAjax } from './catalogo-remoto.mjs';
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
export function createHandler({env=process.env,fetchCsv=fetch,now=Date.now,originalCsvUrl='',includeNetCost=false,loadBackup=null}={}) {
  let snapshot=null,pending=null;
  async function load(url){
    const id=digest(url.href).toString('hex');
    if(snapshot?.id===id && (snapshot.source==='fallback'?now()-snapshot.loadedAt<5*60*1000:now()-snapshot.checkedAt<(loadBackup?6*60*60*1000:TTL))) return snapshot;
    if(pending?.id===id) return pending.promise;
    const promise=(async()=>{
      const backup=loadBackup?await loadBackup(url):null;
      const response=backup?new Response(backup.raw,{headers:{'Content-Type':'text/csv'}}):await fetchFeed(url,fetchCsv);
      const indexedRows=await leerIndice(response,{includeNetCost});
      snapshot={id,checkedAt:backup?Date.parse(backup.downloadedAt):now(),loadedAt:now(),source:backup?.source||'remote',backupSaved:backup?.backupSaved??false,rows:indexedRows};
      return snapshot;
    })();
    pending={id,promise};
    try{return await promise;}
    finally{if(pending?.promise===promise)pending=null;}
  }
  return async function handler(event) {
    if(event.httpMethod!=='POST') return {...reply(405,{error:'Método no permitido.'}),headers:{...headers,Allow:'POST'}};
    const url=allowedFeedUrl(env.VISIOTECH_CSV_URL || originalCsvUrl);
    if(!url) return reply(503,{error:'El conector de Visiotech no está disponible.'});
    if(event.isBase64Encoded || typeof event.body!=='string' || event.body.length>1024) return reply(400,{error:'Búsqueda no válida.'});
    let q;
    try{q=JSON.parse(event.body)?.q;}catch{return reply(400,{error:'Búsqueda no válida.'});}
    if(typeof q!=='string' || q.length>100 || !/[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(q)) return reply(400,{error:'Escribe al menos dos caracteres de búsqueda.'});
    try{
      const data=await load(url);
      const products=catalog.find(data.rows,q).map(({needle,...product})=>product);
      return reply(200,{products,consultedAt:new Date(data.checkedAt).toISOString(),source:data.source,backupSaved:data.backupSaved});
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
    productionHandler=createHandler({includeNetCost:true,loadBackup:process.env.MONGODB_URI?(url=>loadVisiotechSnapshot({url,needRaw:true,parseCatalog:crearCatalogoAjax,minRows:1000,minProducts:100})):null});
  }
  return productionHandler(event);
}
