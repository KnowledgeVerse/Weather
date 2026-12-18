
const sidebarHTML = `
<style>
.flaticon-icon {
  width: 26px;
  height: 26px;
  transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
  filter: drop-shadow(0 2px 3px rgba(0,0,0,0.3));
}
.sidebar-link {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  margin: 4px 10px;
  border-radius: 12px;
  text-decoration: none;
  color: #fff;
  transition: all 0.3s ease;
  position: relative;
  z-index: 2;
  cursor: pointer !important;
  user-select: none;
  -webkit-user-select: none;
  -moz-user-select: none;
  -webkit-user-drag: none;
}
.sidebar-link span {
  cursor: pointer !important;
  user-select: none;
  -webkit-user-select: none;
}
.sidebar-group-header span {
  user-select: none;
  -webkit-user-select: none;
}
.active-glide-indicator {
  position: absolute;
  top: 0;
  left: 0;
  height: 42px;
  background: rgba(255, 255, 255, 0.1);
  border-left: 3px solid #38bdf8;
  border-radius: 8px;
  transition: transform 0.4s cubic-bezier(0.25, 1, 0.5, 1), height 0.4s cubic-bezier(0.25, 1, 0.5, 1), width 0.4s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.3s ease;
  z-index: 1;
  pointer-events: none;
  opacity: 0;
  box-shadow: 0 4px 12px rgba(56, 189, 248, 0.2);
}
.sidebar-link:hover {
  transform: translateX(8px) !important;
  background: transparent !important;
  border-color: transparent !important;
}
.sidebar-link.active {
  background: transparent !important;
  border-color: transparent !important;
}
.sidebar-menu {
  position: relative;
}
/* Aurora Background */
@keyframes gradientAurora {
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}
.app-sidebar.aurora-bg::before {
  content: '';
  position: absolute;
  top: 0; left: 0; right: 0; bottom: 0;
  background: linear-gradient(135deg, rgba(56,189,248,0.1), rgba(167,139,250,0.1), rgba(244,63,94,0.1));
  background-size: 400% 400%;
  animation: gradientAurora 15s ease infinite;
  z-index: -1;
  pointer-events: none;
  opacity: 0.8;
}
.sidebar-link:hover .flaticon-icon {
  transform: scale(1.15) translateY(-2px);
  filter: drop-shadow(0 6px 12px rgba(0,0,0,0.6));
}
.theme-flaticon {
  width: 20px;
  height: 20px;
  transition: transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
  vertical-align: middle;
}
button:hover .theme-flaticon, .lang-toggle-fancy:hover .theme-flaticon {
  transform: rotate(15deg) scale(1.25);
}

/* Accordion Groups */
.sidebar-group-header {
  font-size: 10px; color: #94a3b8; text-transform: uppercase; font-weight: 700; 
  margin: 10px 0 5px 15px; letter-spacing: 1px; opacity: 0.8;
  display: flex; justify-content: space-between; align-items: center; 
  cursor: pointer; padding-right: 15px; transition: opacity 0.3s;
  user-select: text !important;
  -webkit-user-select: text !important;
  -moz-user-select: text !important;
  -ms-user-select: text !important;
}
.sidebar-group-header:hover { opacity: 1; color: #fff; }
.sidebar-group-content {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows 0.3s cubic-bezier(0.25, 1, 0.5, 1);
}
.sidebar-group-content > div { overflow: hidden; }
.sidebar-group[data-expanded="false"] .sidebar-group-content { grid-template-rows: 0fr; }
.sidebar-group[data-expanded="false"] .toggle-icon { transform: rotate(-90deg); }
.toggle-icon { transition: transform 0.3s ease; }

/* Sidebar Core Positioning & Slide Mechanics */
.app-sidebar-overlay {
  display: none;
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  z-index: 10000 !important;
  opacity: 0;
  transition: opacity 0.3s ease;
}
.app-sidebar-overlay.active {
  display: block !important;
  opacity: 1 !important;
}

.app-sidebar {
  position: fixed !important;
  top: 0 !important;
  left: -285px !important;
  width: 280px;
  height: 100vh !important;
  z-index: 10001 !important;
  display: flex !important;
  flex-direction: column !important;
  box-shadow: 5px 0 25px rgba(0, 0, 0, 0.65);
  transition: left 0.4s cubic-bezier(0.25, 1, 0.5, 1), width 0.4s cubic-bezier(0.25, 1, 0.5, 1) !important;
  overflow-x: hidden;
}
.app-sidebar.active {
  left: 0 !important;
}
.app-sidebar.minified { width: 85px; }
.app-sidebar.minified .sidebar-link span,
.app-sidebar.minified .sidebar-group-header span,
.app-sidebar.minified .sidebar-group-header .toggle-icon,
.app-sidebar.minified .sidebar-footer span,
.app-sidebar.minified .sidebar-header div:nth-child(2),
.app-sidebar.minified .theme-switch__container,
.app-sidebar.minified .lang-toggle-fancy button,
.app-sidebar.minified #authSidebarState span,
.app-sidebar.minified .sidebar-menu hr {
  opacity: 0; pointer-events: none; display: none;
}
.app-sidebar.minified .sidebar-link { justify-content: center; margin: 4px 5px; }
.app-sidebar.minified .sidebar-header { justify-content: center; }
.app-sidebar.minified .sidebar-header img { margin-left: 0; }

/* Floating Tooltips */
.sidebar-link::after {
  content: '';
  position: absolute;
  left: 100%;
  margin-left: 10px;
  user-select: none;
  -webkit-user-select: none;
  background: rgba(15, 23, 42, 0.9);
  padding: 6px 12px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #fff;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.3s, transform 0.3s;
  transform: translateX(-10px);
  white-space: nowrap;
  box-shadow: 0 4px 12px rgba(0,0,0,0.5);
  border: 1px solid rgba(255,255,255,0.1);
  backdrop-filter: blur(5px);
}
.app-sidebar.minified .sidebar-link:hover::after {
  content: attr(aria-label);
  opacity: 1;
  transform: translateX(0);
}

/* Command Palette */
.cmd-palette-overlay {
  position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
  background: rgba(0,0,0,0.4); backdrop-filter: blur(8px);
  z-index: 10000; display: flex; justify-content: center; align-items: flex-start;
  padding-top: 10vh; animation: fadeIn 0.2s ease;
}
.cmd-palette-modal {
  width: 90%; max-width: 500px; background: rgba(30, 41, 59, 0.85);
  border-radius: 16px; border: 1px solid rgba(255,255,255,0.1);
  box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); overflow: hidden;
}
.cmd-palette-header {
  display: flex; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.1);
}
.cmd-palette-header input {
  flex: 1; background: transparent; border: none; padding: 20px 0;
  color: #fff; font-size: 16px; outline: none;
}
.cmd-palette-header input::placeholder { color: #64748b; }
.cmd-palette-body {
  max-height: 350px; overflow-y: auto; padding: 10px;
}
.cmd-item {
  display: flex; align-items: center; gap: 12px; padding: 12px 15px;
  color: #cbd5e1; cursor: pointer; border-radius: 8px; transition: all 0.2s;
  text-decoration: none;
}
.cmd-item:hover, .cmd-item.active {
  background: rgba(255,255,255,0.1); color: #fff;
}
.cmd-item img { width: 24px; height: 24px; }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
</style>
<div class="app-sidebar-overlay" id="appSidebarOverlay" onclick="toggleAppSidebar('close')"></div>
<div class="app-sidebar aurora-bg" id="appSidebar" style="background: rgba(20,20,30,0.75); backdrop-filter: blur(20px);">
  <div class="sidebar-header">
    <div style="display:flex; align-items:center; gap:10px;">
      <button class="sidebar-minify-btn" onclick="toggleMinifySidebar()" title="Toggle Sidebar Size" style="background:transparent; border:none; color:white; font-size:20px; cursor:pointer; margin-right:5px;">
        <i class="fas fa-bars"></i>
      </button>
      <img src="logo/logo.png" alt="IMD Logo" style="height:35px; border-radius:50%; box-shadow:0 0 10px rgba(0,0,0,0.5); transition: transform 0.5s ease; cursor: pointer;" onmouseover="this.style.transform='rotate(360deg) scale(1.1)'" onmouseout="this.style.transform='rotate(0deg) scale(1)'" onerror="this.src='https://img.icons8.com/fluency/48/partly-cloudy-day.png'">
      <div style="font-weight:700; font-size:15px; color:#fff; line-height:1.2;">
        Meteorological<br><span style="color:#38bdf8;">Centre Patna</span>
      </div>
    </div>
    <button class="sidebar-close-btn" onclick="toggleAppSidebar('close')" title="Close Sidebar" style="background:transparent; border:none; color:white; font-size:20px; cursor:pointer;">
      <i class="fas fa-times"></i>
    </button>
  </div>
  
  <div class="sidebar-menu" id="sidebarMenuContainer">
    <div id="activeGlideIndicator" class="active-glide-indicator"></div>
    
    <div class="sidebar-group" data-expanded="true">
        <div class="sidebar-group-header" style="cursor: default;">
            <span>⚡ Lightning Intelligence</span>
        </div>
        <div class="sidebar-group-content">
            <div>
                <!-- 1. Lightning Dashboard FIRST -->
                <a href="index.html" class="sidebar-link" data-link="lightning-records" aria-label="Lightning Dashboard">
                  <img src="https://cdn-icons-png.flaticon.com/128/9561/9561845.png" class="flaticon-icon" alt="Lightning Dashboard" onerror="this.src='https://img.icons8.com/fluency/48/lightning-bolt.png'">
                  <span style="font-weight: 600;">⚡ Lightning Dashboard</span>
                </a>

                <!-- 2. Live Bihar Map SECOND -->
                <a href="Bihar.html" class="sidebar-link" data-link="bihar-lightning" aria-label="Live Bihar Weather & Radar Map">
                  <img src="https://img.icons8.com/fluency/48/map.png" class="flaticon-icon" alt="Live Bihar Weather & Radar">
                  <span style="font-weight: 600;">🌾 Live Bihar Weather &amp; Radar</span>
                </a>

                <!-- 3. Live India Map THIRD with LIVE pulse badge -->
                <a href="India.html" class="sidebar-link" data-link="india-lightning" aria-label="Live India Weather & Radar Map">
                  <img src="https://img.icons8.com/fluency/48/india.png" class="flaticon-icon" alt="Live India Weather & Radar" onerror="this.src='https://cdn-icons-png.flaticon.com/128/2642/2642502.png'">
                  <span style="font-weight: 600;">🇮🇳 Live India Weather &amp; Radar</span>
                  <span style="display:inline-flex; align-items:center; gap:3px; font-size:9px; background:rgba(239,68,68,0.22); border:1px solid rgba(239,68,68,0.6); color:#ef4444; padding:1px 6px; border-radius:10px; font-weight:800; margin-left:auto; letter-spacing:0.5px;">
                    <span style="width:5px; height:5px; border-radius:50%; background:#ef4444; animation:blink 1.2s infinite;"></span>LIVE
                  </span>
                </a>

                <!-- 4. Doppler Radar & Satellite CTT FOURTH -->
                <a href="Bihar.html?radar=1" onclick="return window.openRadarFromSidebar();" class="sidebar-link" data-link="radar" aria-label="Doppler Radar & Satellite CTT">
                  <img src="https://img.icons8.com/fluency/48/radar.png" class="flaticon-icon" alt="Doppler Radar & CTT" onerror="this.src='https://cdn-icons-png.flaticon.com/128/4005/4005748.png'">
                  <span style="font-weight: 600;">📡 Doppler Radar &amp; CTT</span>
                </a>

                <!-- 5. NWP Numerical Model Forecast FIFTH -->
                <a href="India.html?model=1" onclick="return window.openModelForecastFromSidebar();" class="sidebar-link" data-link="model-forecast" aria-label="NWP Numerical Model Forecast">
                  <img src="https://img.icons8.com/fluency/48/wind.png" class="flaticon-icon" alt="Model Forecast" onerror="this.src='https://cdn-icons-png.flaticon.com/128/3222/3222800.png'">
                  <span style="font-weight: 600;">🌀 NWP Model Forecast</span>
                  <span style="display:inline-flex; align-items:center; font-size:9px; background:rgba(56,189,248,0.22); border:1px solid rgba(56,189,248,0.6); color:#38bdf8; padding:1px 5px; border-radius:10px; font-weight:700; margin-left:auto;">GFS</span>
                </a>
            </div>
        </div>
    </div>
  </div>
  
  <div class="sidebar-footer">
    <div style="border-top:1px solid rgba(255,255,255,0.1); margin-top:15px; padding-top:15px; display:flex; flex-direction:column; gap:12px;">
      
      <!-- Theme Palette Toggle -->
      <div style="position: relative; display: inline-block; width:100%;">
        <button onclick="document.getElementById('themeDropdownSidebar').classList.toggle('show-themes');" style="background:rgba(255,255,255,0.15); border:1px solid rgba(255,255,255,0.3); color:white; padding:8px 12px; border-radius:8px; cursor:pointer; font-weight:bold; transition:0.3s; display:flex; align-items:center; justify-content:space-between; width:100%;">
          <span style="display:flex; align-items:center; gap:8px;"><img src="https://cdn-icons-png.flaticon.com/128/1420/1420880.png" class="theme-flaticon" alt="Theme"> Themes</span>
          <i class="fas fa-chevron-down"></i>
        </button>
        <div id="themeDropdownSidebar" class="theme-dropdown" style="margin-top:8px; border-radius:12px; padding:10px; background:rgba(0,0,0,0.5); backdrop-filter:blur(10px);">
          <button onclick="changeTheme('theme-aurora')" style="background: linear-gradient(135deg, #0f172a, #1e293b); border:1px solid rgba(255,255,255,0.2); padding:8px; border-radius:8px; cursor:pointer; font-weight:bold; color:white; width:100%; margin-bottom:5px;">Aurora Orbs</button>
          <button onclick="changeTheme('theme-blue')" style="background: linear-gradient(-45deg, #87ceeb, #00bfff); border:none; padding:8px; border-radius:8px; cursor:pointer; font-weight:bold; color:white; width:100%; margin-bottom:5px;">Blue Sky</button>
          <button onclick="changeTheme('theme-dark')" style="background: linear-gradient(-45deg, #232526, #414345); border:none; padding:8px; border-radius:8px; cursor:pointer; font-weight:bold; color:white; width:100%;">Midnight</button>
        </div>
      </div>

      <!-- Custom Dark Mode Switch -->
      <div style="display:flex; justify-content:center; align-items:center; margin-top:5px; margin-bottom:5px;">
        <label class="theme-switch" title="Toggle Dark Mode">
          <input type="checkbox" class="theme-switch__checkbox" id="darkModeCheckboxSidebar" onchange="toggleDarkModeSidebar()">
          <div class="theme-switch__container">
            <div class="theme-switch__clouds"></div>
            <div class="theme-switch__stars-container">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 55" fill="none">
                <path fill-rule="evenodd" clip-rule="evenodd" d="M135.831 3.00688C135.055 3.85027 134.111 4.29946 133 4.35447C134.111 4.40947 135.055 4.85867 135.831 5.71123C136.607 6.55462 136.996 7.56303 136.996 8.72727C136.996 7.95722 137.172 7.25134 137.525 6.59129C137.886 5.93124 138.372 5.39954 138.98 5.00535C139.598 4.60199 140.268 4.39114 141 4.35447C139.88 4.2903 138.936 3.85027 138.16 3.00688C137.384 2.16348 136.996 1.16425 136.996 0C136.996 1.16425 136.607 2.16348 135.831 3.00688ZM31 23.3545C32.1114 23.2995 33.0551 22.8503 33.8313 22.0069C34.6075 21.1635 34.9956 20.1642 34.9956 19C34.9956 20.1642 35.3837 21.1635 36.1599 22.0069C36.9361 22.8503 37.8798 23.2903 39 23.3545C38.2679 23.3911 37.5976 23.602 36.9802 24.0053C36.3716 24.3995 35.8864 24.9312 35.5248 25.5913C35.172 26.2513 34.9956 26.9572 34.9956 27.7273C34.9956 26.563 34.6075 25.5546 33.8313 24.7112C33.0551 23.8587 32.1114 23.4095 31 23.3545ZM0 36.3545C1.11136 36.2995 2.05513 35.8503 2.83131 35.0069C3.6075 34.1635 3.99559 33.1642 3.99559 32C3.99559 33.1642 4.38368 34.1635 5.15987 35.0069C5.93605 35.8503 6.87982 36.2903 8 36.3545C7.26792 36.3911 6.59757 36.602 5.98015 37.0053C5.37155 37.3995 4.88644 37.9312 4.52481 38.5913C4.172 39.2513 3.99559 39.9572 3.99559 40.7273C3.99559 39.563 3.6075 38.5546 2.83131 37.7112C2.05513 36.8587 1.11136 36.4095 0 36.3545ZM56.8313 24.0069C56.0551 24.8503 55.1114 25.2995 54 25.3545C55.1114 25.4095 56.0551 25.8587 56.8313 26.7112C57.6075 27.5546 57.9956 28.563 57.9956 29.7273C57.9956 28.9572 58.172 28.2513 58.5248 27.5913C58.8864 26.9312 59.3716 26.3995 59.9802 26.0053C60.5976 25.602 61.2679 25.3911 62 25.3545C60.8798 25.2903 59.9361 24.8503 59.1599 24.0069C58.3837 23.1635 57.9956 22.1642 57.9956 21C57.9956 22.1642 57.6075 23.1635 56.8313 24.0069ZM81 25.3545C82.1114 25.2995 83.0551 24.8503 83.8313 24.0069C84.6075 23.1635 84.9956 22.1642 84.9956 21C84.9956 22.1642 85.3837 23.1635 86.1599 24.0069C86.9361 24.8503 87.8798 25.2903 89 25.3545C88.2679 25.3911 87.5976 25.602 86.9802 26.0053C86.3716 26.3995 85.8864 26.9312 85.5248 27.5913C85.172 28.2513 84.9956 28.9572 84.9956 29.7273C84.9956 28.563 84.6075 27.5546 83.8313 26.7112C83.0551 25.8587 82.1114 25.4095 81 25.3545ZM136 36.3545C137.111 36.2995 138.055 35.8503 138.831 35.0069C139.607 34.1635 139.996 33.1642 139.996 32C139.996 33.1642 140.384 34.1635 141.16 35.0069C141.936 35.8503 142.88 36.2903 144 36.3545C143.268 36.3911 142.598 36.602 141.98 37.0053C141.372 37.3995 140.886 37.9312 140.525 38.5913C140.172 39.2513 139.996 39.9572 139.996 40.7273C139.996 39.563 139.607 38.5546 138.831 37.7112C138.055 36.8587 137.111 36.4095 136 36.3545ZM101.831 49.0069C101.055 49.8503 100.111 50.2995 99 50.3545C100.111 50.4095 101.055 50.8587 101.831 51.7112C102.607 52.5546 102.996 53.563 102.996 54.7273C102.996 53.9572 103.172 53.2513 103.525 52.5913C103.886 51.9312 104.372 51.3995 104.98 51.0053C105.598 50.602 106.268 50.3911 107 50.3545C105.88 50.2903 104.936 49.8503 104.16 49.0069C103.384 48.1635 102.996 47.1642 102.996 46C102.996 47.1642 102.607 48.1635 101.831 49.0069Z" fill="currentColor"></path>
              </svg>
            </div>
            <div class="theme-switch__circle-container">
              <div class="theme-switch__sun-moon-container">
                <div class="theme-switch__moon">
                  <div class="theme-switch__spot"></div>
                  <div class="theme-switch__spot"></div>
                  <div class="theme-switch__spot"></div>
                </div>
              </div>
            </div>
          </div>
        </label>
      </div>

      <!-- Interactive Language Toggle -->
      <div style="display: flex; align-items: center; gap: 10px; width: 100%;">
        <img src="https://img.icons8.com/fluency/48/language.png" class="theme-flaticon" alt="Language" title="Language Toggle">
        <div class="lang-toggle-fancy" style="display: flex; flex:1; background: rgba(0,0,0,0.4); border-radius: 30px; padding: 4px; position: relative; box-shadow: inset 0 2px 4px rgba(0,0,0,0.2); border: 1px solid rgba(255,255,255,0.2);">
            <div id="langIndicatorSidebar" style="position: absolute; top:4px; bottom:4px; left:4px; width:calc(50% - 4px); background:#fff; border-radius: 20px; z-index:1; transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1); box-shadow: 0 2px 5px rgba(0,0,0,0.15);"></div>
            <button id="langBtnEnSidebar" onclick="switchLanguage('en'); updateSidebarLang('en')" style="flex:1; border:none; background:transparent; padding: 6px 0; border-radius: 20px; font-size: 13px; font-weight:800; color: #333; cursor:pointer; position:relative; z-index:2; transition: color 0.3s;">EN</button>
            <button id="langBtnHiSidebar" onclick="switchLanguage('hi'); updateSidebarLang('hi')" style="flex:1; border:none; background:transparent; padding: 6px 0; border-radius: 20px; font-size: 13px; font-weight:800; color: #fff; cursor:pointer; position:relative; z-index:2; transition: color 0.3s;">हिन्दी</button>
        </div>
      </div>

      <!-- Login / Auth State -->
      <div id="authSidebarState" style="width:100%;">
          <button onclick="showGlobalLogin()" style="width:100%; background:linear-gradient(135deg, #10B981, #059669); color:white; border:none; padding: 10px 14px; border-radius: 8px; cursor:pointer; font-weight:bold; transition:all 0.3s; display:flex; align-items:center; justify-content:center; gap:6px; box-shadow: 0 2px 10px rgba(16,185,129,0.4); border:1px solid rgba(255,255,255,0.2);" onmouseover="this.style.transform='scale(1.02)'" onmouseout="this.style.transform='scale(1)'">
          <img src="https://img.icons8.com/fluency/48/admin-settings-male.png" class="theme-flaticon" alt="Login"> Login
          </button>
      </div>
    </div>
  </div>
</div>

<!-- Command Palette Modal -->
<div id="commandPaletteOverlay" class="cmd-palette-overlay" style="display:none;" onclick="toggleCommandPalette()">
  <div class="cmd-palette-modal" onclick="event.stopPropagation()">
    <div class="cmd-palette-header">
      <i class="fas fa-search" style="color:#94a3b8; margin: 0 15px;"></i>
      <input type="text" id="cmdPaletteInput" placeholder="Search commands or pages... (Ctrl+K)" autocomplete="off">
    </div>
    <div class="cmd-palette-body" id="cmdPaletteList">
       <!-- dynamically populated -->
    </div>
  </div>
</div>

<!-- Profile Card Modal -->
<div id="profileCardOverlay" class="cmd-palette-overlay" style="display:none;" onclick="toggleProfileCard()">
  <div class="cmd-palette-modal" style="max-width: 350px; padding: 25px; text-align: center; background: rgba(15, 23, 42, 0.7); backdrop-filter: blur(25px); border: 1px solid rgba(255,255,255,0.15);" onclick="event.stopPropagation()">
    <div style="position: relative; display: inline-block;">
        <img src="https://img.icons8.com/fluency/96/user-shield.png" style="width: 80px; height: 80px; margin-bottom: 15px; filter: drop-shadow(0 4px 10px rgba(0,0,0,0.5));" alt="Profile">
        <span style="position:absolute; bottom:20px; right:0px; width:14px; height:14px; background-color:#10B981; border-radius:50%; border:2.5px solid #0f172a; box-shadow:0 0 8px rgba(16,185,129,0.8);" title="Online"></span>
    </div>
    <h2 id="profileCardName" style="color: white; margin: 0 0 5px 0; font-size: 22px;">User Name</h2>
    <p style="color: #38bdf8; font-weight: bold; font-size: 13px; margin: 0 0 20px 0; letter-spacing: 1px;">ADMINISTRATOR</p>
    
    <div style="background: rgba(0,0,0,0.4); border-radius: 12px; padding: 15px; margin-bottom: 25px; text-align: left; border: 1px solid rgba(255,255,255,0.05);">
      <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
        <span style="color: #94a3b8; font-size: 13px;">Status</span>
        <span style="color: #10B981; font-size: 13px; font-weight: bold;">● Online</span>
      </div>
      <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
        <span style="color: #94a3b8; font-size: 13px;">Role</span>
        <span style="color: #fff; font-size: 13px; font-weight: 600;">System Admin</span>
      </div>
      <div style="display: flex; justify-content: space-between;">
        <span style="color: #94a3b8; font-size: 13px;">Session</span>
        <span style="color: #fff; font-size: 13px; font-weight: 600;">Secure</span>
      </div>
    </div>
    
    <button onclick="if(typeof handleLogout === 'function') handleLogout(); else if(typeof logout === 'function') logout(); else window.location.href='api/logout.php';" style="width: 100%; background: linear-gradient(135deg, #ef4444, #b91c1c); color: white; border: none; padding: 14px; border-radius: 12px; font-weight: bold; font-size: 15px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; transition: 0.3s; box-shadow: 0 4px 12px rgba(239, 68, 68, 0.3);" onmouseover="this.style.transform='translateY(-2px) scale(1.02)'" onmouseout="this.style.transform='translateY(0) scale(1)'">
      <i class="fas fa-sign-out-alt"></i> Secure Logout
    </button>
  </div>
</div>
`;

