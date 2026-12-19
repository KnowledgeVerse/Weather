/**
 * WeatherX Deployment & Hybrid Hosting Configuration
 *
 * Hostinger (Department): runs frontend + PHP backend natively on the same origin.
 * Cloudflare Pages / GitHub Pages (Personal): runs static frontend and routes all
 * PHP API calls (/api/*.php, /fetch_nova_lightning.php, etc.) to Hostinger.
 */
(function (global) {
  'use strict';

  global.WEATHERX_DEPLOY_CONFIG = Object.assign({
    // Your Hostinger site base URL (no trailing slash), e.g. "https://biharmausam.com"
    // Required for GitHub Pages and Cloudflare "direct" mode.
    // For Cloudflare "proxy" mode, you can set HOSTINGER_ORIGIN in Cloudflare Pages
    // Environment Variables instead (or set it here as fallback).
    HOSTINGER_ORIGIN: 'https://biharmausam.com/swfc/Weather',

    // "proxy"  -> On Cloudflare Pages (*.pages.dev / custom domain), keep same-origin /api/*
    //             and let functions/api/[[path]].js proxy to Hostinger (zero CORS issues).
    // "direct" -> Rewrite /api/* directly in browser to HOSTINGER_ORIGIN (needs CORS).
    CLOUDFLARE_MODE: 'proxy',

    // Optional explicit Hostinger hostnames where local relative PHP should always be used
    HOSTINGER_HOSTS: ['biharmausam.com']
  }, global.WEATHERX_DEPLOY_CONFIG || {});
})(window);
