/**
 * Cloudflare Worker + Static Assets Entrypoint for WeatherX
 *
 * Serves static frontend assets via env.ASSETS and proxies all PHP backend routes
 * (/api/*, /fetch_nova_lightning.php, /fetch_lightning.php, /cron_fetch_lightning.php)
 * to env.HOSTINGER_ORIGIN.
 *
 * Set HOSTINGER_ORIGIN in Cloudflare Worker Settings -> Variables and Secrets:
 *   HOSTINGER_ORIGIN = https://your-hostinger-domain.com
 */
const ROOT_PHP_ROUTES = new Set([
  '/fetch_nova_lightning.php',
  '/fetch_lightning.php',
  '/cron_fetch_lightning.php'
]);

export default {
  async fetch(request, env) {
    const incomingUrl = new URL(request.url);
    const normalizedPath = incomingUrl.pathname.replace(/^\/(?:India|Bihar)(?=\/(?:api\/|fetch_(?:nova_)?lightning\.php|cron_fetch_lightning\.php))/i, '');
    const isPhpApiRoute =
      normalizedPath.startsWith('/api/') ||
      ROOT_PHP_ROUTES.has(normalizedPath);

    if (!isPhpApiRoute) {
      return env.ASSETS.fetch(request);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With'
        }
      });
    }

    const hostingerOrigin = String(env.HOSTINGER_ORIGIN || '').trim().replace(/\/+$/, '');
    if (!hostingerOrigin) {
      return new Response(
        JSON.stringify({
          status: 'error',
          message: 'HOSTINGER_ORIGIN variable is not configured in Cloudflare Worker Settings.'
        }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        }
      );
    }

    const targetUrl = `${hostingerOrigin}${normalizedPath}${incomingUrl.search}`;
    const fwdHeaders = new Headers();
    const accept = request.headers.get('Accept');
    const contentType = request.headers.get('Content-Type');
    const userAgent = request.headers.get('User-Agent');
    if (accept) fwdHeaders.set('Accept', accept);
    if (contentType) fwdHeaders.set('Content-Type', contentType);
    if (userAgent) fwdHeaders.set('User-Agent', userAgent);

    const init = {
      method: request.method,
      headers: fwdHeaders,
      redirect: 'follow',
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(25000) : undefined
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = request.body;
    }

    try {
      const upstream = await fetch(targetUrl, init);
      const respHeaders = new Headers(upstream.headers);
      respHeaders.set('Access-Control-Allow-Origin', '*');
      respHeaders.delete('X-Frame-Options');
      respHeaders.delete('Content-Security-Policy');
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: respHeaders
      });
    } catch (err) {
      return new Response(
        JSON.stringify({
          status: 'error',
          message: 'Upstream Hostinger API unreachable',
          detail: String(err && err.message ? err.message : err)
        }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        }
      );
    }
  }
};