function ensureSidebarInjected() {
    const container = document.getElementById('sidebar-container');
    if (!container) return;
    if (container.getAttribute('data-sidebar-loaded')) return;
    container.setAttribute('data-sidebar-loaded', 'true');
    container.innerHTML = sidebarHTML;
    
    window.updateAuthSidebarState = function() {
        fetch("api/check_auth.php", { credentials: 'include' })
        .then(res => res.json())
        .then(data => {
            const sidebarAuth = document.getElementById("authSidebarState");
            if (!sidebarAuth) return;
            
            if (data && data.logged_in) {
                const displayName = data.display_name || data.username || "User";
                sidebarAuth.innerHTML = `
                <div onclick="toggleProfileCard('${displayName}')" style="cursor:pointer; display:flex; align-items:center; gap:8px; background:rgba(255,255,255,0.15); border:1px solid rgba(255,255,255,0.3); padding:8px 12px; border-radius:12px; box-shadow:inset 0 1px 3px rgba(255,255,255,0.1); width:100%; justify-content:space-between; transition: 0.3s;" onmouseover="this.style.background='rgba(255,255,255,0.25)'" onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                    <div style="display:flex; align-items:center; gap:8px;">
                        <div style="position:relative; display:flex; align-items:center;">
                            <img src="https://img.icons8.com/fluency/48/user-shield.png" class="theme-flaticon" alt="Admin">
                            <span style="position:absolute; bottom:-2px; right:-4px; width:8px; height:8px; background-color:#10B981; border-radius:50%; border:1.5px solid #1e293b; box-shadow:0 0 5px rgba(16,185,129,0.5);" title="Online"></span>
                        </div>
                        <div style="display:flex; flex-direction:column; line-height:1.2;">
                            <span style="color: white; font-size: 13px; font-weight: 700;">${displayName}</span>
                            <span style="color: #38bdf8; font-size: 10px; font-weight: 600;">Logged In</span>
                        </div>
                    </div>
                    <i class="fas fa-ellipsis-v" style="color: rgba(255,255,255,0.5); font-size: 12px; margin-right: 5px;"></i>
                </div>`;
            }
        })
        .catch(err => {
            const sidebarAuth = document.getElementById("authSidebarState");
            if (sidebarAuth && (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')) {
                sidebarAuth.innerHTML = `
                <div onclick="toggleProfileCard('Admin Local')" style="cursor:pointer; display:flex; align-items:center; gap:8px; background:rgba(255,255,255,0.15); border:1px solid rgba(255,255,255,0.3); padding:8px 12px; border-radius:12px; box-shadow:inset 0 1px 3px rgba(255,255,255,0.1); width:100%; justify-content:space-between; transition: 0.3s;" onmouseover="this.style.background='rgba(255,255,255,0.25)'" onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                    <div style="display:flex; align-items:center; gap:8px;">
                        <div style="position:relative; display:flex; align-items:center;">
                            <img src="https://img.icons8.com/fluency/48/user-shield.png" class="theme-flaticon" alt="Admin">
                            <span style="position:absolute; bottom:-2px; right:-4px; width:8px; height:8px; background-color:#10B981; border-radius:50%; border:1.5px solid #1e293b; box-shadow:0 0 5px rgba(16,185,129,0.5);" title="Online"></span>
                        </div>
                        <div style="display:flex; flex-direction:column; line-height:1.2;">
                            <span style="color: white; font-size: 13px; font-weight: 700;">Admin Local</span>
                            <span style="color: #38bdf8; font-size: 10px; font-weight: 600;">Logged In</span>
                        </div>
                    </div>
                    <i class="fas fa-ellipsis-v" style="color: rgba(255,255,255,0.5); font-size: 12px; margin-right: 5px;"></i>
                </div>`;
            }
        });
    };
    
    try { window.updateAuthSidebarState(); } catch(e) {}

    // Restore themes, dark mode, language
    try {
        const isDark = document.body.classList.contains('dark-mode') || localStorage.getItem('swfc_darkmode') === '1';
        if (isDark) {
            document.body.classList.add('dark-mode');
            const cb = document.getElementById('darkModeCheckboxSidebar');
            if (cb) cb.checked = true;
        }

        const savedLang = localStorage.getItem('warning_records_lang') || localStorage.getItem('swfc_lang') || 'en';
        updateSidebarLang(savedLang);

        const savedTheme = localStorage.getItem('swfc_theme');
        if (savedTheme) {
            document.body.classList.remove('theme-aurora', 'theme-blue', 'theme-dark');
            document.body.classList.add(savedTheme);
        }
    } catch(e) {}

    initAdvancedSidebarFeatures();
}

// Immediate injection if container is already in DOM
if (document.getElementById('sidebar-container')) {
    ensureSidebarInjected();
} else if (document.readyState === 'loading') {
    document.addEventListener("DOMContentLoaded", ensureSidebarInjected);
} else {
    ensureSidebarInjected();
}

function initAdvancedSidebarFeatures() {
    const links = document.querySelectorAll('.sidebar-link');
    const indicator = document.getElementById('activeGlideIndicator');
    const menuContainer = document.getElementById('sidebarMenuContainer');
    
    if(!menuContainer || !indicator) return;

    // --- Audio Context for Micro-Interactions (Lazy created on user interaction) ---
    let audioCtx = null;
    function getAudioCtx() {
        if (!audioCtx) {
            try {
                audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            } catch(e) {}
        }
        return audioCtx;
    }
    
    function playSound(type) {
        const ctx = getAudioCtx();
        if(!ctx || ctx.state === 'suspended') return;
        
        try {
            const osc = ctx.createOscillator();
            const gainNode = ctx.createGain();
            osc.connect(gainNode);
            gainNode.connect(ctx.destination);
            
            if(type === 'hover') {
                osc.type = 'sine';
                osc.frequency.setValueAtTime(800, ctx.currentTime);
                osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.05);
                gainNode.gain.setValueAtTime(0.02, ctx.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
                osc.start(ctx.currentTime);
                osc.stop(ctx.currentTime + 0.05);
            } else if(type === 'click') {
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(400, ctx.currentTime);
                osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.1);
                gainNode.gain.setValueAtTime(0.05, ctx.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
                osc.start(ctx.currentTime);
                osc.stop(ctx.currentTime + 0.1);
            }
        } catch(e) {}
    }

    // --- Gliding Indicator Logic ---
    const currentPath = window.location.pathname.split('/').pop() || 'index.html';
    let activeLink = null;
    links.forEach(link => {
        const h = link.getAttribute('href');
        if (!h) return;
        const hBase = h.split('?')[0].split('/').pop();
        if (hBase && (hBase.toLowerCase() === currentPath.toLowerCase() || (currentPath === '' && hBase === 'index.html'))) {
            activeLink = link;
        }
    });

    if (!activeLink) {
        if (currentPath.toLowerCase().includes('bihar')) {
            activeLink = document.querySelector('.sidebar-link[data-link="bihar-lightning"]');
        } else if (currentPath.toLowerCase().includes('india')) {
            activeLink = document.querySelector('.sidebar-link[data-link="india-lightning"]');
        } else if (currentPath.toLowerCase().includes('index') || currentPath === '') {
            activeLink = document.querySelector('.sidebar-link[data-link="lightning-records"]');
        }
    }

    if (activeLink) {
        links.forEach(l => l.classList.remove('active'));
        activeLink.classList.add('active');
    }

    function moveIndicator(targetEl) {
        if(!targetEl || !indicator) return;
        const containerRect = menuContainer.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        
        const topPos = targetRect.top - containerRect.top + menuContainer.scrollTop;
        const leftPos = targetRect.left - containerRect.left + menuContainer.scrollLeft;
        
        indicator.style.opacity = '1';
        indicator.style.transform = 'translate(' + leftPos + 'px, ' + topPos + 'px)';
        indicator.style.height = targetRect.height + 'px';
        indicator.style.width = targetRect.width + 'px';
    }

    window.updateActiveGlideIndicator = function() {
        if(activeLink) moveIndicator(activeLink);
        else indicator.style.opacity = '0';
    };
    if(activeLink) moveIndicator(activeLink);

    // --- Magnetic Hover & Events ---
    links.forEach(link => {
        link.addEventListener('mouseenter', (e) => {
            playSound('hover');
            moveIndicator(link);
        });
        
        link.addEventListener('mouseleave', (e) => {
            link.style.transform = '';
            const icon = link.querySelector('.flaticon-icon');
            if(icon) icon.style.transform = '';
            if(activeLink) moveIndicator(activeLink);
            else indicator.style.opacity = '0';
        });

        link.addEventListener('click', (e) => {
            const ctx = getAudioCtx();
            if(ctx && ctx.state === 'suspended') ctx.resume();
            playSound('click');
        });
    });
    
    // Global click listener to unlock audio
    document.body.addEventListener('click', () => {
        const ctx = getAudioCtx();
        if(ctx && ctx.state === 'suspended') ctx.resume();
    }, { once: true });
}

function updateSidebarLang(lang) {
    const ind = document.getElementById('langIndicatorSidebar');
    const en = document.getElementById('langBtnEnSidebar');
    const hi = document.getElementById('langBtnHiSidebar');
    if (!ind || !en || !hi) return;
    if(lang === 'hi') {
        ind.style.left = '50%';
        hi.style.color = '#333';
        en.style.color = '#fff';
    } else {
        ind.style.left = '4px';
        en.style.color = '#333';
        hi.style.color = '#fff';
    }
}

window.toggleMinifySidebar = function() {
    const sidebar = document.getElementById('appSidebar');
    if(sidebar) {
        sidebar.classList.toggle('minified');
        
        // Update indicator after transition
        setTimeout(() => {
            const activeLink = document.querySelector('.sidebar-link[data-link="lightning-records"]') || document.querySelector('.sidebar-link.active');
            const indicator = document.getElementById('activeGlideIndicator');
            const menuContainer = document.getElementById('sidebarMenuContainer');
            if(activeLink && indicator && menuContainer) {
                const containerRect = menuContainer.getBoundingClientRect();
                const targetRect = activeLink.getBoundingClientRect();
                const topPos = targetRect.top - containerRect.top + menuContainer.scrollTop;
                const leftPos = targetRect.left - containerRect.left + menuContainer.scrollLeft;
                indicator.style.transform = 'translate(' + leftPos + 'px, ' + topPos + 'px)';
                indicator.style.height = targetRect.height + 'px';
                indicator.style.width = targetRect.width + 'px';
            }
        }, 450);
    }
};

window.toggleCommandPalette = function() {
    const overlay = document.getElementById('commandPaletteOverlay');
    const input = document.getElementById('cmdPaletteInput');
    if (!overlay) return;
    if (overlay.style.display === 'none') {
        overlay.style.display = 'flex';
        setTimeout(() => input.focus(), 100);
        renderCmdPalette();
    } else {
        overlay.style.display = 'none';
        input.value = '';
    }
}

document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        toggleCommandPalette();
    }
    if (e.key === 'Escape') {
        const overlay = document.getElementById('commandPaletteOverlay');
        if(overlay && overlay.style.display !== 'none') overlay.style.display = 'none';
    }
});

