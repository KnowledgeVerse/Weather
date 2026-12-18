/**
 * js/interactiveDateTimePicker.js
 * WeatherX Interactive Visual Calendar & Analog/Digital Clock Picker
 * Syncs with #pbCustomDateInput, #pbStartTimeInput, #pbEndTimeInput & StrikePlayback
 */
(function (global) {
  'use strict';

  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatDateStr(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function parse24Time(str, fallbackH, fallbackM) {
    if (!str || !str.includes(':')) return { h: fallbackH, m: fallbackM };
    const [hh, mm] = str.split(':').map(v => parseInt(v, 10));
    if (isNaN(hh) || isNaN(mm)) return { h: fallbackH, m: fallbackM };
    return { h: Math.max(0, Math.min(23, hh)), m: Math.max(0, Math.min(59, mm)) };
  }

  function to12Hour(h24) {
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    let h12 = h24 % 12;
    if (h12 === 0) h12 = 12;
    return { h12, ampm };
  }

  function to24Hour(h12, ampm) {
    let h = parseInt(h12, 10) % 12;
    if (ampm === 'PM') h += 12;
    return h;
  }

  const Picker = {
    initialized: false,
    isOpen: false,
    viewYear: new Date().getFullYear(),
    viewMonth: new Date().getMonth(),
    selectedDate: formatDateStr(new Date()),
    fromTime: { h: 6, m: 0 },
    toTime: { h: new Date().getHours(), m: new Date().getMinutes() },
    activeTarget: 'from', // 'from' | 'to'
    dialMode: 'hour',     // 'hour' | 'minute'
    availableDates: {},   // { '2026-12-07': 460, ... }
    isDraggingDial: false,
    initCycleMode: false,
    initCallback: null,

    ensureDOM() {
      if (this.initialized && document.getElementById('wxDateTimeModal')) return;
      this.initialized = true;

      const modal = document.createElement('div');
      modal.id = 'wxDateTimeModal';
      modal.innerHTML = `
        <div class="wxdtp-shell" role="dialog" aria-modal="true" aria-label="Select Date and Time">
          <div class="wxdtp-topbar">
            <div class="wxdtp-title">
              <i class="fas fa-calendar-alt"></i>
              <span>Historical Date &amp; Time Picker</span>
            </div>
            <button type="button" class="wxdtp-close-x" id="wxdtpCloseBtn" title="Close">
              <i class="fas fa-times"></i>
            </button>
          </div>

          <div class="wxdtp-grid">
            <!-- Left: Select Date -->
            <div class="wxdtp-card">
              <div class="wxdtp-card-head">
                <div class="wxdtp-card-title">
                  <i class="fas fa-calendar-day"></i> Select Date
                </div>
                <button type="button" class="wxdtp-pill-btn" id="wxdtpJumpTodayBtn">Today</button>
              </div>

              <div class="wxdtp-cal-nav">
                <button type="button" class="wxdtp-nav-btn" id="wxdtpPrevMonth" title="Previous Month">
                  <i class="fas fa-chevron-left"></i>
                </button>
                <div class="wxdtp-month-label" id="wxdtpMonthLabel">December, 2026</div>
                <button type="button" class="wxdtp-nav-btn" id="wxdtpNextMonth" title="Next Month">
                  <i class="fas fa-chevron-right"></i>
                </button>
              </div>

              <div class="wxdtp-weekdays">
                ${WEEKDAYS.map(w => `<div>${w}</div>`).join('')}
              </div>
              <div class="wxdtp-days" id="wxdtpDaysGrid"></div>

              <div class="wxdtp-legend">
                <span><span class="wxdtp-dot-sample"></span>Archive data available</span>
                <span id="wxdtpAvailCount" style="color:#10b981; font-weight:600;"></span>
              </div>
            </div>

            <!-- Right: Set Time -->
            <div class="wxdtp-card">
              <div class="wxdtp-card-head">
                <div class="wxdtp-card-title">
                  <i class="fas fa-clock"></i> Set Time
                </div>
                <div class="wxdtp-dial-mode">
                  <button type="button" class="wxdtp-mode-btn active" id="wxdtpModeHour">Hour</button>
                  <button type="button" class="wxdtp-mode-btn" id="wxdtpModeMin">Min</button>
                </div>
              </div>

              <div class="wxdtp-target-tabs">
                <button type="button" class="wxdtp-target-tab active" id="wxdtpTabFrom">From: 06:00 AM</button>
                <button type="button" class="wxdtp-target-tab" id="wxdtpTabTo">To: Now</button>
              </div>

              <div class="wxdtp-clock-wrap">
                <svg class="wxdtp-clock-svg" id="wxdtpClockSvg" viewBox="0 0 200 200"></svg>
              </div>

              <div class="wxdtp-time-selects">
                <select class="wxdtp-select" id="wxdtpSelHour" aria-label="Hour"></select>
                <select class="wxdtp-select" id="wxdtpSelMin" aria-label="Minute"></select>
                <select class="wxdtp-select" id="wxdtpSelAmPm" aria-label="AM or PM">
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>

              <div class="wxdtp-presets">
                <button type="button" class="wxdtp-preset-btn" data-win="1h">1h</button>
                <button type="button" class="wxdtp-preset-btn" data-win="3h">3h</button>
                <button type="button" class="wxdtp-preset-btn" data-win="6h">6h</button>
                <button type="button" class="wxdtp-preset-btn" data-win="12h">12h</button>
                <button type="button" class="wxdtp-preset-btn" data-win="24h">24h (Full Day)</button>
                <button type="button" class="wxdtp-preset-btn" data-win="now" style="color:#38bdf8;">Now</button>
              </div>
            </div>
          </div>

          <div class="wxdtp-footer">
            <div class="wxdtp-summary" id="wxdtpSummaryBox">
              <i class="fas fa-bolt" style="color:#f59e0b;"></i> Window: <b id="wxdtpSummaryText">--</b>
            </div>
            <div class="wxdtp-actions">
              <button type="button" class="wxdtp-btn-cancel" id="wxdtpCancelBtn">Cancel</button>
              <button type="button" class="wxdtp-btn-apply" id="wxdtpApplyBtn">
                <i class="fas fa-play"></i> Apply &amp; Fetch Strikes
              </button>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      this.populateDropdowns();
      this.bindEvents();
    },

    populateDropdowns() {
      const selH = document.getElementById('wxdtpSelHour');
      const selM = document.getElementById('wxdtpSelMin');
      if (selH) {
        selH.innerHTML = Array.from({ length: 12 }, (_, i) => {
          const val = i === 0 ? 12 : i;
          return `<option value="${val}">${pad2(val)}</option>`;
        }).join('');
      }
      if (selM) {
        selM.innerHTML = Array.from({ length: 60 }, (_, i) => {
          return `<option value="${i}">${pad2(i)}</option>`;
        }).join('');
      }
    },

    bindEvents() {
      const modal = document.getElementById('wxDateTimeModal');
      modal.addEventListener('click', (e) => {
        if (e.target === modal) this.close();
      });

      document.getElementById('wxdtpCloseBtn').onclick = () => this.close();
      document.getElementById('wxdtpCancelBtn').onclick = () => this.close();
      document.getElementById('wxdtpApplyBtn').onclick = () => this.apply();

      document.getElementById('wxdtpPrevMonth').onclick = () => {
        this.viewMonth--;
        if (this.viewMonth < 0) { this.viewMonth = 11; this.viewYear--; }
        this.renderCalendar();
      };

      document.getElementById('wxdtpNextMonth').onclick = () => {
        this.viewMonth++;
        if (this.viewMonth > 11) { this.viewMonth = 0; this.viewYear++; }
        this.renderCalendar();
      };

      document.getElementById('wxdtpJumpTodayBtn').onclick = () => {
        const now = new Date();
        this.selectedDate = formatDateStr(now);
        this.viewYear = now.getFullYear();
        this.viewMonth = now.getMonth();
        this.renderCalendar();
        this.updateSummary();
      };

      document.getElementById('wxdtpTabFrom').onclick = () => {
        this.activeTarget = 'from';
        this.renderTimeControls();
      };
      document.getElementById('wxdtpTabTo').onclick = () => {
        this.activeTarget = 'to';
        this.renderTimeControls();
      };

      document.getElementById('wxdtpModeHour').onclick = () => {
        this.dialMode = 'hour';
        this.renderClock();
        this.updateDialModeButtons();
      };
      document.getElementById('wxdtpModeMin').onclick = () => {
        this.dialMode = 'minute';
        this.renderClock();
        this.updateDialModeButtons();
      };

      const onSelectChange = () => {
        const h12 = parseInt(document.getElementById('wxdtpSelHour').value, 10);
        const m = parseInt(document.getElementById('wxdtpSelMin').value, 10);
        const ampm = document.getElementById('wxdtpSelAmPm').value;
        const h24 = to24Hour(h12, ampm);
        const target = this.activeTarget === 'from' ? this.fromTime : this.toTime;
        target.h = h24;
        target.m = m;
        this.renderClock();
        this.updateTargetTabs();
        this.updateSummary();
      };

      document.getElementById('wxdtpSelHour').onchange = onSelectChange;
      document.getElementById('wxdtpSelMin').onchange = onSelectChange;
      document.getElementById('wxdtpSelAmPm').onchange = onSelectChange;

      modal.querySelectorAll('.wxdtp-preset-btn').forEach(btn => {
        btn.onclick = () => this.applyPreset(btn.getAttribute('data-win'));
      });

      // Interactive SVG Analog Clock pointer events
      const svg = document.getElementById('wxdtpClockSvg');
      const handleDialPointer = (clientX, clientY, autoAdvance) => {
        const rect = svg.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = clientX - cx;
        const dy = clientY - cy;
        let angle = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
        if (angle < 0) angle += 360;

        const target = this.activeTarget === 'from' ? this.fromTime : this.toTime;
        const { ampm } = to12Hour(target.h);

        if (this.dialMode === 'hour') {
          let h12 = Math.round(angle / 30) % 12;
          if (h12 === 0) h12 = 12;
          target.h = to24Hour(h12, ampm);
          if (autoAdvance) {
            this.dialMode = 'minute';
            this.updateDialModeButtons();
          }
        } else {
          let m = Math.round(angle / 6) % 60;
          target.m = m;
        }
        this.renderTimeControls();
      };

      svg.addEventListener('mousedown', (e) => {
        this.isDraggingDial = true;
        handleDialPointer(e.clientX, e.clientY, false);
      });
      window.addEventListener('mousemove', (e) => {
        if (this.isDraggingDial && this.isOpen) {
          handleDialPointer(e.clientX, e.clientY, false);
        }
      });
      window.addEventListener('mouseup', (e) => {
        if (this.isDraggingDial && this.isOpen) {
          this.isDraggingDial = false;
          handleDialPointer(e.clientX, e.clientY, true);
        }
      });
      svg.addEventListener('touchstart', (e) => {
        if (e.touches[0]) {
          this.isDraggingDial = true;
          handleDialPointer(e.touches[0].clientX, e.touches[0].clientY, false);
        }
      }, { passive: true });
      svg.addEventListener('touchmove', (e) => {
        if (this.isDraggingDial && this.isOpen && e.touches[0]) {
          handleDialPointer(e.touches[0].clientX, e.touches[0].clientY, false);
        }
      }, { passive: true });
      svg.addEventListener('touchend', () => {
        if (this.isDraggingDial && this.isOpen) {
          this.isDraggingDial = false;
          if (this.dialMode === 'hour') {
            this.dialMode = 'minute';
            this.updateDialModeButtons();
            this.renderClock();
          }
        }
      });
    },

    async loadAvailableDates() {
      try {
        const res = await fetch(`api/records.php?action=available_dates&_cb=${Date.now()}`);
        if (!res.ok) return;
        const data = await res.json();
        const map = {};
        if (data && Array.isArray(data.dates)) {
          data.dates.forEach(item => {
            if (item.date) map[item.date] = item.count || 1;
          });
        }
        this.availableDates = map;
        const availEl = document.getElementById('wxdtpAvailCount');
        const totalDays = Object.keys(map).length;
        if (availEl) availEl.textContent = totalDays > 0 ? `${totalDays} day(s) archived` : '';
        if (this.isOpen) this.renderCalendar();
      } catch (e) {
        // silent fallback
      }
    },

    open(targetFocus = 'from') {
      this.ensureDOM();
      this.initCycleMode = false;
      this.initCallback = null;

      const tEl = document.querySelector('#wxDateTimeModal .wxdtp-title span');
      const aBtn = document.getElementById('wxdtpApplyBtn');
      const tabTo = document.getElementById('wxdtpTabTo');
      if (tEl) tEl.textContent = 'Historical Date & Time Picker';
      if (aBtn) aBtn.innerHTML = '<i class="fas fa-play"></i> Apply &amp; Fetch Strikes';
      if (tabTo) tabTo.style.display = '';

      // Sync initial values from #pbCustomDateInput, #pbStartTimeInput, #pbEndTimeInput
      const inpDate = document.getElementById('pbCustomDateInput');
      const inpStart = document.getElementById('pbStartTimeInput');
      const inpEnd = document.getElementById('pbEndTimeInput');
      const now = new Date();

      this.selectedDate = (inpDate && inpDate.value) ? inpDate.value : formatDateStr(now);
      const parsedDate = new Date(this.selectedDate + 'T00:00:00');
      if (!isNaN(parsedDate.getTime())) {
        this.viewYear = parsedDate.getFullYear();
        this.viewMonth = parsedDate.getMonth();
      }

      const defaultFromH = Math.max(0, now.getHours() - 6);
      this.fromTime = parse24Time(inpStart ? inpStart.value : '', defaultFromH, now.getMinutes());
      this.toTime = parse24Time(inpEnd ? inpEnd.value : '', now.getHours(), now.getMinutes());

      this.activeTarget = (targetFocus === 'to') ? 'to' : 'from';
      this.dialMode = 'hour';

      this.renderCalendar();
      this.renderTimeControls();
      this.updateDialModeButtons();
      this.loadAvailableDates();

      const modal = document.getElementById('wxDateTimeModal');
      modal.style.display = 'flex';
      requestAnimationFrame(() => modal.classList.add('open'));
      this.isOpen = true;
    },

    openForInitCycle({ dateStr, hourUtc, onApply } = {}) {
      this.ensureDOM();
      this.initCycleMode = true;
      this.initCallback = onApply || null;

      const tEl = document.querySelector('#wxDateTimeModal .wxdtp-title span');
      const aBtn = document.getElementById('wxdtpApplyBtn');
      const tabTo = document.getElementById('wxdtpTabTo');
      if (tEl) tEl.textContent = 'WeatherLab Init Run Date & Time (UTC)';
      if (aBtn) aBtn.innerHTML = '<i class="fas fa-check"></i> Apply &amp; Load Init Cycle';
      if (tabTo) tabTo.style.display = 'none';

      const now = new Date();
      this.selectedDate = dateStr || formatDateStr(now);
      const parsedDate = new Date(this.selectedDate + 'T00:00:00');
      if (!isNaN(parsedDate.getTime())) {
        this.viewYear = parsedDate.getFullYear();
        this.viewMonth = parsedDate.getMonth();
      }
      const h = (typeof hourUtc === 'number' && !isNaN(hourUtc)) ? Math.max(0, Math.min(23, hourUtc)) : 0;
      this.fromTime = { h, m: 0 };
      this.toTime = { h, m: 0 };
      this.activeTarget = 'from';
      this.dialMode = 'hour';

      // Populate last 10 days as available NWP cycles
      const map = {};
      for (let i = 0; i < 10; i++) {
        const d = new Date(now.getTime() - i * 86400000);
        map[formatDateStr(d)] = 4;
      }
      this.availableDates = map;
      const availEl = document.getElementById('wxdtpAvailCount');
      if (availEl) availEl.textContent = '00Z · 06Z · 12Z · 18Z runs available';

      this.renderCalendar();
      this.renderTimeControls();
      this.updateDialModeButtons();

      const modal = document.getElementById('wxDateTimeModal');
      modal.style.display = 'flex';
      requestAnimationFrame(() => modal.classList.add('open'));
      this.isOpen = true;
    },

    close() {
      const modal = document.getElementById('wxDateTimeModal');
      if (!modal) return;
      modal.classList.remove('open');
      this.isOpen = false;
      setTimeout(() => {
        if (!this.isOpen) modal.style.display = 'none';
      }, 220);
    },

    applyPreset(win) {
      if (this.initCycleMode) {
        const nowUtc = new Date();
        if (win === 'now') {
          this.selectedDate = nowUtc.toISOString().slice(0, 10);
          const syn = Math.floor(nowUtc.getUTCHours() / 6) * 6;
          this.fromTime = { h: syn, m: 0 };
        } else {
          // Map 1h/3h/6h/12h/24h preset buttons cleanly to 00Z / 06Z / 12Z / 18Z synoptic cycles in Init mode
          const cycMap = { '1h': 0, '3h': 6, '6h': 12, '12h': 18, '24h': 0 };
          this.fromTime = { h: cycMap[win] ?? 0, m: 0 };
        }
        this.renderCalendar();
        this.renderTimeControls();
        return;
      }

      const now = new Date();
      const todayStr = formatDateStr(now);
      if (win === '24h') {
        this.fromTime = { h: 0, m: 0 };
        this.toTime = { h: 23, m: 59 };
      } else if (win === 'now') {
        this.selectedDate = todayStr;
        this.viewYear = now.getFullYear();
        this.viewMonth = now.getMonth();
        this.toTime = { h: now.getHours(), m: now.getMinutes() };
        this.renderCalendar();
      } else {
        const hours = parseInt(win, 10) || 6;
        const end = new Date();
        const start = new Date(end.getTime() - hours * 3600000);
        this.selectedDate = formatDateStr(end);
        this.viewYear = end.getFullYear();
        this.viewMonth = end.getMonth();
        this.fromTime = (formatDateStr(start) === todayStr)
          ? { h: start.getHours(), m: start.getMinutes() }
          : { h: 0, m: 0 };
        this.toTime = { h: end.getHours(), m: end.getMinutes() };
        this.renderCalendar();
      }
      this.renderTimeControls();
    },

    updateDialModeButtons() {
      const btnH = document.getElementById('wxdtpModeHour');
      const btnM = document.getElementById('wxdtpModeMin');
      if (btnH) btnH.classList.toggle('active', this.dialMode === 'hour');
      if (btnM) btnM.classList.toggle('active', this.dialMode === 'minute');
    },

    updateTargetTabs() {
      const f12 = to12Hour(this.fromTime.h);
      const t12 = to12Hour(this.toTime.h);
      const tabFrom = document.getElementById('wxdtpTabFrom');
      const tabTo = document.getElementById('wxdtpTabTo');
      if (tabFrom) {
        tabFrom.textContent = `From: ${pad2(f12.h12)}:${pad2(this.fromTime.m)} ${f12.ampm}`;
        tabFrom.classList.toggle('active', this.activeTarget === 'from');
      }
      if (tabTo) {
        tabTo.textContent = `To: ${pad2(t12.h12)}:${pad2(this.toTime.m)} ${t12.ampm}`;
        tabTo.classList.toggle('active', this.activeTarget === 'to');
      }
    },

    updateSummary() {
      const el = document.getElementById('wxdtpSummaryText');
      if (!el) return;
      if (this.initCycleMode) {
        el.textContent = `${this.selectedDate} · ${pad2(this.fromTime.h)}:00 UTC Model Cycle`;
        return;
      }
      const fromStr = `${pad2(this.fromTime.h)}:${pad2(this.fromTime.m)}`;
      const toStr = `${pad2(this.toTime.h)}:${pad2(this.toTime.m)}`;
      el.textContent = `${this.selectedDate} · ${fromStr} → ${toStr} IST`;
    },

    renderCalendar() {
      const lbl = document.getElementById('wxdtpMonthLabel');
      const grid = document.getElementById('wxdtpDaysGrid');
      if (!lbl || !grid) return;

      lbl.textContent = `${MONTHS[this.viewMonth]}, ${this.viewYear}`;
      const firstDay = new Date(this.viewYear, this.viewMonth, 1).getDay();
      const daysInMonth = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();
      const prevDays = new Date(this.viewYear, this.viewMonth, 0).getDate();
      const todayStr = formatDateStr(new Date());

      let html = '';
      for (let i = firstDay - 1; i >= 0; i--) {
        html += `<button type="button" class="wxdtp-day other-month" disabled>${pad2(prevDays - i)}</button>`;
      }
      for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${this.viewYear}-${pad2(this.viewMonth + 1)}-${pad2(d)}`;
        const isSel = dateStr === this.selectedDate;
        const isToday = dateStr === todayStr;
        const count = this.availableDates[dateStr] || 0;
        const classes = ['wxdtp-day'];
        if (isSel) classes.push('selected');
        if (isToday) classes.push('today');
        if (count > 0) classes.push('has-data');
        const title = count > 0 ? `${dateStr} (${count} strikes archived)` : dateStr;
        html += `<button type="button" class="${classes.join(' ')}" data-date="${dateStr}" title="${title}">${pad2(d)}</button>`;
      }
      const totalCells = firstDay + daysInMonth;
      const trailing = (7 - (totalCells % 7)) % 7;
      for (let t = 1; t <= trailing; t++) {
        html += `<button type="button" class="wxdtp-day other-month" disabled>${pad2(t)}</button>`;
      }

      grid.innerHTML = html;
      grid.querySelectorAll('.wxdtp-day[data-date]').forEach(btn => {
        btn.onclick = () => {
          this.selectedDate = btn.getAttribute('data-date');
          this.renderCalendar();
          this.updateSummary();
        };
      });
    },

    renderTimeControls() {
      const target = this.activeTarget === 'from' ? this.fromTime : this.toTime;
      const { h12, ampm } = to12Hour(target.h);
      const selH = document.getElementById('wxdtpSelHour');
      const selM = document.getElementById('wxdtpSelMin');
      const selA = document.getElementById('wxdtpSelAmPm');
      if (selH) selH.value = String(h12);
      if (selM) selM.value = String(target.m);
      if (selA) selA.value = ampm;

      this.updateTargetTabs();
      this.renderClock();
      this.updateSummary();
    },

    renderClock() {
      const svg = document.getElementById('wxdtpClockSvg');
      if (!svg) return;

      const target = this.activeTarget === 'from' ? this.fromTime : this.toTime;
      const hAngle = ((target.h % 12) + target.m / 60) * 30;
      const mAngle = target.m * 6;

      let ticks = '';
      for (let i = 0; i < 60; i++) {
        const a = (i * 6 - 90) * (Math.PI / 180);
        const isMajor = i % 5 === 0;
        const r1 = isMajor ? 78 : 83;
        const r2 = 88;
        const x1 = 100 + r1 * Math.cos(a);
        const y1 = 100 + r1 * Math.sin(a);
        const x2 = 100 + r2 * Math.cos(a);
        const y2 = 100 + r2 * Math.sin(a);
        ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isMajor ? '#cbd5e1' : '#475569'}" stroke-width="${isMajor ? 2 : 1}" stroke-linecap="round"/>`;
      }

      let nums = '';
      for (let n = 1; n <= 12; n++) {
        const a = (n * 30 - 90) * (Math.PI / 180);
        const r = 64;
        const x = 100 + r * Math.cos(a);
        const y = 100 + r * Math.sin(a) + 3.5;
        const activeHour = ((target.h % 12) || 12) === n;
        nums += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${activeHour ? '#38bdf8' : '#94a3b8'}">${n}</text>`;
      }

      const hRad = (hAngle - 90) * (Math.PI / 180);
      const hx = 100 + 44 * Math.cos(hRad);
      const hy = 100 + 44 * Math.sin(hRad);

      const mRad = (mAngle - 90) * (Math.PI / 180);
      const mx = 100 + 68 * Math.cos(mRad);
      const my = 100 + 68 * Math.sin(mRad);

      const activeRingAngle = this.dialMode === 'hour' ? hRad : mRad;
      const ax = 100 + 64 * Math.cos(activeRingAngle);
      const ay = 100 + 64 * Math.sin(activeRingAngle);

      svg.innerHTML = `
        <circle cx="100" cy="100" r="95" fill="#0f172a" stroke="#334155" stroke-width="6"/>
        <circle cx="100" cy="100" r="91" fill="none" stroke="rgba(56,189,248,0.2)" stroke-width="1"/>
        ${ticks}
        ${nums}
        <circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="10" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" stroke-width="1.5"/>
        <line x1="100" y1="100" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="${this.dialMode === 'hour' ? '#38bdf8' : '#f8fafc'}" stroke-width="4" stroke-linecap="round"/>
        <line x1="100" y1="100" x2="${mx.toFixed(1)}" y2="${my.toFixed(1)}" stroke="${this.dialMode === 'minute' ? '#38bdf8' : '#94a3b8'}" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="100" cy="100" r="5" fill="#f59e0b" stroke="#0f172a" stroke-width="1.5"/>
      `;
    },

    apply() {
      if (this.initCycleMode) {
        const cb = this.initCallback;
        const selD = this.selectedDate;
        const hUtc = this.fromTime.h;
        this.close();
        if (typeof cb === 'function') cb({ dateStr: selD, hour: hUtc, min: 0 });
        return;
      }

      const inpDate = document.getElementById('pbCustomDateInput');
      const inpStart = document.getElementById('pbStartTimeInput');
      const inpEnd = document.getElementById('pbEndTimeInput');

      if (inpDate) inpDate.value = this.selectedDate;
      if (inpStart) inpStart.value = `${pad2(this.fromTime.h)}:${pad2(this.fromTime.m)}`;
      if (inpEnd) inpEnd.value = `${pad2(this.toTime.h)}:${pad2(this.toTime.m)}`;

      this.close();

      if (global.StrikePlayback) {
        if (typeof global.StrikePlayback.onDateOrTimeChange === 'function') {
          global.StrikePlayback.onDateOrTimeChange();
        }
        if (typeof global.StrikePlayback.fetchCustomDate === 'function') {
          global.StrikePlayback.fetchCustomDate();
        }
      }
    }
  };

  global.InteractiveDateTimePicker = Picker;
})(window);
