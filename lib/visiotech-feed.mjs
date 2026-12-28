// El conector autorizado es el único origen de los dos consumidores.
export function allowedFeedUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      (url.hostname === 'visiotechsecurity.com' || url.hostname.endsWith('.visiotechsecurity.com')) ? url : null;
  } catch { return null; }
}
export async function fetchFeed(url, fetchCsv = fetch, timeout = 49000) {
  const origin = url.origin;
  const signal = AbortSignal.timeout(timeout);
  for (let hop = 0; hop <= 3; hop++) {
    const response = await fetchCsv(url, {
      headers: {'User-Agent':'HiperAjax-CatalogUpdater/2.0', Accept:'text/csv,text/plain,*/*'},
      redirect:'manual', cache:'no-store', signal
    });
    if (![301,302,303,307,308].includes(response.status)) return response;
    const location = response.headers.get('location');
    if (response.body) await response.body.cancel();
    if (!location) throw new Error('Redirección del conector no válida');
    const next = allowedFeedUrl(new URL(location,url).href);
    if (!next || next.origin !== origin || hop === 3) throw new Error('Redirección del conector no válida');
    url = next;
  }
  throw new Error('Redirección del conector no válida');
}
