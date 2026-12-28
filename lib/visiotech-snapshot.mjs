import { createHash } from 'node:crypto';
import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { fetchFeed } from './visiotech-feed.mjs';
import { getDatabase } from '../functions/mongo.mjs';
const zip=promisify(gzip), unzip=promisify(gunzip);
const MAX=72*1024*1024, MAX_DOCUMENT=14*1024*1024;
const FRESH_MS=6*60*60*1000;
const KEY='visiotech-last-valid-csv-v1';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function bounded(response){
  if(!response.ok) throw new Error(`Proveedor HTTP ${response.status}`);
  if(/(?:text\/html|application\/xhtml\+xml)/i.test(response.headers.get('content-type')||'')) throw new Error('Visiotech devolvió HTML en lugar del CSV');
  if(!response.body||Number(response.headers.get('content-length'))>MAX) throw new Error('El proveedor no devolvió contenido');
  let length=0; const chunks=[];
  for await(const chunk of response.body){length+=chunk.byteLength;if(length>MAX)throw new Error('CSV demasiado grande');chunks.push(Buffer.from(chunk));}
  if(!length)throw new Error('El proveedor no devolvió contenido');
  const raw=Buffer.concat(chunks,length);
  if(/^\s*(?:<!doctype\s+html|<html\b)/i.test(raw.subarray(0,512).toString('utf8')))throw new Error('Visiotech devolvió HTML en lugar del CSV');
  return raw;
}
export function mongoSnapshotStore(){
  return {
    async read(needRaw){
      if(!process.env.MONGODB_URI)return null;
      const db=await getDatabase();const row=await db.collection('catalogo_respaldo_visiotech').findOne({_id:KEY},{projection:needRaw?{}:{rawGzip:0}});
      if(!row||!row.result?.csv||hash(row.result.csv)!==row.filteredSha256)return null;
      if(needRaw){
        const bytes=Buffer.isBuffer(row.rawGzip)?row.rawGzip:Buffer.from(row.rawGzip?.buffer||[]);
        if(!bytes.length||bytes.length>MAX_DOCUMENT)throw Error('Copia no válida');
        row.raw=await unzip(bytes,{maxOutputLength:MAX});
        if(hash(row.raw)!==row.sha256||row.raw.length!==row.bytes)throw Error('Copia no válida');
      }
      delete row.rawGzip;return row;
    },
    async write(row){
      if(!process.env.MONGODB_URI)return false;
      const rawGzip=await zip(row.raw,{level:3});
      if(rawGzip.length+Buffer.byteLength(JSON.stringify(row.result))>MAX_DOCUMENT)return false;
      const {raw,...data}=row;
      const db=await getDatabase();const collection=db.collection('catalogo_respaldo_visiotech');
      try{await collection.updateOne({_id:KEY,$or:[{downloadedAt:{$lt:data.downloadedAt}},{downloadedAt:{$exists:false}}]},{$set:{...data,rawGzip}},{upsert:true});return true;}
      catch(e){if(e?.code===11000)return true;throw e;}
    }
  };
}
// One verified snapshot; no token, public file or customer data. A failed refresh never updates the date.
export async function loadVisiotechSnapshot({url,parseCatalog,fetchCsv=fetch,store=mongoSnapshotStore(),now=Date.now,needRaw=false,minRows=0,minProducts=0,timeout=35000}){
  const key=hash(url.href);let existing=null;
  try{existing=await store.read(needRaw);}catch{console.warn('[catalogo-respaldo] No se pudo leer la copia privada');}
  const usable=existing && existing.result?.csv && existing.result?.products>0 && Number.isFinite(Date.parse(existing.downloadedAt)) && Date.parse(existing.downloadedAt)<=now() && (!needRaw||existing.raw?.length);
  if(usable&&existing.sourceKey===key&&now()-Date.parse(existing.downloadedAt)<FRESH_MS)return {...existing,source:'cache',backupSaved:true};
  try{
    const response=await fetchFeed(url,fetchCsv,timeout);
    const raw=await bounded(response);const result=await parseCatalog(new Response(raw,{headers:{'Content-Type':'text/csv'}}));
    if(result.totalRows<minRows||result.products<minProducts||!result.csv)throw Error('CSV incompleto');
    if(usable&&(result.totalRows<existing.result.totalRows*.7||result.products<existing.result.products*.7))throw Error('CSV incompleto');
    const row={sourceKey:key,downloadedAt:new Date(now()).toISOString(),result,raw,bytes:raw.length,sha256:hash(raw),filteredSha256:hash(result.csv)};
    let backupSaved=false;try{backupSaved=await store.write(row);}catch{console.warn('[catalogo-respaldo] No se pudo guardar la copia privada');}
    return {...row,source:'remote',backupSaved};
  }catch(error){
    if(usable)return {...existing,source:'fallback',backupSaved:true};
    throw error;
  }
}
