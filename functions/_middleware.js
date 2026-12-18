/**
 * Cloudflare Pages Middleware:
 * Proxies root-level PHP endpoints (/fetch_nova_lightning.php, /fetch_lightning.php)
 * to HOSTINGER_ORIGIN while letting all static HTML/CSS/JS/GeoJSON assets pass through.
 */
const ROOT_PHP_ROUTES = new Set([
  '/fetch_nova_lightning.php',
  '/fetch_lightning.php',
  '/cron_fetch_lightning.php'
]);

export async function onRequest(context) {
  const { request, env, next } = context;
  const incomingUrl = new URL(request.url);

  if (!ROOT_PHP_ROUTES.has(incomingUrl.pathname)) {
    return next();
  }

  const hostingerOrigin = String(env.HOSTINGER_ORIGIN || '').trim().replace(/\/+$/, '');
  if (!hostingerOrigin) {
    return new Response(
      JSON.stringify({
        status: 'error',
        message: 'HOSTINGER_ORIGIN environment variable is not configured in Cloudflare Pages.'
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const targetUrl = `${hostingerOrigin}${incomingUrl.pathname}${incomingUrl.search}`;
  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers: { Accept: request.headers.get('Accept') || '*/*' },
      redirect: 'follow'
    });
    const respHeaders = new Headers(upstream.headers);
    respHeaders.set('Access-Control-Allow-Origin', '*');
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: respHeaders
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        status: 'error',
        message: 'Upstream Hostinger lightning endpoint unreachable',
        detail: String(err && err.message ? err.message : err)
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
