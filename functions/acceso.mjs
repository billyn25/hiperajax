import { timingSafeEqual, createHash } from 'node:crypto';
import { configFrom, makeCookie, clearCookie, validSession } from '../lib/ajax-session.mjs';

export const config = {
  path: '/acceso',
  rateLimit: {windowLimit:12,windowSize:60,aggregateBy:['ip','domain']}
};

const showPassword = `const eye=document.getElementById('ver-clave'),field=document.getElementById('clave');
if(eye&&field){eye.hidden=false;eye.addEventListener('click',()=>{const show=field.type==='password';field.type=show?'text':'password';eye.setAttribute('aria-pressed',String(show));});}`;
const scriptHash = createHash('sha256').update(showPassword).digest('base64');
const safeHeaders = {
  'Cache-Control':'private, no-store',
  'X-Robots-Tag':'noindex, nofollow',
  'Referrer-Policy':'same-origin',
  'X-Frame-Options':'DENY',
  'Content-Security-Policy':`default-src 'none'; script-src 'sha256-${scriptHash}'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`
};
const page = (message='',status=200) => new Response(`<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Acceso a AjaxCalc</title>
<style>
:root{color-scheme:light dark;font:16px/1.45 system-ui,sans-serif;background:#edf5f1;color:#152720}
*{box-sizing:border-box}body{display:grid;place-items:center;min-height:100vh;min-height:100svh;margin:0;padding:24px}
main{width:min(100%,400px);background:#fff;border:1px solid #c5d8ce;border-radius:20px;padding:clamp(22px,6vw,36px);box-shadow:0 12px 40px #193b2614}
small{display:block;color:#2c7058;text-transform:uppercase;letter-spacing:.13em;font-weight:700}
h1{font-size:clamp(27px,6vw,34px);line-height:1.13;margin:9px 0 24px}label{display:block;font-weight:650;margin-bottom:8px}
input,button{width:100%;min-height:48px;border-radius:10px;font:inherit}input{padding:10px 12px;background:#fff;color:#152720;border:1px solid #6f8c7d}
button{color:#fff;background:#26644e;border:0;margin-top:16px;font-weight:750;cursor:pointer}
.password-field{position:relative}.password-field input{padding-right:56px}
.password-field button{position:absolute;inset:2px 2px 2px auto;width:46px;min-height:44px;background:transparent;color:inherit;margin:0;padding:0}
.password-field svg{width:21px;height:21px;vertical-align:middle}
.password-field .slash{display:none}.password-field [aria-pressed="true"] .slash{display:inline}
:focus-visible{outline:3px solid #398569;outline-offset:3px}.message{color:#a12729;margin:0 0 16px}
@media(prefers-color-scheme:dark){:root{background:#121c18;color:#e3f0e9}main,input{background:#1b2b23;color:#e3f0e9;border-color:#587266}small{color:#9ed3b7}.message{color:#ffb6b0}}
</style>
<main><small>Hiper Ajax</small><h1>Entrar en AjaxCalc</h1>
${message?`<p class="message" role="alert">${message}</p>`:''}
${status===503?'':`<form method="post" action="/acceso"><label for="clave">Contraseña</label>
<div class="password-field"><input id="clave" type="password" name="password" autocomplete="current-password" maxlength="128" required>
<button id="ver-clave" type="button" aria-label="Mostrar contraseña" aria-pressed="false" aria-controls="clave" hidden>
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.7-6 10-6 10 6 10 6-3.7 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.8"/><path class="slash" d="M4 20 20 4"/></svg></button></div>
<button type="submit">Entrar</button></form>`}
</main><script>${showPassword}</script></html>`,{status,headers:{...safeHeaders,'Content-Type':'text/html; charset=utf-8'}});
const redirect = (location,cookie) => new Response(null,{status:303,headers:{...safeHeaders,Location:location,...(cookie?{'Set-Cookie':cookie}:{})}});
const hash = v => createHash('sha256').update(v).digest();

export async function handleAccess(request, cfg) {
  if (!cfg) return page('El acceso aún no está configurado.',503);
  const origin=new URL(request.url).origin;
  if (request.method==='GET'){
    if(await validSession(cfg,origin,request.headers.get('Cookie'))) return redirect('/');
    return page();
  }
  if(request.method!=='POST' || request.headers.get('Origin')!==origin) return page('Abre AjaxCalc y vuelve a intentarlo.',403);
  if(!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) return page('Solicitud no válida.',400);
  const text=await request.text();
  if(text.length>1024) return page('Solicitud no válida.',400);
  const data=new URLSearchParams(text);
  if(data.get('action')==='logout') return redirect('/acceso',clearCookie());
  const password=data.get('password')||'';
  if(password.length>128 || !timingSafeEqual(hash(password),hash(cfg.password))) return page('La contraseña no es correcta.',401);
  return redirect('/',await makeCookie(cfg,origin));
}
export default (request) => handleAccess(request,configFrom(process.env.AJAXCALC_ACCESS));
