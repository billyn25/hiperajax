import {configFrom,validSession} from '../../lib/ajax-session.mjs';

export default async (request, context) => {
  const url = new URL(request.url);
  if (['/acceso','/.netlify/functions/acceso'].includes(url.pathname)) return context.next();
  const cfg = configFrom(Netlify.env.get('AJAXCALC_ACCESS'));
  if (!await validSession(cfg,url.origin,request.headers.get('Cookie'))) {
    if(url.pathname.startsWith('/.netlify/functions/')) {
      return new Response(JSON.stringify({ok:false,error:'Inicia sesión en AjaxCalc.'}),{status:401,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});
    }
    return new Response(null,{status:303,headers:{Location:'/acceso','Cache-Control':'private, no-store'}});
  }
  const response = await context.next();
  if(!['/','/index.html','/catalogo_manual.csv'].includes(url.pathname)) return response;
  const headers = new Headers(response.headers);
  headers.set('Cache-Control','private, no-store');
  return new Response(response.body,{status:response.status,headers});
};
