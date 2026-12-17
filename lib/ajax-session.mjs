const name = '__Host-ajaxcalc';
const ttl = 8 * 60 * 60;
const encoder = new TextEncoder();
const nowSeconds = () => Math.floor(Date.now() / 1000);

export function configFrom(raw) {
  try {
    const {password, signingKey} = JSON.parse(raw);
    if (typeof password === 'string' && password.length >= 8 && password.length <= 128 &&
        typeof signingKey === 'string' && /^[a-f0-9]{64}$/.test(signingKey)) return {password, signingKey};
  } catch {}
  return null;
}
async function key(config) {
  return crypto.subtle.importKey('raw', encoder.encode(config.signingKey), {name:'HMAC', hash:'SHA-256'}, false, ['sign','verify']);
}
const hex = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join('');
const payload = (token, origin) => encoder.encode(`ajaxcalc-v1|${origin}|${token}`);

export async function makeCookie(config, origin, now = nowSeconds()) {
  const token = `${now+ttl}.${hex(crypto.getRandomValues(new Uint8Array(16)))}`;
  const mac = hex(await crypto.subtle.sign('HMAC',await key(config),payload(token, origin)));
  return `${name}=${token}.${mac}; Path=/; Max-Age=${ttl}; HttpOnly; Secure; SameSite=Lax`;
}
export const clearCookie = () => `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export async function validSession(config, origin, cookies, now = nowSeconds()) {
  if (!config || typeof cookies !== 'string' || cookies.length > 8192) return false;
  const matches = cookies.split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
  if (matches.length !== 1) return false;
  const parts = matches[0].slice(name.length+1).match(/^(\d{10})\.([a-f0-9]{32})\.([a-f0-9]{64})$/);
  if (!parts || Number(parts[1]) <= now || Number(parts[1]) > now + ttl) return false;
  const sig = Uint8Array.from(parts[3].match(/../g), v=>parseInt(v,16));
  return crypto.subtle.verify('HMAC',await key(config),sig,payload(`${parts[1]}.${parts[2]}`, origin));
}

export async function authFailure(event, raw = process.env.AJAXCALC_ACCESS) {
  const cfg = configFrom(raw);
  let origin;
  try { origin = new URL(event.rawUrl).origin; } catch {}
  const headers = event.headers || {};
  const requestOrigin = headers.origin || headers.Origin;
  const mutating = !['GET','HEAD','OPTIONS'].includes(event.httpMethod);
  const allowed = !!origin && (!mutating || !requestOrigin || requestOrigin === origin)
    && await validSession(cfg,origin,headers.cookie||headers.Cookie);
  if (allowed) return null;
  const error = cfg ? 'Vuelve a iniciar sesión en AjaxCalc.' : 'El acceso a AjaxCalc todavía no está configurado.';
  return {statusCode:cfg?401:503, headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'},body:JSON.stringify({ok:false,error,mensaje:error})};
}
