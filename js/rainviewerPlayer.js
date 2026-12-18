/**
 * js/rainviewerPlayer.js
 * RainViewer 2-Hour Past Radar Animation Player & Zero-Flicker Frame Scrubber
 * Syncs with IMDRadar.getPastFrames() (13 x 10-min past frames) & auto-avoids bottom docks.
 */
(function (window, document) {
  'use strict';

  const SCHEMES = [
    { id: 2, label: 'Blue', name: 'Universal Blue' },
    { id: 4, label: 'TWC', name: 'The Weather Channel' },
    { id: 6, label: 'NEXRAD', name: 'NEXRAD Level III' },
    { id: 8, label: 'Dark', name: 'Dark Sky' }
  ];

  const RainViewerPlayer = {
    initialized: false,
    frames: [],
    currentIdx: 0,
    isPlaying: false,
    playTimer: null,
    speed: 1,
    minimized: false,
    visible: true,
    el: null,
    miniEl: null,

    ensureDOM() {
      if (this.initialized && document.getElementById('rvBottomPlayer')) return;
      this.initialized = true;

      if (!document.getElementById('rvPlayerStyles')) {
        const st = document.createElement('style');
        st.id = 'rvPlayerStyles';
        st.textContent = `
          #rvBottomPlayer {
            position: fixed;
            bottom: 66px;
            left: 16px;
            transform: none;
            z-index: 955;
            width: min(415px, calc(100vw - 32px));
            background: rgba(15, 23, 42, 0.94);
            backdrop-filter: blur(18px);
            -webkit-backdrop-filter: blur(18px);
            border: 1px solid rgba(56, 189, 248, 0.35);
            border-radius: 14px;
            box-shadow: 0 10px 32px rgba(0, 0, 0, 0.72), 0 0 18px rgba(14, 165, 233, 0.16);
            padding: 8px 12px;
            color: #e2e8f0;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
            display: none;
            flex-direction: column;
            gap: 6px;
            user-select: none;
            transition: bottom 0.25s ease, opacity 0.2s ease, transform 0.2s ease;
          }
          #rvBottomPlayer.active { display: flex; }
          #rvBottomPlayer.shift-up { bottom: 265px; }
          .rvp-hdr {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
          }
          .rvp-badge {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 0.4px;
            color: #38bdf8;
          }
          .rvp-live-dot {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: #22c55e;
            box-shadow: 0 0 8px #22c55e;
            animation: rvpPulse 1.5s infinite;
          }
          .rvp-live-dot.past {
            background: #f59e0b;
            box-shadow: 0 0 8px #f59e0b;
            animation: none;
          }
          @keyframes rvpPulse {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.45; transform: scale(1.25); }
          }
          .rvp-time-pill {
            font-size: 11px;
            font-weight: 800;
            color: #f8fafc;
            background: rgba(30, 41, 59, 0.9);
            border: 1px solid rgba(56, 189, 248, 0.3);
            border-radius: 999px;
            padding: 2px 10px;
            white-space: nowrap;
          }
          .rvp-actions {
            display: flex;
            align-items: center;
            gap: 4px;
          }
          .rvp-btn {
            background: rgba(30, 41, 59, 0.9);
            border: 1px solid rgba(255, 255, 255, 0.14);
            color: #cbd5e1;
            border-radius: 7px;
            padding: 3px 7px;
            font-size: 10px;
            font-weight: 700;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 3px;
            transition: all 0.15s;
          }
          .rvp-btn:hover { background: rgba(51, 65, 85, 0.95); border-color: #38bdf8; color: #fff; }
          .rvp-btn.active { background: rgba(14, 165, 233, 0.25); border-color: #38bdf8; color: #38bdf8; }
          .rvp-row {
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .rvp-play-btn {
            width: 30px;
            height: 30px;
            border-radius: 50%;
            background: linear-gradient(135deg, #0284c7, #0369a1);
            border: 1px solid #38bdf8;
            color: #fff;
            font-size: 11px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            box-shadow: 0 2px 10px rgba(2, 132, 199, 0.45);
          }
          .rvp-play-btn:hover { transform: scale(1.06); }
          .rvp-scrub-wrap {
            position: relative;
            flex: 1;
            height: 22px;
            display: flex;
            align-items: center;
            cursor: pointer;
          }
          .rvp-scrub-track {
            width: 100%;
            height: 5px;
            background: rgba(148, 163, 184, 0.25);
            border-radius: 999px;
            position: relative;
          }
          .rvp-scrub-fill {
            height: 100%;
            background: linear-gradient(90deg, #0ea5e9, #38bdf8);
            border-radius: 999px;
            width: 100%;
          }
          .rvp-scrub-ticks {
            position: absolute;
            top: 0; left: 0; right: 0; bottom: 0;
            pointer-events: none;
          }
          .rvp-scrub-tick {
            position: absolute;
            top: -1px;
            width: 2px;
            height: 7px;
            background: rgba(255, 255, 255, 0.45);
            transform: translateX(-50%);
          }
          .rvp-scrub-thumb {
            position: absolute;
            top: -4.5px;
            width: 14px;
            height: 14px;
            border-radius: 50%;
            background: #fff;
            border: 2.5px solid #0ea5e9;
            transform: translateX(-50%);
            box-shadow: 0 0 8px rgba(14, 165, 233, 0.8);
          }
          .rvp-scale-ticks {
            display: flex;
            justify-content: space-between;
            font-size: 9px;
            color: #94a3b8;
            font-weight: 600;
            padding: 0 38px 0 66px;
            margin-top: -3px;
          }
          #rvPlayerMiniPill {
            position: fixed;
            bottom: 66px;
            left: 16px;
            transform: none;
            z-index: 954;
            background: rgba(15, 23, 42, 0.92);
            backdrop-filter: blur(14px);
            border: 1px solid rgba(56, 189, 248, 0.4);
            border-radius: 999px;
            padding: 5px 12px;
            color: #f8fafc;
            font-size: 11px;
            font-weight: 700;
            display: none;
            align-items: center;
            gap: 8px;
            box-shadow: 0 6px 20px rgba(0, 0, 0, 0.6);
            cursor: pointer;
          }
          #rvPlayerMiniPill.active { display: inline-flex; }
          #rvPlayerMiniPill.shift-up { bottom: 265px; }
          @media (max-width: 900px) {
            #rvBottomPlayer { left: 12px; width: calc(100vw - 24px); min-width: 0; }
            .rvp-scale-ticks { padding: 0 12px; }
          }
        `;
        document.head.appendChild(st);
      }

      const bar = document.createElement('div');
      bar.id = 'rvBottomPlayer';
      bar.innerHTML = `
        <div class="rvp-hdr">
          <div class="rvp-badge">
            <span class="rvp-live-dot" id="rvLiveDot"></span>
            <span>RAINVIEWER 2H RADAR</span>
          </div>
          <span class="rvp-time-pill" id="rvTimeLabel">Loading 2h frames...</span>
          <div class="rvp-actions">
            <button type="button" class="rvp-btn" id="rvSpeedBtn" onclick="RainViewerPlayer.cycleSpeed()" title="Playback speed">1x</button>
            <button type="button" class="rvp-btn" id="rvSchemeBtn" onclick="RainViewerPlayer.cycleScheme()" title="RainViewer color palette">Blue</button>
            <button type="button" class="rvp-btn" onclick="if(window.IMDRadar) IMDRadar.fetchRainViewerMeta()" title="Refresh latest RainViewer frames"><i class="fas fa-sync-alt"></i></button>
            <button type="button" class="rvp-btn" onclick="RainViewerPlayer.setMinimized(true)" title="Collapse to compact pill">—</button>
          </div>
        </div>
        <div class="rvp-row">
          <button type="button" class="rvp-play-btn" id="rvPlayBtn" onclick="RainViewerPlayer.togglePlay()" title="Play / Pause 2-Hour Radar Animation">
            <i class="fas fa-play" id="rvPlayIcon"></i>
          </button>
          <button type="button" class="rvp-btn" onclick="RainViewerPlayer.step(-1)" title="Back 10 minutes">-10m</button>
          <div class="rvp-scrub-wrap" id="rvScrubWrap">
            <div class="rvp-scrub-track">
              <div class="rvp-scrub-fill" id="rvScrubFill"></div>
              <div class="rvp-scrub-ticks" id="rvScrubTicks"></div>
              <div class="rvp-scrub-thumb" id="rvScrubThumb"></div>
            </div>
          </div>
          <button type="button" class="rvp-btn" onclick="RainViewerPlayer.step(1)" title="Forward 10 minutes">+10m</button>
          <button type="button" class="rvp-btn active" id="rvLiveJumpBtn" onclick="RainViewerPlayer.jumpToLive()" title="Jump to Latest Live Frame">LIVE</button>
        </div>
        <div class="rvp-scale-ticks">
          <span>-2h</span><span>-1.5h</span><span>-1h</span><span>-30m</span><span>Now</span>
        </div>
      `;
      document.body.appendChild(bar);
      this.el = bar;

      const mini = document.createElement('div');
      mini.id = 'rvPlayerMiniPill';
      mini.innerHTML = `
        <span class="rvp-live-dot" id="rvMiniDot"></span>
        <span>📡 2h Radar</span>
        <span id="rvMiniTime" style="color:#38bdf8;">LIVE</span>
        <button type="button" class="rvp-btn" onclick="event.stopPropagation(); RainViewerPlayer.togglePlay()" title="Play / Pause" style="padding:2px 6px;"><i class="fas fa-play" id="rvMiniPlayIcon"></i></button>
        <button type="button" class="rvp-btn" onclick="event.stopPropagation(); RainViewerPlayer.setMinimized(false)" title="Expand 2h Player">⤢</button>
      `;
      mini.onclick = () => this.setMinimized(false);
      document.body.appendChild(mini);
      this.miniEl = mini;

      this.bindScrubber();
      this.bindDockAvoidance();
    },

    bindScrubber() {
      const wrap = document.getElementById('rvScrubWrap');
      if (!wrap) return;
      let dragging = false;
      const pick = (ev) => {
        if (!this.frames.length) return;
        const rect = wrap.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
        const idx = Math.round(ratio * (this.frames.length - 1));
        this.jumpTo(idx);
      };
      wrap.addEventListener('mousedown', (e) => { dragging = true; pick(e); });
      window.addEventListener('mousemove', (e) => { if (dragging) pick(e); });
      window.addEventListener('mouseup', () => { dragging = false; });
    },

    bindDockAvoidance() {
      const checkAvoid = () => {
        const cldOn = document.getElementById('wxCloudTimelineBar')?.classList.contains('open');
        const pfOn = document.getElementById('wxPointForecastDock')?.classList.contains('open');
        const stOn = document.getElementById('wxStationHistoryDock')?.classList.contains('open');
        const rtOn = document.getElementById('wxRoutePlannerDock')?.classList.contains('open');
        const shift = !!(cldOn || pfOn || stOn || rtOn);
        if (this.el) this.el.classList.toggle('shift-up', shift);
        if (this.miniEl) this.miniEl.classList.toggle('shift-up', shift);
      };
      if (typeof MutationObserver !== 'undefined') {
        const obs = new MutationObserver(checkAvoid);
        obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
      }
      window.addEventListener('resize', checkAvoid);
    },

    onMetaUpdated(frames) {
      this.ensureDOM();
      const wasAtEnd = !this.frames.length || this.currentIdx >= this.frames.length - 1;
      this.frames = Array.isArray(frames) ? frames.slice() : [];
      if (!this.frames.length) return;

      if (wasAtEnd || this.currentIdx >= this.frames.length) {
        this.currentIdx = this.frames.length - 1;
      }

      const ticksEl = document.getElementById('rvScrubTicks');
      if (ticksEl) {
        const n = this.frames.length;
        ticksEl.innerHTML = this.frames.map((_, i) =>
          `<span class="rvp-scrub-tick" style="left:${(i / Math.max(1, n - 1)) * 100}%"></span>`
        ).join('');
      }

      // Update Sidebar Badge info if present
      const cntEl = document.getElementById('rvFrameCountInfo');
      if (cntEl) cntEl.textContent = `${this.frames.length} frames (2h past · 10m step)`;

      this.renderFrameUI();
      this.syncVisibility();
    },

    syncVisibility(forceVis) {
      this.ensureDOM();
      if (typeof forceVis === 'boolean') this.visible = forceVis;
      const mosaicOn = window.IMDRadar ? (window.IMDRadar.state.globalMosaicEnabled && window.IMDRadar.state.globalRadarActive) : true;
      const show = this.visible && mosaicOn && this.frames.length > 0;
      if (!show) {
        this.el.classList.remove('active');
        this.miniEl.classList.remove('active');
        return;
      }
      this.el.classList.toggle('active', !this.minimized);
      this.miniEl.classList.toggle('active', this.minimized);
    },

    setMinimized(min) {
      this.minimized = !!min;
      this.syncVisibility();
    },

    jumpTo(idx) {
      if (!this.frames.length) return;
      this.currentIdx = Math.max(0, Math.min(this.frames.length - 1, idx));
      const f = this.frames[this.currentIdx];
      if (window.IMDRadar && f) {
        window.IMDRadar.renderRadarFrameByPath(f.path);
        const nxt = this.frames[(this.currentIdx + 1) % this.frames.length];
        if (nxt) window.IMDRadar.prewarmRadarFrame(nxt.path);
      }
      this.renderFrameUI();
    },

    jumpToLive() {
      this.stopPlay();
      if (this.frames.length) this.jumpTo(this.frames.length - 1);
    },

    step(delta) {
      if (!this.frames.length) return;
      const next = (this.currentIdx + delta + this.frames.length) % this.frames.length;
      this.jumpTo(next);
    },

    togglePlay() {
      if (this.isPlaying) this.stopPlay();
      else this.startPlay();
    },

    startPlay() {
      if (!this.frames.length) return;
      if (this.minimized) this.setMinimized(false);
      this.isPlaying = true;
      // Prewarm all 13 past frames quietly for smooth looping
      if (window.IMDRadar) {
        this.frames.forEach(f => window.IMDRadar.prewarmRadarFrame(f.path));
      }
      const ms = Math.max(260, Math.round(720 / this.speed));
      this.playTimer = setInterval(() => {
        if (this.currentIdx >= this.frames.length - 1) this.jumpTo(0);
        else this.jumpTo(this.currentIdx + 1);
      }, ms);
      this.updatePlayIcons();
    },

    stopPlay() {
      this.isPlaying = false;
      if (this.playTimer) {
        clearInterval(this.playTimer);
        this.playTimer = null;
      }
      this.updatePlayIcons();
    },

    cycleSpeed() {
      const speeds = [0.5, 1, 2];
      const next = speeds[(speeds.indexOf(this.speed) + 1) % speeds.length];
      this.speed = next;
      const btn = document.getElementById('rvSpeedBtn');
      if (btn) btn.textContent = `${next}x`;
      if (this.isPlaying) { this.stopPlay(); this.startPlay(); }
    },

    cycleScheme() {
      const cur = window.IMDRadar?.state?.rvColorScheme || 2;
      const i = SCHEMES.findIndex(s => s.id === cur);
      const next = SCHEMES[(i + 1) % SCHEMES.length];
      const btn = document.getElementById('rvSchemeBtn');
      if (btn) {
        btn.textContent = next.label;
        btn.title = `Palette: ${next.name}`;
      }
      if (window.IMDRadar) window.IMDRadar.setRvColorScheme(next.id);
    },

    updatePlayIcons() {
      const cls = this.isPlaying ? 'fas fa-pause' : 'fas fa-play';
      const ic1 = document.getElementById('rvPlayIcon');
      const ic2 = document.getElementById('rvMiniPlayIcon');
      if (ic1) ic1.className = cls;
      if (ic2) ic2.className = cls;
    },

    renderFrameUI() {
      if (!this.frames.length) return;
      const f = this.frames[this.currentIdx];
      const latest = this.frames[this.frames.length - 1];
      const isLive = (this.currentIdx === this.frames.length - 1);
      const ratio = (this.currentIdx / Math.max(1, this.frames.length - 1)) * 100;

      const fill = document.getElementById('rvScrubFill');
      const thumb = document.getElementById('rvScrubThumb');
      if (fill) fill.style.width = `${ratio}%`;
      if (thumb) thumb.style.left = `${ratio}%`;

      const istStr = f?.time
        ? new Date(f.time * 1000).toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false
          }) + ' IST'
        : '--:-- IST';

      const diffMin = (f?.time && latest?.time) ? Math.round((latest.time - f.time) / 60) : 0;
      const offsetStr = isLive ? '● LIVE' : `-${diffMin}m`;

      const lbl = document.getElementById('rvTimeLabel');
      const dot = document.getElementById('rvLiveDot');
      const miniTime = document.getElementById('rvMiniTime');
      const miniDot = document.getElementById('rvMiniDot');
      const liveBtn = document.getElementById('rvLiveJumpBtn');

      if (lbl) lbl.textContent = `${istStr} (${offsetStr})`;
      if (dot) dot.classList.toggle('past', !isLive);
      if (miniTime) miniTime.textContent = isLive ? `● ${istStr}` : `${istStr} (-${diffMin}m)`;
      if (miniDot) miniDot.classList.toggle('past', !isLive);
      if (liveBtn) liveBtn.classList.toggle('active', isLive);
    }
  };

  function autoBoot() {
    if (window.IMDRadar) {
      const f = window.IMDRadar.getPastFrames?.() || [];
      if (f.length) RainViewerPlayer.onMetaUpdated(f);
      else RainViewerPlayer.ensureDOM();
    } else {
      setTimeout(autoBoot, 400);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoBoot);
  else autoBoot();

  window.RainViewerPlayer = RainViewerPlayer;
})(window, document);
