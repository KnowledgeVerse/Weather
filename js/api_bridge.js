/**
 * WeatherX Hybrid API Bridge
 * Transparently routes relative PHP endpoints (api/*.php, fetch_nova_lightning.php, etc.)
 * to Hostinger when running on static hosting (Cloudflare Pages / GitHub Pages).
 */
(function (global) {
  'use strict';

  const cfg = global.WEATHERX_DEPLOY_CONFIG || {};
  const loc = global.location || { hostname: '', origin: '', search: '', protocol: 'http:' };
  const host = (loc.hostname || '').toLowerCase();

  function cleanOrigin(url) {
    return String(url || '').trim().replace(/\/+$/, '');
  }

  // Allow instant testing via ?api_base=https://your-hostinger-domain.com
  let queryOverride = '';
  try {
    const params = new URLSearchParams(loc.search || '');
    const qp = params.get('api_base');
    if (qp !== null) {
      queryOverride = cleanOrigin(qp);
      if (queryOverride) {
        global.sessionStorage && global.sessionStorage.setItem('wx_api_base', queryOverride);
      } else {
        global.sessionStorage && global.sessionStorage.removeItem('wx_api_base');
      }
    } else if (global.sessionStorage) {
      queryOverride = cleanOrigin(global.sessionStorage.getItem('wx_api_base') || '');
    }
  } catch (e) {}

  const configuredOrigin = cleanOrigin(queryOverride || cfg.HOSTINGER_ORIGIN || '');
  let configuredHost = '';
  try {
    if (configuredOrigin) configuredHost = new URL(configuredOrigin).hostname.toLowerCase();
  } catch (e) {}

  const isLocalDev = !host || host === 'localhost' || host === '127.0.0.1' || host === '::1' || loc.protocol === 'file:';
  const explicitHosts = Array.isArray(cfg.HOSTINGER_HOSTS) ? cfg.HOSTINGER_HOSTS.map(h => String(h).toLowerCase()) : [];
  const isHostingerOrigin = (configuredHost && host === configuredHost) || explicitHosts.includes(host);
  const isGitHubPages = host.endsWith('.github.io');
  const useCloudflareProxy = !queryOverride && (cfg.CLOUDFLARE_MODE || 'proxy') === 'proxy' && !isGitHubPages;

  // Empty string = same-origin (/api/*.php directly on Hostinger, localhost, or Cloudflare Pages Proxy)
  const API_BASE = (isLocalDev || isHostingerOrigin || useCloudflareProxy) ? '' : configuredOrigin;
  global.WEATHERX_API_BASE = API_BASE;

  const PHP_ROUTE_RE = /^(?:\.?\/)?(api\/.+|fetch_(?:nova_)?lightning\.php(?:\?.*)?|cron_fetch_lightning\.php(?:\?.*)?)$/i;

  function wxApiUrl(rawUrl) {
    if (!API_BASE || typeof rawUrl !== 'string') return rawUrl;
    const trimmed = rawUrl.trim();
    if (!trimmed || /^(?:https?:|\/\/|data:|blob:|mailto:|#)/i.test(trimmed)) return rawUrl;
    const match = trimmed.match(PHP_ROUTE_RE);
    if (!match) return rawUrl;
    return `${API_BASE}/${match[1].replace(/^\/+/, '')}`;
  }

  global.wxApiUrl = wxApiUrl;

  if (!API_BASE) return;

  // 1. Intercept window.fetch
  if (typeof global.fetch === 'function') {
    const nativeFetch = global.fetch.bind(global);
    global.fetch = function (input, init) {
      if (typeof input === 'string') {
        const rewritten = wxApiUrl(input);
        return nativeFetch(rewritten, init);
      }
      if (input && typeof global.Request === 'function' && input instanceof global.Request) {
        try {
          const rel = input.url.startsWith(loc.origin + '/')
            ? input.url.slice(loc.origin.length + 1)
            : input.url;
          const rewritten = wxApiUrl(rel);
          if (rewritten !== rel) {
            return nativeFetch(new global.Request(rewritten, input), init);
          }
        } catch (e) {}
      }
      return nativeFetch(input, init);
    };
  }

  // 2. Intercept XMLHttpRequest.open
  if (typeof global.XMLHttpRequest === 'function') {
    const nativeOpen = global.XMLHttpRequest.prototype.open;
    global.XMLHttpRequest.prototype.open = function (method, url) {
      const args = Array.prototype.slice.call(arguments);
      if (typeof url === 'string') {
        args[1] = wxApiUrl(url);
      }
      return nativeOpen.apply(this, args);
    };
  }

  // 3. Intercept HTMLImageElement.src & HTMLIFrameElement.src for radar PNG/GIF/3D iframe
  function patchSrcDescriptor(Proto) {
    if (!Proto) return;
    const desc = Object.getOwnPropertyDescriptor(Proto, 'src');
    if (!desc || !desc.set || !desc.get) return;
    Object.defineProperty(Proto, 'src', {
      configurable: true,
      enumerable: desc.enumerable,
      get: function () {
        return desc.get.call(this);
      },
      set: function (value) {
        return desc.set.call(this, typeof value === 'string' ? wxApiUrl(value) : value);
      }
    });
  }

  if (typeof global.HTMLImageElement === 'function') {
    patchSrcDescriptor(global.HTMLImageElement.prototype);
  }
  if (typeof global.HTMLIFrameElement === 'function') {
    patchSrcDescriptor(global.HTMLIFrameElement.prototype);
  }
})(window);
