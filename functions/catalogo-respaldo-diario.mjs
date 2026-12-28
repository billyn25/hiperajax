import {allowedFeedUrl} from '../lib/visiotech-feed.mjs';
import {loadVisiotechSnapshot} from '../lib/visiotech-snapshot.mjs';
import {crearCatalogoAjax} from './catalogo-remoto.mjs';
export const config={schedule:'15 6 * * *'};
// Netlify scheduled function, not an externally invokable download endpoint.
export default async function(){
  const url=allowedFeedUrl(process.env.VISIOTECH_CSV_URL||'');
  if(!url||!process.env.MONGODB_URI){console.log('[respaldo-diario] Sin configuración de producción');return;}
  try{
    const data=await loadVisiotechSnapshot({url,parseCatalog:crearCatalogoAjax,minRows:1000,minProducts:100,timeout:18000});
    console.log(`[respaldo-diario] ${data.source}; fecha CSV ${data.downloadedAt}; ${data.result.products}/${data.result.totalRows} referencias; respaldo guardado=${data.backupSaved}`);
  }catch{console.warn('[respaldo-diario] No se obtuvo CSV válido; copia anterior intacta');}
}