window.openRadarFromSidebar = function() {
    if (typeof toggleCttRadar === 'function') {
        if (typeof STATE !== 'undefined' && !STATE.showCttRadar) {
            toggleCttRadar();
        }
        if (typeof showToast === 'function') {
            showToast('📡 Doppler Radar & Satellite CTT Active');
        }
        if (typeof toggleAppSidebar === 'function') {
            toggleAppSidebar('close');
        }
        return false;
    } else if (typeof toggleRadarRings === 'function') {
        toggleRadarRings(true);
        if (typeof toggleAppSidebar === 'function') {
            toggleAppSidebar('close');
        }
        return false;
    } else {
        window.location.href = 'Bihar.html?radar=1';
        return false;
    }
};

window.openModelForecastFromSidebar = function() {
    if (window.NumericalModelEngine) {
        window.NumericalModelEngine.toggle(true);
        if (typeof selectSidebarWeatherMode === 'function') {
            selectSidebarWeatherMode('model_forecast');
        }
        if (typeof showToast === 'function') {
            showToast('🌀 Numerical Model Forecast Active');
        }
        if (typeof toggleAppSidebar === 'function') {
            toggleAppSidebar('close');
        }
        return false;
    } else {
        window.location.href = 'India.html?model=1';
        return false;
    }
};

