/**
 * js/cloudForecastOverlayEngine.js
 * Windy-Style & MeteoBlue-Style Model-Synchronized Cloud + Precipitation + Wind Streamlines Overlay
 * Supports switching between ECMWF IFS, NOAA GFS, DWD ICON, Best Match / MeteoBlue Satellite Cloud Style,
 * playable 10-day timeline scrubber, and optional Radar toggle.
 */
(function (global) {
  'use strict';

  const CloudEngine = {
    initialized: false,
    active: false,
    model: 'best_match',     // 'best_match' | 'ecmwf_ifs025' | 'gfs_seamless' | 'icon_seamless'
    visualStyle: 'windy',    // 'windy' | 'meteoblue'
    withRadar: true,
    stepIdx: 0,
    isPlaying: false,
    playTimer: null,
    fieldData: null,
    overlayLayer: null,
    streamCanvas: null,
    streamCtx: null,
    particles: [],
    animId: null,

    ensureDOM() {
      if (this.initialized && document.getElementById('wxCloudTimelineBar')) return;
      this.initialized = true;

      const bar = document.createElement('div');
      bar.id = 'wxCloudTimelineBar';
      bar.innerHTML = `
        <div class="wxcld-top-row">
          <div class="wxcld-play-group">
            <button type="button" class="wxcld-play-btn" id="wxcldPlayBtn" title="Play / Pause 10-day cloud forecast">
              <i class="fas fa-play" id="wxcldPlayIcon"></i>
            </button>
            <span class="wxcld-time-badge" id="wxcldTimeLabel">Loading cloud model...</span>
            <button type="button" class="wxcld-pill" id="wxcldStyleBtn" title="Switch between Windy Olive+Rain Clouds and MeteoBlue White Satellite Cloud Deck" style="background:rgba(56,189,248,0.18); color:#7dd3fc;">
              <i class="fas fa-cloud"></i> Style: Windy Clouds
            </button>
            <button type="button" class="wxcld-pill active" id="wxcldRadarToggleBtn" title="Toggle Rain &amp; Thunder Intensity Overlay">
              <i class="fas fa-cloud-showers-heavy"></i> With Rain
            </button>
          </div>

          <div class="wxcld-model-pills">
            <button type="button" class="wxcld-pill active" data-model="best_match">MeteoBlue / Best</button>
            <button type="button" class="wxcld-pill" data-model="ecmwf_ifs025">ECMWF 9km</button>
            <button type="button" class="wxcld-pill" data-model="gfs_seamless">GFS 22km</button>
            <button type="button" class="wxcld-pill" data-model="icon_seamless">ICON 13km</button>
          </div>

          <div style="display:flex; align-items:center; gap:8px;">
            <div class="wxcld-legend-bar" title="Precipitation mm/3h">
              <span style="background:#0f172a; color:#94a3b8;">mm</span>
              <span style="background:#0284c7; color:#fff;">1.5</span>
              <span style="background:#06b6d4; color:#0f172a;">2</span>
              <span style="background:#10b981; color:#0f172a;">3</span>
              <span style="background:#eab308; color:#0f172a;">5</span>
              <span style="background:#f97316; color:#fff;">10</span>
              <span style="background:#dc2626; color:#fff;">20</span>
              <span style="background:#d946ef; color:#fff;">30+</span>
            </div>
            <button type="button" class="wxpf-close-btn" id="wxcldCloseBtn" style="width:24px;height:24px;" title="Close Cloud Overlay">
              <i class="fas fa-times"></i>
            </button>
          </div>
        </div>

        <div class="wxcld-slider-row">
          <button type="button" class="wxcld-pill" id="wxcldPrevBtn" style="background:rgba(30,41,59,0.85);">&lt;</button>
          <input type="range" id="wxcldTimeSlider" min="0" max="79" value="0">
          <button type="button" class="wxcld-pill" id="wxcldNextBtn" style="background:rgba(30,41,59,0.85);">&gt;</button>
        </div>
        <div class="wxcld-days-strip" id="wxcldDaysStrip"></div>
      `;
      document.body.appendChild(bar);

      document.getElementById('wxcldCloseBtn').onclick = () => this.hide();
      document.getElementById('wxcldPlayBtn').onclick = () => this.togglePlay();
      document.getElementById('wxcldPrevBtn').onclick = () => this.step(-1);
      document.getElementById('wxcldNextBtn').onclick = () => this.step(1);

      document.getElementById('wxcldTimeSlider').oninput = (e) => {
        this.stepIdx = parseInt(e.target.value, 10) || 0;
        this.renderStep();
      };

      document.getElementById('wxcldStyleBtn').onclick = () => {
        this.visualStyle = this.visualStyle === 'windy' ? 'meteoblue' : 'windy';
        document.getElementById('wxcldStyleBtn').innerHTML = this.visualStyle === 'windy'
          ? '<i class="fas fa-cloud"></i> Style: Windy Clouds'
          : '<i class="fas fa-satellite"></i> Style: MeteoBlue Deck';
        this.renderStep();
      };

      document.getElementById('wxcldRadarToggleBtn').onclick = () => {
        this.withRadar = !this.withRadar;
        document.getElementById('wxcldRadarToggleBtn').classList.toggle('active', this.withRadar);
        this.renderStep();
      };

      bar.querySelectorAll('.wxcld-model-pills .wxcld-pill').forEach(btn => {
        btn.onclick = () => {
          bar.querySelectorAll('.wxcld-model-pills .wxcld-pill').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.model = btn.getAttribute('data-model');
          if (this.model === 'best_match') {
            this.visualStyle = 'meteoblue';
            document.getElementById('wxcldStyleBtn').innerHTML = '<i class="fas fa-satellite"></i> Style: MeteoBlue Deck';
          }
          this.fetchCloudField();
        };
      });
    },

    toggle() {
      if (this.active) this.hide();
      else this.show();
    },

    async show(modelOverride) {
      this.ensureDOM();
      if (modelOverride) this.model = modelOverride;
      this.active = true;
      document.getElementById('wxCloudTimelineBar').classList.add('open');
      const btn = document.getElementById('btnTopCloudsOverlay');
      if (btn) btn.classList.add('active');
      if (global.WindyBottomDockEngine) global.WindyBottomDockEngine.syncDockAvoidance();
      await this.fetchCloudField();
    },

    hide() {
      this.active = false;
      this.stopPlay();
      const bar = document.getElementById('wxCloudTimelineBar');
      if (bar) bar.classList.remove('open');
      const btn = document.getElementById('btnTopCloudsOverlay');
      if (btn) btn.classList.remove('active');
      if (this.overlayLayer && global.map) {
        global.map.removeLayer(this.overlayLayer);
        this.overlayLayer = null;
      }
      this.stopStreamlines();
      if (global.WindyBottomDockEngine) global.WindyBottomDockEngine.syncDockAvoidance();
    },

    async fetchCloudField() {
      const lbl = document.getElementById('wxcldTimeLabel');
      if (lbl) lbl.textContent = `Fetching ${this.model} clouds...`;
      try {
        const res = await fetch(`api/weather_intel_relay.php?action=cloud_field&model=${this.model}`);
        const data = await res.json();
        if (data && data.status === 'success' && Array.isArray(data.nodes)) {
          this.fieldData = data;
          const total = data.times.length - 1;
          const slider = document.getElementById('wxcldTimeSlider');
          slider.max = String(Math.max(0, total));
          if (this.stepIdx > total) this.stepIdx = 0;

          // Build day ticks
          const daysSeen = [];
          data.times.forEach(t => {
            const d = t.slice(0, 10);
            if (!daysSeen.includes(d)) daysSeen.push(d);
          });
          document.getElementById('wxcldDaysStrip').innerHTML = daysSeen.slice(0, 10).map(d => {
            const dt = new Date(d + 'T00:00:00');
            return `<span>${dt.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}</span>`;
          }).join('');

          this.renderStep();
          this.startStreamlines();
        }
      } catch (e) {
        if (lbl) lbl.textContent = 'Cloud field error';
      }
    },

    step(delta) {
      if (!this.fieldData?.times?.length) return;
      const max = this.fieldData.times.length - 1;
      this.stepIdx = (this.stepIdx + delta + (max + 1)) % (max + 1);
      document.getElementById('wxcldTimeSlider').value = String(this.stepIdx);
      this.renderStep();
    },

    togglePlay() {
      if (this.isPlaying) {
        this.stopPlay();
      } else {
        this.isPlaying = true;
        document.getElementById('wxcldPlayIcon').className = 'fas fa-pause';
        this.playTimer = setInterval(() => this.step(1), 650);
      }
    },

    stopPlay() {
      this.isPlaying = false;
      clearInterval(this.playTimer);
      const ic = document.getElementById('wxcldPlayIcon');
      if (ic) ic.className = 'fas fa-play';
    },

    renderStep() {
      if (!this.active || !this.fieldData || !global.map) return;
      const times = this.fieldData.times;
      const tStr = times[this.stepIdx] || '';
      const dt = new Date(tStr);
      const lbl = document.getElementById('wxcldTimeLabel');
      if (lbl && !isNaN(dt.getTime())) {
        lbl.textContent = dt.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ` IST (${this.model.replace('_seamless', '').replace('_ifs025', '').toUpperCase()})`;
      }

      const [rows, cols] = this.fieldData.grid_dim || [11, 11];
      const nodes = this.fieldData.nodes;
      const W = 240, H = 240;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(W, H);
      const d = img.data;

      // Bilinear interpolation across 11x11 regular grid
      for (let py = 0; py < H; py++) {
        // py=0 is North (row = rows-1), py=H-1 is South (row = 0)
        const latNorm = 1 - (py / (H - 1));
        const rf = latNorm * (rows - 1);
        const r0 = Math.floor(rf), r1 = Math.min(rows - 1, r0 + 1);
        const wr = rf - r0;

        for (let px = 0; px < W; px++) {
          const lonNorm = px / (W - 1);
          const cf = lonNorm * (cols - 1);
          const c0 = Math.floor(cf), c1 = Math.min(cols - 1, c0 + 1);
          const wc = cf - c0;

          const s00 = nodes[r0 * cols + c0]?.steps?.[this.stepIdx] || { c: 0, p: 0 };
          const s01 = nodes[r0 * cols + c1]?.steps?.[this.stepIdx] || { c: 0, p: 0 };
          const s10 = nodes[r1 * cols + c0]?.steps?.[this.stepIdx] || { c: 0, p: 0 };
          const s11 = nodes[r1 * cols + c1]?.steps?.[this.stepIdx] || { c: 0, p: 0 };

          const bilerp = (k) => (1 - wr) * ((1 - wc) * s00[k] + wc * s01[k]) + wr * ((1 - wc) * s10[k] + wc * s11[k]);
          const cld = bilerp('c');
          const rain = bilerp('p');

          let R = 0, G = 0, B = 0, A = 0;
          if (this.visualStyle === 'windy') {
            // Olive tint clear regions + Soft White clouds + Cyan/Green/Yellow/Magenta Rain cores
            if (this.withRadar && rain >= 0.4) {
              if (rain >= 15)      { R = 217; G = 70;  B = 239; A = 210; }
              else if (rain >= 8)  { R = 239; G = 68;  B = 68;  A = 195; }
              else if (rain >= 4)  { R = 234; G = 179; B = 8;   A = 180; }
              else if (rain >= 1.5){ R = 16;  G = 185; B = 129; A = 165; }
              else                 { R = 6;   G = 182; B = 212; A = 145; }
            } else if (cld > 12) {
              const cf2 = Math.min(1, cld / 100);
              R = 232; G = 236; B = 242;
              A = Math.round(cf2 * 185);
            } else {
              R = 115; G = 98; B = 45;
              A = 62; // Subtle Windy olive tint on clear sky
            }
          } else {
            // MeteoBlue crisp pure white cloud cover satellite style
            if (cld > 10) {
              const cf2 = Math.min(1, Math.pow(cld / 100, 0.85));
              R = 250; G = 252; B = 255;
              A = Math.round(cf2 * 220);
            }
            if (this.withRadar && rain >= 0.6) {
              R = rain >= 6 ? 239 : 56;
              G = rain >= 6 ? 68 : 189;
              B = rain >= 6 ? 68 : 248;
              A = 195;
            }
          }

          const off = (py * W + px) * 4;
          d[off] = R; d[off + 1] = G; d[off + 2] = B; d[off + 3] = A;
        }
      }

      ctx.putImageData(img, 0, 0);
      const dataUrl = c.toDataURL('image/png');
      const bounds = this.fieldData.bounds || [[2.0, 64.0], [38.0, 100.0]];

      if (this.overlayLayer) {
        this.overlayLayer.setUrl(dataUrl);
      } else {
        this.overlayLayer = L.imageOverlay(dataUrl, bounds, { opacity: 0.86, interactive: false }).addTo(global.map);
      }
    },

    sampleWindAt(lat, lon) {
      if (!this.fieldData) return { u: 2, v: 1 };
      const [rows, cols] = this.fieldData.grid_dim || [11, 11];
      const [[minLat, minLon], [maxLat, maxLon]] = this.fieldData.bounds;
      const rf = Math.max(0, Math.min(rows - 1.001, ((lat - minLat) / (maxLat - minLat)) * (rows - 1)));
      const cf = Math.max(0, Math.min(cols - 1.001, ((lon - minLon) / (maxLon - minLon)) * (cols - 1)));
      const node = this.fieldData.nodes[Math.round(rf) * cols + Math.round(cf)];
      const st = node?.steps?.[this.stepIdx];
      if (!st) return { u: 1.5, v: 0.5 };
      const rad = ((st.wd + 180) * Math.PI) / 180;
      const spd = Math.max(2, st.ws || 6) * 0.08;
      return { u: Math.sin(rad) * spd, v: -Math.cos(rad) * spd };
    },

    startStreamlines() {
      if (this.animId || !global.map) return;
      const mapEl = global.map.getContainer();
      const cv = document.createElement('canvas');
      cv.id = 'wxCloudStreamCanvas';
      cv.style.cssText = 'position:absolute; inset:0; pointer-events:none; z-index:420;';
      mapEl.appendChild(cv);
      this.streamCanvas = cv;
      this.streamCtx = cv.getContext('2d');

      const resize = () => {
        cv.width = mapEl.clientWidth;
        cv.height = mapEl.clientHeight;
      };
      resize();
      global.map.on('resize move', resize);

      this.particles = Array.from({ length: 180 }, () => ({
        x: Math.random() * cv.width,
        y: Math.random() * cv.height,
        age: Math.floor(Math.random() * 60)
      }));

      const tick = () => {
        if (!this.active) return;
        const ctx = this.streamCtx;
        ctx.fillStyle = 'rgba(0,0,0,0.06)';
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
        ctx.lineWidth = 1.25;

        this.particles.forEach(p => {
          const ll = global.map.containerPointToLatLng([p.x, p.y]);
          const w = this.sampleWindAt(ll.lat, ll.lng);
          const nx = p.x + w.u;
          const ny = p.y + w.v;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(nx, ny);
          ctx.stroke();
          p.x = nx; p.y = ny; p.age++;
          if (p.age > 65 || nx < 0 || nx > cv.width || ny < 0 || ny > cv.height) {
            p.x = Math.random() * cv.width;
            p.y = Math.random() * cv.height;
            p.age = 0;
          }
        });
        this.animId = requestAnimationFrame(tick);
      };
      this.animId = requestAnimationFrame(tick);
    },

    stopStreamlines() {
      if (this.animId) {
        cancelAnimationFrame(this.animId);
        this.animId = null;
      }
      if (this.streamCanvas) {
        this.streamCanvas.remove();
        this.streamCanvas = null;
      }
    }
  };

  global.CloudForecastOverlay = CloudEngine;
})(window);
