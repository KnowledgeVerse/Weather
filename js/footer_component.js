/**
 * ════════════════════════════════════════════════════════════════════════════
 * SWFC Lightning — Universal Footer Component (footer_component.js)
 * ════════════════════════════════════════════════════════════════════════════
 * Provides consistent, high-standard implementation of footer.html across:
 * - index.html (In-page scrollable footer)
 * - India_Lightning.html (Slide-up GIS drawer + bottom pill + topbar button)
 * - Bihar_Lightning.html (Slide-up GIS drawer + bottom pill + topbar button)
 */

(function () {
  'use strict';

  // Embedded Fallback Template in case fetch('footer.html') fails offline or under strict file:// CORS
  const FOOTER_TEMPLATE = `
<style>
  /* ═══════════════════════════════════════════════════════════════════════
     UNIVERSAL ADVANCED FOOTER — SWFC / IMD Component
     Author & Lead: Lal Kamal : IMD
     ═══════════════════════════════════════════════════════════════════════ */
  .advanced-footer {
    --ft-bg-start: rgba(15, 23, 42, 0.94);
    --ft-bg-end: rgba(30, 41, 59, 0.97);
    --ft-accent: #38bdf8;
    --ft-gold: #fbbf24;
    --ft-text: #f8fafc;
    --ft-muted: #94a3b8;
    --ft-border: rgba(255, 255, 255, 0.08);

    background: linear-gradient(135deg, var(--ft-bg-start) 0%, var(--ft-bg-end) 100%);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
    border-top: 1px solid var(--ft-border);
    border-radius: 20px 20px 0 0;
    box-shadow: 0 -8px 36px rgba(0, 0, 0, 0.35);
    color: var(--ft-text);
    font-family: "Inter", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif;
    padding: 30px 24px 22px;
    margin-top: 36px;
    position: relative;
    z-index: 10;
  }

  /* Drawer context reset (when used inside slide-up drawers) */
  #mapFooterDrawer .advanced-footer {
    margin-top: 0 !important;
    border-top: none !important;
    box-shadow: none !important;
    border-radius: 0 !important;
    padding: 24px 20px 18px;
  }

  .footer-container {
    max-width: 920px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 14px;
  }

  /* ── Developer Row ── */
  .footer-dev-row {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 8px;
    font-size: 1.05rem;
    font-weight: 500;
    color: #e2e8f0;
    letter-spacing: 0.3px;
  }

  .footer-dev-row .dev-label {
    color: var(--ft-muted);
    font-weight: 500;
  }

  .footer-dev-row .highlight-name {
    color: #ffffff;
    font-weight: 800;
    font-size: 1.35rem;
    letter-spacing: 0.5px;
    text-shadow:
      0 0 6px rgba(56, 189, 248, 0.7),
      0 0 16px rgba(14, 165, 233, 0.5),
      0 0 28px rgba(2, 132, 199, 0.35);
    animation: dev-glow-pulse 2.2s infinite alternate ease-in-out;
    display: inline-block;
    transition: transform 0.25s ease;
  }
  .footer-dev-row .highlight-name:hover {
    transform: scale(1.04);
  }

  @keyframes dev-glow-pulse {
    0% {
      text-shadow: 0 0 5px rgba(56, 189, 248, 0.6), 0 0 14px rgba(14, 165, 233, 0.4), 0 0 24px rgba(2, 132, 199, 0.25);
    }
    100% {
      text-shadow: 0 0 8px rgba(56, 189, 248, 0.95), 0 0 20px rgba(14, 165, 233, 0.75), 0 0 35px rgba(2, 132, 199, 0.5);
    }
  }

  .footer-dev-row .imd-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    background: linear-gradient(135deg, rgba(251, 191, 36, 0.18), rgba(245, 158, 11, 0.12));
    border: 1px solid rgba(251, 191, 36, 0.4);
    color: #fde047;
    font-weight: 800;
    font-size: 0.95rem;
    padding: 2px 10px;
    border-radius: 6px;
    box-shadow: 0 0 12px rgba(251, 191, 36, 0.2);
    letter-spacing: 1px;
    transition: all 0.25s ease;
  }
  .footer-dev-row .imd-pill:hover {
    background: linear-gradient(135deg, rgba(251, 191, 36, 0.3), rgba(245, 158, 11, 0.2));
    box-shadow: 0 0 16px rgba(251, 191, 36, 0.4);
    transform: translateY(-1px);
  }

  /* ── Metadata Row (Location, Data Source, Visitors) ── */
  .footer-meta-row {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 0.85rem;
    color: var(--ft-muted);
    line-height: 1.6;
  }

  .footer-meta-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .footer-meta-item.source-item .source-title {
    color: #cbd5e1;
  }
  .footer-meta-item.source-item strong {
    color: #38bdf8;
    font-weight: 600;
  }

  .footer-meta-sep {
    color: rgba(255, 255, 255, 0.18);
    font-weight: 300;
    user-select: none;
  }

  .footer-visitor-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(15, 23, 42, 0.65);
    border: 1px solid rgba(56, 189, 248, 0.28);
    padding: 3px 12px;
    border-radius: 14px;
    font-size: 0.8rem;
    color: #cbd5e1;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
    transition: all 0.25s ease;
  }
  .footer-visitor-badge:hover {
    border-color: rgba(56, 189, 248, 0.6);
    box-shadow: 0 0 12px rgba(56, 189, 248, 0.25);
    transform: translateY(-1px);
  }
  .footer-visitor-badge i {
    color: #38bdf8;
    font-size: 0.78rem;
  }
  .footer-visitor-badge #visitorCount {
    color: #38bdf8;
    font-weight: 800;
    letter-spacing: 0.5px;
  }

  /* ── Glowing Divider ── */
  .footer-divider-glow {
    width: 100%;
    max-width: 680px;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(56, 189, 248, 0.3), rgba(251, 191, 36, 0.3), transparent);
    margin: 2px 0;
  }

  /* ── Copyright & Back to Top Row ── */
  .footer-bottom-row {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 16px;
    width: 100%;
    font-size: 0.8rem;
    color: rgba(148, 163, 184, 0.78);
    letter-spacing: 0.4px;
  }

  .footer-copyright {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: center;
  }
  .footer-copyright .copy-highlight {
    color: #e2e8f0;
    font-weight: 600;
  }

  .btn-footer-backtotop {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: #cbd5e1;
    padding: 5px 14px;
    border-radius: 16px;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
    outline: none;
  }
  .btn-footer-backtotop:hover {
    background: linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(14, 165, 233, 0.15));
    border-color: rgba(56, 189, 248, 0.4);
    color: #ffffff;
    box-shadow: 0 0 12px rgba(56, 189, 248, 0.25);
    transform: translateY(-2px);
  }
  .btn-footer-backtotop i {
    font-size: 0.72rem;
    color: #38bdf8;
    transition: transform 0.25s ease;
  }
  .btn-footer-backtotop:hover i {
    transform: translateY(-2px);
  }

  @media (max-width: 640px) {
    .advanced-footer {
      padding: 22px 14px 18px;
      border-radius: 16px 16px 0 0;
      margin-top: 24px;
    }
    .footer-dev-row {
      font-size: 0.95rem;
    }
    .footer-dev-row .highlight-name {
      font-size: 1.18rem;
    }
    .footer-meta-row {
      flex-direction: column;
      gap: 6px;
      font-size: 0.8rem;
    }
    .footer-meta-sep {
      display: none;
    }
    .footer-bottom-row {
      flex-direction: column;
      gap: 10px;
    }
  }
</style>

<footer class="advanced-footer">
  <div class="footer-container">

    <!-- Row 1: Developer Credit -->
    <div class="footer-dev-row">
      <span class="dev-label">Developed by:-</span>
      <span class="highlight-name">Lal Kamal</span>
      <span style="color: rgba(255,255,255,0.4); font-weight: 300;">:</span>
      <span class="imd-pill"><i class="fas fa-bolt" style="font-size:0.75rem; color:#fde047;"></i> IMD</span>
    </div>

    <!-- Row 2: Location, Data Source, Visitors -->
    <div class="footer-meta-row">
      <span class="footer-meta-item">
        <i class="fas fa-map-marker-alt" style="color:#f43f5e; font-size:0.8rem;"></i>
        <span>Meteorological Centre, Patna</span>
      </span>

      <span class="footer-meta-sep">•</span>

      <span class="footer-meta-item source-item">
        <span class="source-title">Data Source:</span>
        <strong>India Meteorological Department (IMD)</strong>
      </span>

      <span class="footer-meta-sep">•</span>

      <span class="footer-visitor-badge">
        <i class="fas fa-eye"></i>
        <span>Visitors:</span>
        <span id="visitorCount">14,984</span>
      </span>
    </div>

    <!-- Glowing Subtle Divider -->
    <div class="footer-divider-glow"></div>

    <!-- Row 3: Copyright & Back to Top -->
    <div class="footer-bottom-row">
      <div class="footer-copyright">
        <span>&copy; 2026</span>
        <span style="color: rgba(255,255,255,0.2);">|</span>
        <span>All Rights Reserved</span>
      </div>

      <div>
        <button id="backToTop" class="btn-footer-backtotop" title="Scroll to top of page">
          <i class="fas fa-arrow-up"></i>
          <span>Back to Top</span>
        </button>
      </div>
    </div>

  </div>
</footer>
`;

  // Initialize and load footer
  async function loadFooter() {
    let footerHtml = '';

    // First attempt: fetch external footer.html
    try {
      const res = await fetch('footer.html');
      if (res.ok) {
        footerHtml = await res.text();
      }
    } catch (e) {
      // Ignored: fallback will be used
    }

    if (!footerHtml || footerHtml.trim().length === 0) {
      footerHtml = FOOTER_TEMPLATE;
    }

    // Insert into all footer containers on page
    const containers = document.querySelectorAll('#footer-container, .footer-container-target');
    containers.forEach(c => {
      c.innerHTML = footerHtml;
    });

    initFooterFeatures();
  }

  function initFooterFeatures() {
    // 1. Visitor counter metric
    try {
      let count = localStorage.getItem('swfc_lightning_visitors');
      if (!count || isNaN(parseInt(count, 10))) {
        count = 14984;
      } else {
        count = parseInt(count, 10) + 1;
      }
      localStorage.setItem('swfc_lightning_visitors', count);
      const vEls = document.querySelectorAll('#visitorCount');
      vEls.forEach(el => {
        el.textContent = Number(count).toLocaleString('en-IN');
      });
    } catch (e) {}

    // 2. Back to top button action
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('#backToTop');
      if (btn) {
        const drawer = document.getElementById('mapFooterDrawer');
        if (drawer && drawer.classList.contains('active')) {
          toggleMapFooter(false);
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    });
  }

  // Global toggle for Map Pages (India_Lightning.html, Bihar_Lightning.html)
  window.toggleMapFooter = function (forceAction) {
    const drawer = document.getElementById('mapFooterDrawer');
    const overlay = document.getElementById('mapFooterOverlay');
    const pill = document.getElementById('btnMapFooterPill');

    if (!drawer) return;

    const isActive = (typeof forceAction === 'boolean') ? !forceAction : drawer.classList.contains('active');

    if (!isActive) {
      // Open drawer
      drawer.classList.add('active');
      if (overlay) overlay.classList.add('active');
      if (pill) pill.innerHTML = '<i class="fas fa-bolt" style="color:#fbbf24;"></i> Close Credits <i class="fas fa-chevron-down" style="font-size:10px; margin-left:4px;"></i>';
    } else {
      // Close drawer
      drawer.classList.remove('active');
      if (overlay) overlay.classList.remove('active');
      if (pill) pill.innerHTML = '<i class="fas fa-bolt" style="color:#fbbf24;"></i> Developed by:- Lal Kamal : IMD <i class="fas fa-chevron-up" style="font-size:10px; margin-left:4px;"></i>';
    }
  };

  // Close drawer on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const drawer = document.getElementById('mapFooterDrawer');
      if (drawer && drawer.classList.contains('active')) {
        toggleMapFooter(false);
      }
    }
  });

  // Auto-init on DOMContentLoaded
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadFooter);
  } else {
    loadFooter();
  }

})();