const cmdItems = [
    { title: '⚡ Lightning Dashboard', url: 'index.html', icon: 'https://cdn-icons-png.flaticon.com/128/9561/9561845.png' },
    { title: '🌾 Live Bihar Weather & Radar Map', url: 'Bihar.html', icon: 'https://img.icons8.com/fluency/48/map.png' },
    { title: '🇮🇳 Live India Weather & Radar Map', url: 'India.html', icon: 'https://img.icons8.com/fluency/48/india.png' },
    { title: '📡 Doppler Radar & Satellite CTT', action: 'window.openRadarFromSidebar()', url: 'Bihar.html?radar=1', icon: 'https://img.icons8.com/fluency/48/radar.png' },
    { title: '🌀 NWP Numerical Model Forecast (GFS/ECMWF)', action: 'window.openModelForecastFromSidebar()', url: 'India.html?model=1', icon: 'https://img.icons8.com/fluency/48/wind.png' },
    { title: 'Toggle Sidebar Menu', action: 'toggleAppSidebar()', icon: 'https://img.icons8.com/fluency/48/list.png' },
];

function renderCmdPalette(filter = '') {
    const list = document.getElementById('cmdPaletteList');
    if(!list) return;
    list.innerHTML = '';
    
    const filtered = cmdItems.filter(i => i.title.toLowerCase().includes(filter.toLowerCase()));
    
    filtered.forEach((item) => {
        const div = document.createElement(item.url ? 'a' : 'div');
        div.className = 'cmd-item';
        if(item.url) div.href = item.url;
        if(item.action) div.setAttribute('onclick', item.action + '; toggleCommandPalette();');
        div.innerHTML = '<img src="' + item.icon + '" alt=""> <span>' + item.title + '</span>';
        list.appendChild(div);
    });
}

window.toggleProfileCard = function(name) {
    const overlay = document.getElementById('profileCardOverlay');
    if(!overlay) return;
    
    if (name) {
        const nameEl = document.getElementById('profileCardName');
        if (nameEl) nameEl.innerText = name;
    }
    
    if (overlay.style.display === 'none') {
        overlay.style.display = 'flex';
    } else {
        overlay.style.display = 'none';
    }
}

// Listener for cmd palette input
document.addEventListener("DOMContentLoaded", () => {
    setTimeout(() => {
        const input = document.getElementById('cmdPaletteInput');
        if(input) {
            input.addEventListener('input', (e) => {
                renderCmdPalette(e.target.value);
            });
        }
    }, 100);
});

window.toggleAppSidebar = function(forceAction) {
    if (typeof ensureSidebarInjected === 'function') {
        ensureSidebarInjected();
    }
    const sidebar = document.getElementById('appSidebar');
    const overlay = document.getElementById('appSidebarOverlay');
    if (!sidebar || !overlay) return;
    
    if (forceAction === 'close') {
        sidebar.classList.remove('active');
        sidebar.classList.remove('minified');
        overlay.classList.remove('active');
        return;
    }
    
    if (forceAction === 'open') {
        sidebar.classList.add('active');
        sidebar.classList.remove('minified');
        overlay.classList.add('active');
    } else {
        if (!sidebar.classList.contains('active')) {
            // Closed -> Open
            sidebar.classList.add('active');
            sidebar.classList.remove('minified');
            overlay.classList.add('active');
        } else {
            // Open -> Closed
            sidebar.classList.remove('active');
            sidebar.classList.remove('minified');
            overlay.classList.remove('active');
        }
    }

    // Reposition active glide indicator if present
    setTimeout(() => {
        if (typeof window.updateActiveGlideIndicator === 'function') {
            window.updateActiveGlideIndicator();
        }
    }, 450);
};


window.changeTheme = function(themeName) {
    document.body.classList.remove('theme-aurora', 'theme-blue', 'theme-dark');
    document.body.classList.add(themeName);
    localStorage.setItem('swfc_theme', themeName);
    const d = document.getElementById('themeDropdownSidebar');
    if (d) d.classList.remove('show-themes');
    const mainD = document.getElementById('themeDropdown');
    if (mainD) mainD.classList.remove('show-themes');
};

window.toggleDarkModeSidebar = function() {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    localStorage.setItem('swfc_darkmode', isDark ? '1' : '0');
    
    // Update main checkbox if it exists
    const mainCb = document.getElementById('darkModeCheckbox');
    if (mainCb) mainCb.checked = isDark;
    
    // Update sidebar checkbox just in case
    const sideCb = document.getElementById('darkModeCheckboxSidebar');
    if (sideCb) sideCb.checked = isDark;
    
    if (typeof setWarningTypeFilter === 'function' && typeof warningTypeFilter !== 'undefined') {
        try { setWarningTypeFilter(warningTypeFilter); } catch(e) {}
    }
};
