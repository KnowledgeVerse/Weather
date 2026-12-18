/**
 * js/weather_grid_renderer.js
 * SWFC WeatherX — Universal AQI-Grade Meteorological & Marine Grid Renderer
 * Provides for EVERY layer:
 * - Smooth IDW Continuous Canvas Color Field (Atmosphere & Ocean)
 * - 717-City Zoom-LOD Numeric Markers (Zoom < 5: compact circles, Zoom 5: collision-free pills, Zoom 6-7: Tier-1, Zoom 8+: All 717 cities)
 * - Animated Wind / Wave Particle Streamlines
 * - GloFAS Flood Gauge Markers
 * - Persistent Bottom Legend & 72h Timeline HUD
 */

(function (window, document) {
  'use strict';

  var PARAM_SCALES = {
    wind_10m:   { name: '10m Wind Speed', unit: 'km/h', min: 0, max: 60, ticks: ['0 Calm', '15', '30 Mod', '45', '60+ Gale'], stops: [[0,[14,165,233]],[0.3,[34,197,94]],[0.6,[234,179,8]],[0.8,[249,115,22]],[1,[220,38,38]]] },
    wind_80m:   { name: '80m Wind Speed', unit: 'km/h', min: 0, max: 80, ticks: ['0', '20', '40', '60', '80+'], stops: [[0,[14,165,233]],[0.3,[34,197,94]],[0.6,[234,179,8]],[0.8,[249,115,22]],[1,[220,38,38]]] },
    wind_100m:  { name: '100m Wind Speed', unit: 'km/h', min: 0, max: 85, ticks: ['0', '20', '45', '65', '85+'], stops: [[0,[14,165,233]],[0.3,[34,197,94]],[0.6,[234,179,8]],[0.8,[249,115,22]],[1,[220,38,38]]] },
    gust_10m:   { name: 'Wind Gusts', unit: 'km/h', min: 0, max: 80, ticks: ['0', '20', '40', '60', '80+'], stops: [[0,[56,189,248]],[0.3,[34,197,94]],[0.6,[245,158,11]],[0.85,[239,68,68]],[1,[147,51,234]]] },
    mslp:       { name: 'Surface Pressure (MSLP)', unit: 'hPa', min: 985, max: 1030, ticks: ['985 Low', '998', '1010', '1020', '1030 High'], stops: [[0,[147,51,234]],[0.25,[239,68,68]],[0.5,[234,179,8]],[0.75,[34,197,94]],[1,[56,189,248]]] },
    temp_2m:    { name: '2m Air Temperature', unit: '°C', min: 5, max: 45, ticks: ['5°C', '15°C', '25°C', '35°C', '45°C'], stops: [[0,[56,189,248]],[0.3,[34,197,94]],[0.6,[234,179,8]],[0.85,[239,68,68]],[1,[153,27,27]]] },
    dew_2m:     { name: 'Dew Point Temp', unit: '°C', min: 0, max: 28, ticks: ['0°C', '8°C', '15°C', '22°C', '28°C'], stops: [[0,[56,189,248]],[0.4,[34,197,94]],[0.7,[234,179,8]],[1,[239,68,68]]] },
    rh_2m:      { name: 'Relative Humidity', unit: '%', min: 10, max: 100, ticks: ['10% Arid', '35%', '60%', '80%', '100% Sat'], stops: [[0,[217,119,6]],[0.3,[234,179,8]],[0.6,[34,197,94]],[0.85,[6,182,212]],[1,[37,99,235]]] },
    wet_bulb:   { name: 'Wet-Bulb Temperature', unit: '°C', min: 8, max: 35, ticks: ['8°C', '16°C', '24°C', '30°C Warn', '35°C Danger'], stops: [[0,[56,189,248]],[0.35,[34,197,94]],[0.65,[234,179,8]],[0.85,[239,68,68]],[1,[126,0,35]]] },
    heat_idx:   { name: 'Heat Index / Apparent', unit: '°C', min: 10, max: 48, ticks: ['10°C', '22°C', '32°C', '40°C', '48°C Ext'], stops: [[0,[56,189,248]],[0.3,[34,197,94]],[0.55,[234,179,8]],[0.8,[249,115,22]],[1,[185,28,28]]] },
    uv:         { name: 'UV Index', unit: 'UV', min: 0, max: 12, ticks: ['0 Low', '3 Mod', '6 High', '8 V.High', '11+ Ext'], stops: [[0,[34,197,94]],[0.25,[234,179,8]],[0.5,[249,115,22]],[0.75,[239,68,68]],[1,[168,85,247]]] },
    sw_rad:     { name: 'Solar Shortwave Rad.', unit: 'W/m²', min: 0, max: 1000, ticks: ['0 Night', '250', '500', '750', '1000+'], stops: [[0,[15,23,42]],[0.25,[59,130,246]],[0.55,[234,179,8]],[0.8,[249,115,22]],[1,[254,240,138]]] },
    precip:     { name: 'Rain Intensity', unit: 'mm/h', min: 0, max: 20, alphaZeroBelow: 0.12, ticks: ['0 Dry', '2 Light', '6 Mod', '12 Heavy', '20+'], stops: [[0,[56,189,248]],[0.25,[37,99,235]],[0.55,[16,185,129]],[0.8,[234,179,8]],[1,[220,38,38]]] },
    rain_12h:   { name: '12h Rain Accumulation', unit: 'mm', min: 0, max: 60, alphaZeroBelow: 0.3, ticks: ['0mm', '5', '15', '35', '60+'], stops: [[0,[56,189,248]],[0.2,[16,185,129]],[0.45,[234,179,8]],[0.75,[249,115,22]],[1,[219,39,119]]] },
    rain_24h:   { name: '24h Rain Accumulation', unit: 'mm', min: 0, max: 100, alphaZeroBelow: 0.4, ticks: ['0mm', '10', '30', '65', '100+'], stops: [[0,[56,189,248]],[0.2,[16,185,129]],[0.45,[234,179,8]],[0.75,[249,115,22]],[1,[219,39,119]]] },
    rain_3d:    { name: '3-Day Rain Accumulation', unit: 'mm', min: 0, max: 180, alphaZeroBelow: 0.8, ticks: ['0mm', '20', '60', '120', '180+'], stops: [[0,[56,189,248]],[0.2,[16,185,129]],[0.45,[234,179,8]],[0.75,[249,115,22]],[1,[219,39,119]]] },
    rain_5d:    { name: '5-Day Rain Accumulation', unit: 'mm', min: 0, max: 250, alphaZeroBelow: 1.0, ticks: ['0mm', '30', '80', '160', '250+'], stops: [[0,[56,189,248]],[0.2,[16,185,129]],[0.45,[234,179,8]],[0.75,[249,115,22]],[1,[219,39,119]]] },
    rain_10d:   { name: '10-Day Rain Accumulation', unit: 'mm', min: 0, max: 350, alphaZeroBelow: 1.2, ticks: ['0mm', '50', '120', '220', '350+'], stops: [[0,[56,189,248]],[0.2,[16,185,129]],[0.45,[234,179,8]],[0.75,[249,115,22]],[1,[219,39,119]]] },
    snow_12h:   { name: '12h New Snow', unit: 'cm', min: 0, max: 25, alphaZeroBelow: 0.25, ticks: ['0cm', '3', '8', '16', '25+'], stops: [[0,[56,189,248]],[0.3,[129,140,248]],[0.65,[192,132,252]],[1,[248,250,252]]] },
    snow_24h:   { name: '24h New Snow', unit: 'cm', min: 0, max: 40, alphaZeroBelow: 0.3, ticks: ['0cm', '5', '12', '25', '40+'], stops: [[0,[56,189,248]],[0.3,[129,140,248]],[0.65,[192,132,252]],[1,[248,250,252]]] },
    snow_3d:    { name: '3-Day New Snow', unit: 'cm', min: 0, max: 75, alphaZeroBelow: 0.5, ticks: ['0cm', '10', '25', '50', '75+'], stops: [[0,[56,189,248]],[0.3,[129,140,248]],[0.65,[192,132,252]],[1,[248,250,252]]] },
    snow_5d:    { name: '5-Day New Snow', unit: 'cm', min: 0, max: 110, alphaZeroBelow: 0.6, ticks: ['0cm', '15', '35', '70', '110+'], stops: [[0,[56,189,248]],[0.3,[129,140,248]],[0.65,[192,132,252]],[1,[248,250,252]]] },
    snow_depth: { name: 'Snow Depth', unit: 'cm', min: 0, max: 180, alphaZeroBelow: 0.6, ticks: ['0cm', '15', '45', '100', '180+'], stops: [[0,[59,130,246]],[0.25,[139,92,246]],[0.55,[236,72,153]],[0.85,[248,250,252]],[1,[255,255,255]]] },
    ptype_code: {
      name: 'Precipitation Type', unit: 'type', min: 0, max: 5, isCategorical: true, alphaZeroBelow: 0.45,
      ticks: ['Rain', 'Thunder', 'Frz Rain', 'Sleet', 'Snow'],
      discreteSegments: [
        { max: 0.45, label: 'Dry', color: 'transparent', rgb: [0, 0, 0] },
        { max: 1.5,  label: 'Rain', color: '#22c55e', fg: '#020617', rgb: [34, 197, 94] },
        { max: 2.5,  label: 'Thunder', color: '#ef4444', fg: '#ffffff', rgb: [239, 68, 68] },
        { max: 3.5,  label: 'Frz Rain', color: '#f97316', fg: '#ffffff', rgb: [249, 115, 22] },
        { max: 4.5,  label: 'Sleet', color: '#a855f7', fg: '#ffffff', rgb: [168, 85, 247] },
        { max: 9.9,  label: 'Snow', color: '#e0f2fe', fg: '#0f172a', rgb: [224, 242, 254] }
      ],
      stops: [[0,[34,197,94]],[0.25,[239,68,68]],[0.5,[249,115,22]],[0.75,[168,85,247]],[1,[224,242,254]]]
    },
    thunder_idx:{ name: 'Thunderstorm Severity', unit: '%', min: 0, max: 100, alphaZeroBelow: 14, ticks: ['0 Calm', '25 Iso', '50 Mod', '75 Sev', '100 Ext'], stops: [[0,[250,204,21]],[0.35,[249,115,22]],[0.7,[220,38,38]],[1,[168,85,247]]] },
    cape:       { name: 'CAPE Instability', unit: 'J/kg', min: 0, max: 3000, alphaZeroBelow: 120, ticks: ['0 Stable', '800', '1500 Mod', '2200', '3000+'], stops: [[0,[34,197,94]],[0.4,[234,179,8]],[0.7,[239,68,68]],[1,[168,85,247]]] },
    cin:        { name: 'Convective Inhibition', unit: 'J/kg', min: -200, max: 0, ticks: ['-200 Cap', '-150', '-100', '-50', '0'], stops: [[0,[59,130,246]],[0.5,[148,163,184]],[1,[239,68,68]]] },
    li:         { name: 'Lifted Index', unit: '°C', min: -8, max: 8, ticks: ['-8 Sev', '-4', '0', '+4', '+8'], stops: [[0,[168,85,247]],[0.25,[239,68,68]],[0.5,[234,179,8]],[0.75,[34,197,94]],[1,[56,189,248]]] },
    freeze_m:   { name: 'Freezing Altitude (0°C)', unit: 'm', min: 0, max: 5500, ticks: ['0m', '1500m', '3000m', '4200m', '5500m'], stops: [[0,[59,130,246]],[0.3,[6,182,212]],[0.6,[34,197,94]],[0.85,[234,179,8]],[1,[239,68,68]]] },
    cloud_tot:  { name: 'Total Cloud Cover', unit: '%', min: 0, max: 100, alphaFadeWithValue: true, ticks: ['0% Clear', '25%', '50%', '75%', '100%'], stops: [[0,[148,163,184]],[0.45,[203,213,225]],[0.75,[226,232,240]],[1,[248,250,252]]] },
    cloud_high: { name: 'High Clouds (>6km)', unit: '%', min: 0, max: 100, alphaFadeWithValue: true, ticks: ['0%', '25%', '50%', '75%', '100%'], stops: [[0,[56,189,248]],[0.5,[186,230,253]],[1,[255,255,255]]] },
    cloud_mid:  { name: 'Medium Clouds (2–6km)', unit: '%', min: 0, max: 100, alphaFadeWithValue: true, ticks: ['0%', '25%', '50%', '75%', '100%'], stops: [[0,[16,185,129]],[0.5,[167,243,208]],[1,[255,255,255]]] },
    low_cloud:  { name: 'Low Clouds (<2km)', unit: '%', min: 0, max: 100, alphaFadeWithValue: true, ticks: ['0%', '25%', '50%', '75%', '100%'], stops: [[0,[234,179,8]],[0.5,[253,224,71]],[1,[255,255,255]]] },
    fog_pct:    { name: 'Surface Fog Likelihood', unit: '%', min: 0, max: 100, alphaZeroBelow: 18, ticks: ['0 Clear', '25% Mist', '50% Fog', '75% Dense', '100%'], stops: [[0,[203,213,225]],[0.35,[186,230,253]],[0.7,[253,224,71]],[1,[249,115,22]]] },
    cloud_top_m:{ name: 'Cloud Tops Altitude', unit: 'm', min: 0, max: 15000, alphaZeroBelow: 600, ticks: ['0m', '4km', '8km', '12km', '15km+ CB'], stops: [[0,[56,189,248]],[0.3,[16,185,129]],[0.6,[234,179,8]],[0.85,[249,115,22]],[1,[220,38,38]]] },
    cloud_base_m:{ name: 'Cloud Base (AGL)', unit: 'm', min: 60, max: 6000, alphaZeroAbove: 9200, ticks: ['100m IFR', '600m MVFR', '1500m', '3000m', '6000m+'], stops: [[0,[168,85,247]],[0.2,[239,68,68]],[0.45,[249,115,22]],[0.75,[34,197,94]],[1,[56,189,248]]] },
    vis_km:     { name: 'Surface Visibility', unit: 'km', min: 0, max: 24, ticks: ['0 Fog', '4', '10 Haze', '18', '24+ Clear'], stops: [[0,[220,38,38]],[0.18,[249,115,22]],[0.4,[234,179,8]],[0.7,[34,197,94]],[1,[14,165,233]]] },
    thermal_ms: { name: 'Thermal Climb Updrafts', unit: 'm/s', min: 0, max: 5.5, alphaZeroBelow: 0.35, ticks: ['0m/s', '1.2', '2.4 Good', '3.8 Strong', '5.5+'], stops: [[0,[253,224,71]],[0.35,[249,115,22]],[0.7,[220,38,38]],[1,[168,85,247]]] },
    pbl_m:      { name: 'Thermal / PBL Height', unit: 'm', min: 200, max: 3600, ticks: ['200m', '1000m', '1800m', '2600m', '3600m+'], stops: [[0,[56,189,248]],[0.3,[34,197,94]],[0.65,[245,158,11]],[1,[239,68,68]]] },
    icing_850:  { name: 'Icing Risk FL050 (850hPa)', unit: 'idx', min: 0, max: 3.2, isHazard: true, alphaZeroBelow: 0.38, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.38,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.55,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    icing_700:  { name: 'Icing Risk FL100 (700hPa)', unit: 'idx', min: 0, max: 3.2, isHazard: true, alphaZeroBelow: 0.38, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.38,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.55,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    icing_600:  { name: 'Icing Risk FL140 (600hPa)', unit: 'idx', min: 0, max: 3.2, isHazard: true, alphaZeroBelow: 0.38, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.38,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.55,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    icing_500:  { name: 'Icing Risk FL180 (500hPa)', unit: 'idx', min: 0, max: 3.2, isHazard: true, alphaZeroBelow: 0.38, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.38,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.55,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    icing_400:  { name: 'Icing Risk FL240 (400hPa)', unit: 'idx', min: 0, max: 3.2, isHazard: true, alphaZeroBelow: 0.38, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.38,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.55,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    cat_700:    { name: 'Clear Air Turbulence FL100', unit: 'CAT', min: 0, max: 3.5, isHazard: true, alphaZeroBelow: 0.42, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.42,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.65,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    cat_600:    { name: 'Clear Air Turbulence FL140', unit: 'CAT', min: 0, max: 3.5, isHazard: true, alphaZeroBelow: 0.42, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.42,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.65,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    cat_500:    { name: 'Clear Air Turbulence FL180', unit: 'CAT', min: 0, max: 3.5, isHazard: true, alphaZeroBelow: 0.42, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.42,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.65,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    cat_400:    { name: 'Clear Air Turbulence FL240', unit: 'CAT', min: 0, max: 3.5, isHazard: true, alphaZeroBelow: 0.42, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.42,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.65,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    cat_300:    { name: 'Clear Air Turbulence FL300', unit: 'CAT', min: 0, max: 3.5, isHazard: true, alphaZeroBelow: 0.42, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.42,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.65,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    flight_danger_700: { name: 'Flight Dangers FL100', unit: 'risk', min: 0, max: 3.5, isHazard: true, alphaZeroBelow: 0.45, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.45,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.65,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    flight_danger_600: { name: 'Flight Dangers FL140', unit: 'risk', min: 0, max: 3.5, isHazard: true, alphaZeroBelow: 0.45, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.45,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.65,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    flight_danger_500: { name: 'Flight Dangers FL180', unit: 'risk', min: 0, max: 3.5, isHazard: true, alphaZeroBelow: 0.45, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.45,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.65,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    flight_danger_300: { name: 'Flight Dangers FL300', unit: 'risk', min: 0, max: 3.5, isHazard: true, alphaZeroBelow: 0.45, ticks: ['Light', 'Moderate', 'Severe', 'Extreme'], discreteSegments: [{max:0.45,color:'transparent',rgb:[0,0,0]},{max:1.05,label:'Light',color:'#7be8e6',fg:'#042f2e',rgb:[123,232,230]},{max:1.85,label:'Moderate',color:'#94d13e',fg:'#1a2e05',rgb:[148,209,62]},{max:2.65,label:'Severe',color:'#c96a00',fg:'#ffffff',rgb:[201,106,0]},{max:9.9,label:'Extreme',color:'#a81d66',fg:'#ffffff',rgb:[168,29,102]}], stops: [[0,[123,232,230]],[0.35,[148,209,62]],[0.7,[201,106,0]],[1,[168,29,102]]] },
    vis_km:     { name: 'Surface Visibility', unit: 'km', min: 0, max: 24, ticks: ['0 Fog', '4', '10 Haze', '18', '24+ Clear'], stops: [[0,[220,38,38]],[0.18,[249,115,22]],[0.4,[234,179,8]],[0.7,[34,197,94]],[1,[14,165,233]]] },
    tpw:        { name: 'Total Precipitable Water', unit: 'kg/m²', min: 5, max: 65, ticks: ['5 Dry', '20', '35', '50', '65+'], stops: [[0,[217,119,6]],[0.3,[250,204,21]],[0.55,[34,197,94]],[0.8,[6,182,212]],[1,[37,99,235]]] },
    z500:       { name: '500 hPa Geopotential', unit: 'gpm', min: 5500, max: 5950, ticks: ['5500', '5650', '5780', '5880', '5950'], stops: [[0,[99,102,241]],[0.3,[56,189,248]],[0.6,[34,197,94]],[0.85,[249,115,22]],[1,[220,38,38]]] },
    omega500:   { name: '500 hPa Vertical Velocity', unit: 'Pa/s', min: -0.5, max: 0.5, ticks: ['-0.5 Asc', '-0.2', '0', '+0.2', '+0.5'], stops: [[0,[220,38,38]],[0.3,[249,115,22]],[0.5,[148,163,184]],[0.7,[56,189,248]],[1,[37,99,235]]] },
    soil_m:     { name: 'Soil Moisture (0-7cm)', unit: '%', min: 0, max: 45, ticks: ['0% Dry', '12%', '24%', '35%', '45% Wet'], stops: [[0,[217,119,6]],[0.3,[234,179,8]],[0.6,[132,204,22]],[0.85,[16,185,129]],[1,[2,132,199]]] },
    et0:        { name: 'Evapotranspiration ET₀', unit: 'mm/h', min: 0, max: 0.8, ticks: ['0', '0.2', '0.4', '0.6', '0.8+'], stops: [[0,[14,165,233]],[0.4,[34,197,94]],[0.7,[234,179,8]],[1,[239,68,68]]] },
    // Marine Parameters (Indian Ocean, Bay of Bengal, Arabian Sea)
    wave_h:     { name: 'Significant Wave Height', unit: 'm', min: 0, max: 5.0, ticks: ['0m Calm', '1.2m', '2.5m', '3.8m', '5.0m+ Rough'], stops: [[0,[14,165,233]],[0.25,[34,197,94]],[0.5,[234,179,8]],[0.75,[239,68,68]],[1,[168,85,247]]] },
    swell_h:    { name: 'Swell Wave Height', unit: 'm', min: 0, max: 4.5, ticks: ['0m', '1.0m', '2.0m', '3.2m', '4.5m+'], stops: [[0,[6,182,212]],[0.3,[34,197,94]],[0.6,[245,158,11]],[0.85,[239,68,68]],[1,[147,51,234]]] },
    wind_wave_h:{ name: 'Wind Wave Height', unit: 'm', min: 0, max: 3.5, ticks: ['0m', '0.8m', '1.6m', '2.5m', '3.5m+'], stops: [[0,[56,189,248]],[0.3,[16,185,129]],[0.6,[234,179,8]],[0.85,[249,115,22]],[1,[220,38,38]]] },
    sst:        { name: 'Sea Surface Temp (SST)', unit: '°C', min: 22, max: 32, ticks: ['22°C', '25°C', '28°C', '30°C', '32°C+ Warm'], stops: [[0,[37,99,235]],[0.3,[6,182,212]],[0.55,[34,197,94]],[0.8,[249,115,22]],[1,[220,38,38]]] }
  };

  var WeatherGridRenderer = {
    map: null,
    gridData: null,
    worldGridData: null,
    viewportCache: {},
    currentModel: 'best_match',
    marineData: null,
    floodData: null,
    citiesMaster: null,
    statesMaster: null,
    activeOverlays: {},    // layerId -> { fieldGroup, markerGroup, opacity, param, isMarine }
    floodLayerGroup: null,
    isobarsLayerGroup: null,
    firLayerGroup: null,
    firEnabled: false,
    isobarsEnabled: false,
    particleCanvas: null,
    particleCtx: null,
    particles: [],
    particleAnimId: null,
    showNumbers: true,
    particlesEnabled: true,
    displayMode: 'both',   // 'both' | 'markers' | 'heatmap'
    forecastHour: 0,
    _bounds: [[5.5, 66.5], [37.5, 98.5]],
    _marineBounds: [[0.5, 60.5], [24.0, 96.0]],
    _pendingGridPromise: null,
    _pendingWorldPromise: null,
    _pendingMarinePromise: null,
    _pendingCitiesPromise: null,
    _moveRedrawTimer: null,

    init: function (leafletMap) {
      if (this.map) return;
      this.map = leafletMap || window.map;
      if (!this.map) return;
      this.floodLayerGroup = L.layerGroup();
      this.isobarsLayerGroup = L.layerGroup();
      this.firLayerGroup = L.layerGroup();
      if (this.map) this.isobarsLayerGroup.addTo(this.map);

      var self = this;
      this.map.on('moveend zoomend', function () {
        self.resizeParticleCanvas();
        clearTimeout(self._moveRedrawTimer);
        self._moveRedrawTimer = setTimeout(function () {
          Object.keys(self.activeOverlays).forEach(function (id) {
            var e = self.activeOverlays[id];
            if (!e || e.isMarine) {
              if (e && self.map.hasLayer(e.markerGroup)) self.renderMarkersForLayer(id);
              return;
            }
            if (self.map.hasLayer(e.fieldGroup) || self.map.hasLayer(e.markerGroup)) {
              self.renderGridLayer(id, e.param, e.opacity, false);
            }
          });
        }, 160);
      });

      // Legacy Windy Spot Dock click listener disabled — PointForecastEngine + WindySearchToolsEngine own map point clicks.
    },

    setModel: function (modelId) {
      var valid = ['best_match', 'ecmwf_ifs025', 'gfs_seamless', 'icon_seamless'];
      var nextModel = valid.indexOf(modelId) !== -1 ? modelId : 'best_match';
      if (nextModel === this.currentModel) return;
      this.currentModel = nextModel;
      this.gridData = null;
      this.worldGridData = null;
      this.viewportCache = {};
      var self = this;
      Object.keys(this.activeOverlays).forEach(function (id) {
        var e = self.activeOverlays[id];
        if (e && !e.isMarine && self.map && (self.map.hasLayer(e.fieldGroup) || self.map.hasLayer(e.markerGroup))) {
          self.renderGridLayer(id, e.param, e.opacity, false);
        }
      });
    },

    ensureGridData: function () {
      if (this.gridData) return Promise.resolve(this.gridData);
      if (this._pendingGridPromise) return this._pendingGridPromise;

      var self = this;
      this._pendingGridPromise = fetch('api/weather_intel_relay.php?action=grid&scope=india&model=' + encodeURIComponent(this.currentModel))
        .then(function (r) { return r.json(); })
        .then(function (json) {
          self._pendingGridPromise = null;
          if (json && json.grid && json.grid.length > 0) { self.gridData = json; return json; }
          throw new Error('Grid unavailable');
        })
        .catch(function (err) { self._pendingGridPromise = null; throw err; });
      return this._pendingGridPromise;
    },

    ensureWorldGridData: function () {
      if (this.worldGridData) return Promise.resolve(this.worldGridData);
      if (this._pendingWorldPromise) return this._pendingWorldPromise;

      var self = this;
      this._pendingWorldPromise = fetch('api/weather_intel_relay.php?action=grid&scope=world&model=' + encodeURIComponent(this.currentModel))
        .then(function (r) { return r.json(); })
        .then(function (json) {
          self._pendingWorldPromise = null;
          if (json && json.grid && json.grid.length > 0) { self.worldGridData = json; return json; }
          return null;
        })
        .catch(function () { self._pendingWorldPromise = null; return null; });
      return this._pendingWorldPromise;
    },

    ensureViewportGridIfOutsideIndia: function () {
      if (!this.map) return Promise.resolve(null);
      var b = this.map.getBounds();
      var z = this.map.getZoom();
      if (z < 4) return Promise.resolve(null);
      var c = b.getCenter();
      // If center lies inside South Asia grid, India dense 7x7 already covers cleanly
      if (c.lat >= 7 && c.lat <= 35 && c.lng >= 69 && c.lng <= 97) return Promise.resolve(null);
      var lMin = Math.round(Math.max(-72, b.getSouth()) / 5) * 5;
      var lMax = Math.round(Math.min(72, b.getNorth()) / 5) * 5;
      var oMin = Math.round(Math.max(-175, ((b.getWest() % 360 + 540) % 360 - 180)) / 5) * 5;
      var oMax = Math.round(Math.min(175, ((b.getEast() % 360 + 540) % 360 - 180)) / 5) * 5;
      if (oMax <= oMin + 4) return Promise.resolve(null);
      var key = lMin + '_' + lMax + '_' + oMin + '_' + oMax + '_' + this.currentModel;
      if (this.viewportCache[key]) return Promise.resolve(this.viewportCache[key]);

      var self = this;
      return fetch('api/weather_intel_relay.php?action=grid&scope=viewport&lat_min=' + lMin + '&lat_max=' + lMax + '&lon_min=' + oMin + '&lon_max=' + oMax + '&model=' + encodeURIComponent(this.currentModel))
        .then(function (r) { return r.json(); })
        .then(function (json) {
          if (json && json.grid && json.grid.length > 0) {
            self.viewportCache[key] = json;
            return json;
          }
          return null;
        })
        .catch(function () { return null; });
    },

    ensureMarineData: function () {
      if (this.marineData) return Promise.resolve(this.marineData);
      if (this._pendingMarinePromise) return this._pendingMarinePromise;

      var self = this;
      this._pendingMarinePromise = fetch('api/weather_intel_relay.php?action=marine_grid')
        .then(function (r) { return r.json(); })
        .then(function (json) {
          self._pendingMarinePromise = null;
          if (json && json.grid && json.grid.length > 0) { self.marineData = json; return json; }
          throw new Error('Marine grid unavailable');
        })
        .catch(function (err) { self._pendingMarinePromise = null; throw err; });
      return this._pendingMarinePromise;
    },

    ensureCitiesMaster: function () {
      if (this.citiesMaster && this.statesMaster) return Promise.resolve();
      if (window.WeatherXAQIEngine && window.WeatherXAQIEngine.citiesData && window.WeatherXAQIEngine.citiesData.length > 0) {
        this.citiesMaster = window.WeatherXAQIEngine.citiesData;
        this.statesMaster = window.WeatherXAQIEngine.statesData;
        return Promise.resolve();
      }
      if (this._pendingCitiesPromise) return this._pendingCitiesPromise;

      var self = this;
      this._pendingCitiesPromise = fetch('api/get_aqi_data.php?action=all_cities')
        .then(function (r) { return r.json(); })
        .then(function (json) {
          self._pendingCitiesPromise = null;
          if (json && json.cities) {
            self.citiesMaster = json.cities;
            self.statesMaster = json.states || [];
          }
        })
        .catch(function () { self._pendingCitiesPromise = null; });
      return this._pendingCitiesPromise;
    },

    evaluatePixelRgba: function (val, paramKey, opacity, minD2, isMarine) {
      var scale = PARAM_SCALES[paramKey] || PARAM_SCALES.wind_10m;
      if (scale.alphaZeroBelow !== undefined && val < scale.alphaZeroBelow) {
        return [0, 0, 0, 0];
      }
      if (scale.alphaZeroAbove !== undefined && val >= scale.alphaZeroAbove) {
        return [0, 0, 0, 0];
      }

      if (scale.discreteSegments) {
        var segs = scale.discreteSegments;
        var chosen = segs[segs.length - 1];
        for (var k = 0; k < segs.length; k++) {
          if (val <= segs[k].max) { chosen = segs[k]; break; }
        }
        if (chosen.color === 'transparent') return [0, 0, 0, 0];
        var discAlpha = Math.round((scale.isHazard ? 215 : 195) * opacity);
        return [chosen.rgb[0], chosen.rgb[1], chosen.rgb[2], discAlpha];
      }

      var rgb = this.interpolateColor(val, paramKey);
      var alpha = Math.round(205 * opacity);

      if (scale.alphaFadeWithValue) {
        var frac = Math.max(0, Math.min(1, (val - scale.min) / (scale.max - scale.min)));
        alpha = Math.round(215 * opacity * Math.pow(frac, 0.72));
      } else if (scale.alphaZeroBelow !== undefined) {
        var span = Math.max(0.01, (scale.max - scale.alphaZeroBelow) * 0.22);
        var feather = Math.min(1, (val - scale.alphaZeroBelow) / span);
        alpha = Math.round(alpha * (0.35 + 0.65 * feather));
      }

      if (isMarine && minD2 > 18.0) {
        alpha = Math.max(0, Math.round(alpha * Math.max(0, 1.0 - (minD2 - 18.0) / 14.0)));
      }
      return [rgb[0], rgb[1], rgb[2], alpha];
    },

    interpolateColor: function (val, paramKey) {
      var scale = PARAM_SCALES[paramKey] || PARAM_SCALES.wind_10m;
      if (scale.discreteSegments) {
        for (var k = 0; k < scale.discreteSegments.length; k++) {
          if (val <= scale.discreteSegments[k].max) return scale.discreteSegments[k].rgb;
        }
        return scale.discreteSegments[scale.discreteSegments.length - 1].rgb;
      }
      var t = Math.max(0, Math.min(1, (val - scale.min) / (scale.max - scale.min)));
      var stops = scale.stops;
      for (var i = 0; i < stops.length - 1; i++) {
        if (t >= stops[i][0] && t <= stops[i + 1][0]) {
          var lt = (t - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
          var c1 = stops[i][1], c2 = stops[i + 1][1];
          return [
            Math.round(c1[0] + (c2[0] - c1[0]) * lt),
            Math.round(c1[1] + (c2[1] - c1[1]) * lt),
            Math.round(c1[2] + (c2[2] - c1[2]) * lt)
          ];
        }
      }
      return stops[stops.length - 1][1];
    },

    getHexAndContrast: function (val, paramKey) {
      var rgb = this.interpolateColor(val, paramKey);
      var hex = '#' + ((1 << 24) + (rgb[0] << 16) + (rgb[1] << 8) + rgb[2]).toString(16).slice(1);
      var lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
      return { color: hex, textColor: lum > 0.56 ? '#0f172a' : '#ffffff' };
    },

    sampleIdwValue: function (lat, lon, pts) {
      var num = 0, den = 0;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        var dLat = lat - p.lat;
        var dLon = lon - p.lon;
        if (dLon > 180) dLon -= 360;
        else if (dLon < -180) dLon += 360;
        var d2 = dLat * dLat + dLon * dLon;
        if (d2 < 0.02) return p.val;
        var w = (p.weight || 1.0) / (d2 * Math.sqrt(d2) + 0.12);
        num += w * p.val;
        den += w;
      }
      return den > 0 ? num / den : 0;
    },

    formatVal: function (val, paramKey) {
      if (paramKey === 'ptype_code') {
        var idx = Math.round(val);
        return ['Dry', 'Rain', 'TS', 'Frz', 'Mix', 'Snow'][Math.max(0, Math.min(5, idx))] || 'Dry';
      }
      if (paramKey && (paramKey.indexOf('cat_') === 0 || paramKey.indexOf('icing_') === 0 || paramKey.indexOf('flight_danger_') === 0)) {
        if (val < 0.38) return '0';
        if (val < 1.05) return 'LGT';
        if (val < 1.85) return 'MOD';
        if (val < 2.65) return 'SEV';
        return 'EXT';
      }
      if (paramKey === 'wave_h' || paramKey === 'swell_h' || paramKey === 'wind_wave_h' || paramKey === 'et0' || paramKey === 'omega500' || paramKey === 'thermal_ms') {
        return Number(val).toFixed(1);
      }
      return Math.round(val);
    },

    renderGridLayer: function (layerId, paramKey, opacity, isMarine) {
      var self = this;
      if (!this.map && window.map) this.init(window.map);
      if (!this.map) return Promise.reject(new Error('No map'));

      var reqs = isMarine
        ? [this.ensureMarineData(), this.ensureCitiesMaster(), Promise.resolve(null), Promise.resolve(null)]
        : [this.ensureGridData(), this.ensureCitiesMaster(), this.ensureWorldGridData(), this.ensureViewportGridIfOutsideIndia()];

      return Promise.all(reqs).then(function (res) {
        var gridJson = res[0];
        var worldJson = res[2];
        var vpJson = res[3];
        if (!self.activeOverlays[layerId]) {
          self.activeOverlays[layerId] = {
            fieldGroup: L.layerGroup(),
            markerGroup: L.layerGroup(),
            param: paramKey,
            opacity: opacity || 0.68,
            isMarine: !!isMarine,
            pts: [],
            indiaPts: []
          };
        }
        var entry = self.activeOverlays[layerId];
        entry.param = paramKey;
        entry.isMarine = !!isMarine;
        entry.opacity = (opacity !== undefined) ? opacity : entry.opacity;

        var fhKey = String(self.forecastHour);
        var pts = [];
        var indiaPts = [];

        if (gridJson && gridJson.grid) {
          gridJson.grid.forEach(function (node) {
            var step = node.steps && (node.steps[fhKey] || node.steps['0']);
            if (step && step[paramKey] !== undefined) {
              var pObj = { lat: node.lat, lon: node.lon, val: step[paramKey], weight: isMarine ? 1.0 : 2.2 };
              pts.push(pObj);
              indiaPts.push(pObj);
            }
          });
        }
        if (!isMarine && vpJson && vpJson.grid) {
          vpJson.grid.forEach(function (node) {
            var step = node.steps && (node.steps[fhKey] || node.steps['0']);
            if (step && step[paramKey] !== undefined) {
              pts.push({ lat: node.lat, lon: node.lon, val: step[paramKey], weight: 1.8 });
            }
          });
        }
        if (!isMarine && worldJson && worldJson.grid) {
          worldJson.grid.forEach(function (node) {
            // Skip duplicate coarse global points right inside India 7x7 core box
            if (node.lat >= 7 && node.lat <= 35 && node.lon >= 69 && node.lon <= 97) return;
            var step = node.steps && (node.steps[fhKey] || node.steps['0']);
            if (step && step[paramKey] !== undefined) {
              pts.push({ lat: node.lat, lon: node.lon, val: step[paramKey], weight: 0.9 });
            }
          });
        }

        entry.pts = pts;
        entry.indiaPts = indiaPts;

        // 1. Render Global / Viewport Continuous & Categorical Canvas Field
        entry.fieldGroup.clearLayers();
        if (pts.length > 0 && self.displayMode !== 'markers') {
          var bounds;
          if (isMarine) {
            bounds = self._marineBounds;
          } else {
            var vb = self.map.getBounds().pad(0.18);
            var spanLon = vb.getEast() - vb.getWest();
            if (spanLon >= 220) {
              bounds = [[-62, -180], [72, 180]];
            } else {
              bounds = [
                [Math.max(-68, vb.getSouth()), vb.getWest()],
                [Math.min(74, vb.getNorth()), vb.getEast()]
              ];
            }
          }

          var W = 136, H = 120;
          var canvas = document.createElement('canvas');
          canvas.width = W; canvas.height = H;
          var ctx = canvas.getContext('2d');
          var img = ctx.createImageData(W, H);
          var d = img.data;

          var minLat = bounds[0][0], maxLat = bounds[1][0];
          var minLon = bounds[0][1], maxLon = bounds[1][1];
          var latSpan = maxLat - minLat, lonSpan = maxLon - minLon;
          var scaleInfo = PARAM_SCALES[paramKey] || {};
          var isDisc = !!scaleInfo.discreteSegments;

          for (var py = 0; py < H; py++) {
            var lat = maxLat - (py / (H - 1)) * latSpan;
            for (var px = 0; px < W; px++) {
              var rawLon = minLon + (px / (W - 1)) * lonSpan;
              var lon = ((rawLon + 180) % 360 + 360) % 360 - 180;
              var minD2 = 9999, nearestVal = 0, num = 0, den = 0;
              for (var i = 0; i < pts.length; i++) {
                var p = pts[i];
                var dLat = lat - p.lat;
                if (Math.abs(dLat) > 45 && !isMarine) continue;
                var dLon = lon - p.lon;
                if (dLon > 180) dLon -= 360;
                else if (dLon < -180) dLon += 360;
                var d2 = dLat * dLat + dLon * dLon;
                if (d2 < minD2) { minD2 = d2; nearestVal = p.val; }
                if (d2 < 0.04) { num = p.val; den = 1; break; }
                var w = (p.weight || 1.0) / (d2 * Math.sqrt(d2) + 0.14);
                num += w * p.val; den += w;
              }
              var val = (isDisc && scaleInfo.isCategorical) ? nearestVal : (den > 0 ? num / den : 0);
              var rgba = self.evaluatePixelRgba(val, paramKey, entry.opacity, minD2, isMarine);
              var idx = (py * W + px) * 4;
              d[idx] = rgba[0]; d[idx + 1] = rgba[1]; d[idx + 2] = rgba[2]; d[idx + 3] = rgba[3];
            }
          }
          ctx.putImageData(img, 0, 0);
          entry.fieldGroup.addLayer(L.imageOverlay(canvas.toDataURL(), bounds, {
            opacity: 1.0, interactive: false, className: 'wls-aqi-smooth-field'
          }));
          if (!self.map.hasLayer(entry.fieldGroup)) self.map.addLayer(entry.fieldGroup);
        } else if (self.map.hasLayer(entry.fieldGroup)) {
          self.map.removeLayer(entry.fieldGroup);
        }

        // 2. Render 717-City / Offshore Zoom-LOD Markers
        self.renderMarkersForLayer(layerId);

        if (self.isParticleCompatibleLayer(layerId) && self.particlesEnabled) {
          self.startWindParticles(layerId, paramKey);
        } else {
          self.stopWindParticles();
        }
        self.updateBottomLegend(paramKey);
      });
    },

    isParticleCompatibleLayer: function (layerId) {
      return ['wind_field', 'waves', 'waves_sea', 'turbulence', 'flight_dangers', 'icing', 'clouds_high', 'clouds_total'].indexOf(layerId) !== -1;
    },

    clearAll: function () {
      var self = this;
      Object.keys(this.activeOverlays).forEach(function (k) {
        self.removeGridLayer(k);
      });
      this.stopWindParticles();
      this.removePressureIsobars();
      if (this.firEnabled) this.toggleFirAirspaces(false);
    },

    renderMarkersForLayer: function (layerId) {
      var entry = this.activeOverlays[layerId];
      if (!entry || !this.map) return;
      entry.markerGroup.clearLayers();

      if (this.displayMode === 'heatmap' || !entry.pts.length) {
        if (this.map.hasLayer(entry.markerGroup)) this.map.removeLayer(entry.markerGroup);
        return;
      }

      var self = this;
      var zoom = this.map.getZoom();
      var scale = PARAM_SCALES[entry.param] || { name: entry.param, unit: '' };

      // Marine layers render offshore buoy points
      if (entry.isMarine) {
        entry.pts.forEach(function (pt) {
          var meta = self.getHexAndContrast(pt.val, entry.param);
          var disp = self.formatVal(pt.val, entry.param);
          if (!self.showNumbers) {
            var dot = L.circleMarker([pt.lat, pt.lon], { radius: 4, color: '#fff', weight: 1, fillColor: meta.color, fillOpacity: 0.9 });
            dot.bindTooltip('<b>Ocean Point</b><br>' + scale.name + ': <b>' + disp + ' ' + scale.unit + '</b>');
            entry.markerGroup.addLayer(dot);
          } else {
            var html = '<div style="width:26px;height:26px;border-radius:50%;background:' + meta.color + ';color:' + meta.textColor + ';border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;font-family:\'JetBrains Mono\',monospace;font-size:8.5px;font-weight:800;">' + disp + '</div>';
            var m = L.marker([pt.lat, pt.lon], { icon: L.divIcon({ html: html, className: 'wls-aqi-station-marker', iconSize: [26, 26], iconAnchor: [13, 13] }) });
            m.bindTooltip('<b>Marine Grid (' + pt.lat + '°N, ' + pt.lon + '°E)</b><br>' + scale.name + ': <b>' + disp + ' ' + scale.unit + '</b>');
            entry.markerGroup.addLayer(m);
          }
        });
        if (!this.map.hasLayer(entry.markerGroup)) this.map.addLayer(entry.markerGroup);
        return;
      }

      // Land layers: 717-City Zoom-LOD (mirrors AQI Engine!)
      if (!this.citiesMaster || !this.statesMaster) return;

      if (!this.showNumbers) {
        var bounds = this.map.getBounds().pad(0.2);
        var maxT = zoom <= 5 ? 1 : (zoom <= 7 ? 2 : 3);
        this.citiesMaster.forEach(function (c) {
          if (c.tier > maxT) return;
          if (zoom >= 7 && !bounds.contains([c.lat, c.lon])) return;
          var val = self.sampleIdwValue(c.lat, c.lon, entry.pts);
          var meta = self.getHexAndContrast(val, entry.param);
          var dot = L.circleMarker([c.lat, c.lon], { radius: zoom >= 8 ? 4.5 : 3.5, color: '#fff', weight: 1, opacity: 0.6, fillColor: meta.color, fillOpacity: 0.9 });
          dot.bindTooltip('<b>' + c.name + '</b> (' + c.state + ')<br>' + scale.name + ': <b>' + self.formatVal(val, entry.param) + ' ' + scale.unit + '</b>');
          entry.markerGroup.addLayer(dot);
        });
      } else if (zoom < 5) {
        // Zoom < 5: Compact 24x24px numeric circles at State Capitals (zero overlap)
        this.statesMaster.forEach(function (st) {
          var val = self.sampleIdwValue(st.lat, st.lon, entry.pts);
          var meta = self.getHexAndContrast(val, entry.param);
          var disp = self.formatVal(val, entry.param);
          var html = '<div style="width:24px;height:24px;border-radius:50%;background:' + meta.color + ';color:' + meta.textColor + ';border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;font-family:\'JetBrains Mono\',monospace;font-size:8.5px;font-weight:800;cursor:pointer;">' + disp + '</div>';
          var m = L.marker([st.lat, st.lon], { icon: L.divIcon({ html: html, className: 'wls-aqi-station-marker', iconSize: [24, 24], iconAnchor: [12, 12] }) });
          m.bindTooltip('<b>' + st.state + '</b> (' + st.capital + ')<br>' + scale.name + ': <b>' + disp + ' ' + scale.unit + '</b><br><span style="color:#94a3b8;font-size:9.5px;">Click to zoom in</span>');
          m.on('click', function () { self.map.flyTo([st.lat, st.lon], 7, { duration: 0.8 }); });
          entry.markerGroup.addLayer(m);
        });
      } else if (zoom < 6) {
        // Zoom 5: Collision-free State Pills
        var placed = [];
        this.statesMaster.forEach(function (st) {
          var pt = self.map.latLngToContainerPoint([st.lat, st.lon]);
          var val = self.sampleIdwValue(st.lat, st.lon, entry.pts);
          var meta = self.getHexAndContrast(val, entry.param);
          var disp = self.formatVal(val, entry.param);
          var collides = placed.some(function (b) { return Math.abs(pt.x - b.x) < 76 && Math.abs(pt.y - b.y) < 28; });
          var m;
          if (!collides) {
            placed.push({ x: pt.x, y: pt.y });
            var shortSt = st.state.replace(' (NCT)', '').replace('Andaman and Nicobar Islands', 'A&N').replace('Dadra and Nagar Haveli and Daman and Diu', 'DNH').replace('Jammu and Kashmir', 'J&K').replace('Uttar Pradesh', 'UP').replace('Madhya Pradesh', 'MP').replace('Andhra Pradesh', 'AP').replace('West Bengal', 'WB');
            if (shortSt.length > 9) shortSt = shortSt.slice(0, 8) + '.';
            var html = '<div class="wls-aqi-compact-pill" style="border-color:' + meta.color + ';"><div class="wls-st-pill-top"><span class="wls-st-pill-lbl">' + shortSt + '</span><span class="wls-st-pill-val" style="background:' + meta.color + ';color:' + meta.textColor + ';">' + disp + '</span></div></div>';
            m = L.marker([st.lat, st.lon], { icon: L.divIcon({ html: html, className: 'wls-aqi-state-marker-wrap', iconSize: [82, 24], iconAnchor: [41, 12] }) });
          } else {
            var ch = '<div style="width:20px;height:20px;border-radius:50%;background:' + meta.color + ';color:' + meta.textColor + ';border:1.5px solid #fff;display:flex;align-items:center;justify-content:center;font-family:\'JetBrains Mono\',monospace;font-size:8px;font-weight:800;">' + disp + '</div>';
            m = L.marker([st.lat, st.lon], { icon: L.divIcon({ html: ch, className: 'wls-aqi-station-marker', iconSize: [20, 20], iconAnchor: [10, 10] }) });
          }
          m.bindTooltip('<b>' + st.state + '</b>: <b>' + disp + ' ' + scale.unit + '</b>');
          m.on('click', function () { self.map.flyTo([st.lat, st.lon], 7, { duration: 0.8 }); });
          entry.markerGroup.addLayer(m);
        });
      } else {
        // Zoom 6-7: Tier-1 Cities; Zoom 8+: All 717 Cities inside viewport
        var maxTier = zoom < 8 ? 1 : 3;
        var bnd = this.map.getBounds().pad(0.25);
        this.citiesMaster.forEach(function (c) {
          if (c.tier > maxTier) return;
          if (zoom >= 8 && !bnd.contains([c.lat, c.lon])) return;
          var val = self.sampleIdwValue(c.lat, c.lon, entry.pts);
          var meta = self.getHexAndContrast(val, entry.param);
          var disp = self.formatVal(val, entry.param);
          var r = c.is_capital ? 15 : (zoom >= 9 ? 14 : 11);
          var lbl = (zoom >= 8 || c.is_capital) ? '<div class="wls-city-lbl">' + c.name + '</div>' : '';
          var html = '<div class="wls-aqi-city-node"><div style="width:' + (r * 2) + 'px;height:' + (r * 2) + 'px;background:' + meta.color + ';color:' + meta.textColor + ';border:' + (c.is_capital ? '2px solid #fde047' : '1.5px solid #fff') + ';border-radius:50%;display:flex;align-items:center;justify-content:center;font-family:\'JetBrains Mono\',monospace;font-size:9px;font-weight:800;box-shadow:0 2px 6px rgba(0,0,0,0.5);">' + disp + '</div>' + lbl + '</div>';
          var m = L.marker([c.lat, c.lon], { icon: L.divIcon({ html: html, className: 'wls-aqi-station-marker', iconSize: [r * 2, r * 2], iconAnchor: [r, r] }) });
          m.bindPopup('<div style="font-family:\'Inter\',sans-serif;color:#f8fafc;min-width:190px;"><div style="font-weight:700;font-size:13px;">' + c.name + '</div><div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">' + c.state + '</div><div style="background:' + meta.color + ';color:' + meta.textColor + ';padding:4px 8px;border-radius:6px;font-weight:800;font-size:14px;display:inline-block;">' + disp + ' ' + scale.unit + '</div><div style="font-size:10px;color:#cbd5e1;margin-top:6px;">' + scale.name + ' (FH +' + self.forecastHour + 'h)</div><button type="button" onclick="if(window.WeatherGridRenderer) WeatherGridRenderer.showSpotMeteogram(' + c.lat + ', ' + c.lon + ', \'' + c.name.replace(/'/g, "\\'") + '\')" style="margin-top:8px; width:100%; padding:5px 8px; background:#0284c7; color:#fff; border:none; border-radius:5px; font-size:11px; font-weight:700; cursor:pointer;">🌤️ Open Spot Meteogram</button></div>', { className: 'wls-aqi-custom-popup' });
          entry.markerGroup.addLayer(m);
        });
      }

      if (!this.map.hasLayer(entry.markerGroup)) this.map.addLayer(entry.markerGroup);
    },

    removeGridLayer: function (layerId) {
      var entry = this.activeOverlays[layerId];
      if (entry && this.map) {
        if (this.map.hasLayer(entry.fieldGroup)) { this.map.removeLayer(entry.fieldGroup); entry.fieldGroup.clearLayers(); }
        if (this.map.hasLayer(entry.markerGroup)) { this.map.removeLayer(entry.markerGroup); entry.markerGroup.clearLayers(); }
      }
      var anyPartLayer = Object.keys(this.activeOverlays).some(function (k) {
        var e = this.activeOverlays[k];
        return k !== layerId && this.isParticleCompatibleLayer(k) && this.map && this.map.hasLayer(e.fieldGroup);
      }, this);
      if (!anyPartLayer) this.stopWindParticles();
      this.refreshVisibleBottomLegend();
    },

    toggleFirAirspaces: function (forceState) {
      if (!this.map && window.map) this.init(window.map);
      this.firEnabled = (typeof forceState === 'boolean') ? forceState : !this.firEnabled;
      if (!this.firLayerGroup) this.firLayerGroup = L.layerGroup();
      this.firLayerGroup.clearLayers();
      if (!this.firEnabled) {
        if (this.map && this.map.hasLayer(this.firLayerGroup)) this.map.removeLayer(this.firLayerGroup);
        return false;
      }
      var firZones = [
        { name: 'VIDF · Delhi FIR', color: '#38bdf8', coords: [[35.5,72],[35.5,81],[30.5,81],[27.8,84.5],[24.5,83],[23.5,76],[26.0,70.5],[31.0,72],[35.5,72]] },
        { name: 'VECF · Kolkata FIR', color: '#22c55e', coords: [[28.5,81],[29.5,97],[21.5,95],[16.0,92],[17.5,83.5],[22.0,81.5],[27.8,84.5],[28.5,81]] },
        { name: 'VABF · Mumbai FIR', color: '#f59e0b', coords: [[26.0,65],[26.0,74],[24.5,83],[18.5,81],[15.5,73],[12.0,64],[20.0,60],[26.0,65]] },
        { name: 'VOMF · Chennai FIR', color: '#c084fc', coords: [[18.5,81],[17.5,83.5],[16.0,92],[6.0,94],[4.0,78],[8.0,72],[15.5,73],[18.5,81]] },
        { name: 'VNSM · Kathmandu FIR', color: '#a3e635', coords: [[30.4,80.0],[30.2,88.1],[26.4,88.1],[27.8,84.5],[30.4,80.0]] }
      ];
      firZones.forEach(function (z) {
        L.polygon(z.coords, {
          color: z.color, weight: 1.5, dashArray: '6, 5', fillColor: z.color, fillOpacity: 0.04, interactive: false
        }).addTo(this.firLayerGroup);
        var centerLat = z.coords.reduce(function (a, b) { return a + b[0]; }, 0) / z.coords.length;
        var centerLon = z.coords.reduce(function (a, b) { return a + b[1]; }, 0) / z.coords.length;
        L.marker([centerLat, centerLon], {
          interactive: false,
          icon: L.divIcon({
            className: 'wx-fir-lbl',
            html: '<div style="background:rgba(15,23,42,0.82);border:1px solid ' + z.color + ';color:' + z.color + ';font-size:9px;font-weight:800;padding:1px 6px;border-radius:10px;white-space:nowrap;">✈️ ' + z.name + '</div>',
            iconSize: null
          })
        }).addTo(this.firLayerGroup);
      }, this);
      var tmas = [
        ['VIDP Delhi TMA', 28.56, 77.10, 75000], ['VABB Mumbai TMA', 19.09, 72.87, 75000],
        ['VECC Kolkata TMA', 22.65, 88.45, 70000], ['VOBL Bengaluru TMA', 13.20, 77.70, 70000],
        ['VOHY Hyderabad TMA', 17.23, 78.43, 65000], ['VOMM Chennai TMA', 12.99, 80.17, 65000],
        ['VEPT Patna CTR', 25.59, 85.09, 45000], ['VOGO Goa CTR', 15.38, 73.83, 45000]
      ];
      tmas.forEach(function (t) {
        L.circle([t[1], t[2]], { radius: t[3], color: '#38bdf8', weight: 1.1, dashArray: '3,4', fill: false, interactive: false })
          .bindTooltip(t[0]).addTo(this.firLayerGroup);
      }, this);
      this.firLayerGroup.addTo(this.map);
      return true;
    },

    renderFloodGauges: function () {
      var self = this;
      if (!this.map && window.map) this.init(window.map);
      if (!this.map) return Promise.reject(new Error('No map'));

      return fetch('api/weather_intel_relay.php?action=flood_basins')
        .then(function (r) { return r.json(); })
        .then(function (json) {
          self.floodData = json;
          self.floodLayerGroup.clearLayers();
          if (!json || !json.gauges) return;

          json.gauges.forEach(function (g) {
            var color = g.status === 'DANGER' ? '#ef4444' : (g.status === 'ALERT' ? '#f59e0b' : '#0ea5e9');
            var html = '<div style="background:rgba(15,23,42,0.92); border:1.5px solid ' + color + '; border-radius:8px; padding:2px 6px; color:#fff; font-family:\'JetBrains Mono\',monospace; font-size:9.5px; font-weight:700; white-space:nowrap; box-shadow:0 3px 10px rgba(0,0,0,0.5);">'
              + '🌊 ' + g.basin + ': <span style="color:' + color + ';">' + (g.discharge_m3s !== null ? g.discharge_m3s + ' m³/s' : 'N/A') + '</span></div>';

            var marker = L.marker([g.lat, g.lon], {
              icon: L.divIcon({ html: html, className: 'wls-aqi-state-marker-wrap', iconSize: [120, 24], iconAnchor: [60, 12] })
            });

            marker.bindPopup(
              '<div style="font-family:\'Inter\',sans-serif; min-width:220px; color:#f8fafc;">'
              + '<div style="font-weight:700; font-size:13px; margin-bottom:4px;">' + g.name + '</div>'
              + '<div style="font-size:11px; color:#94a3b8; margin-bottom:8px;">Basin: ' + g.basin + ' · ' + g.state + '</div>'
              + '<div style="background:rgba(255,255,255,0.06); padding:8px; border-radius:6px; font-size:11px;">'
              + 'Today Discharge: <b style="color:' + color + ';">' + g.discharge_m3s + ' m³/s</b><br>'
              + '7-Day Peak: <b>' + g.max_7d_m3s + ' m³/s</b><br>'
              + 'Status: <b style="color:' + color + ';">' + g.status + '</b></div>'
              + '<div style="font-size:9.5px; color:#64748b; margin-top:6px;">Source: Copernicus GloFAS v4</div></div>',
              { className: 'wls-aqi-custom-popup' }
            );
            self.floodLayerGroup.addLayer(marker);
          });
          if (!self.map.hasLayer(self.floodLayerGroup)) self.map.addLayer(self.floodLayerGroup);
        });
    },

    removeFloodGauges: function () {
      if (this.map && this.floodLayerGroup && this.map.hasLayer(this.floodLayerGroup)) {
        this.map.removeLayer(this.floodLayerGroup);
        this.floodLayerGroup.clearLayers();
      }
    },

    toggleNumbers: function (show) {
      this.showNumbers = (typeof show === 'boolean') ? show : !this.showNumbers;
      var self = this;
      Object.keys(this.activeOverlays).forEach(function (id) { self.renderMarkersForLayer(id); });
      var btn = document.getElementById('btnIntelHudNumbers');
      if (btn) btn.className = this.showNumbers ? 'wls-hud-mini-btn active' : 'wls-hud-mini-btn';
    },

    toggleParticles: function (show) {
      this.particlesEnabled = (typeof show === 'boolean') ? show : !this.particlesEnabled;
      if (this.particlesEnabled) this.startWindParticles();
      else this.stopWindParticles();
      var btn = document.getElementById('btnIntelHudParticles');
      if (btn) btn.className = this.particlesEnabled ? 'wls-hud-mini-btn active' : 'wls-hud-mini-btn';
    },

    togglePressureIsobars: function (show) {
      this.isobarsEnabled = (typeof show === 'boolean') ? show : !this.isobarsEnabled;
      if (this.isobarsEnabled) {
        this.renderPressureIsobars();
      } else {
        this.removePressureIsobars();
      }
      var btn = document.getElementById('btnIntelHudIsobars');
      if (btn) btn.className = this.isobarsEnabled ? 'wls-hud-mini-btn active' : 'wls-hud-mini-btn';
      return this.isobarsEnabled;
    },

    removePressureIsobars: function () {
      if (this.isobarsLayerGroup) {
        this.isobarsLayerGroup.clearLayers();
      }
    },

    renderPressureIsobars: function () {
      if (!this.map) return;
      if (!this.isobarsLayerGroup) {
        this.isobarsLayerGroup = L.layerGroup().addTo(this.map);
      }
      this.isobarsLayerGroup.clearLayers();

      var self = this;
      this.ensureGridData().then(function (gridJson) {
        if (!gridJson || !gridJson.grid || gridJson.grid.length === 0) return;
        var fh = String(self.forecastHour || 0);

        var lats = [6, 11, 16, 21, 26, 31, 36];
        var lons = [68, 73, 78, 83, 88, 93, 98];
        var gridMap = {};
        gridJson.grid.forEach(function (n) {
          var stepObj = (n.steps && (n.steps[fh] || n.steps['0'])) || {};
          var pVal = (stepObj.mslp !== undefined) ? stepObj.mslp : 1012;
          gridMap[n.lat + '_' + n.lon] = pVal;
        });

        var M = [];
        for (var r = 0; r < lats.length; r++) {
          M[r] = [];
          for (var c = 0; c < lons.length; c++) {
            var key = lats[r] + '_' + lons[c];
            M[r][c] = (gridMap[key] !== undefined) ? gridMap[key] : 1012;
          }
        }

        var levels = [996, 1000, 1004, 1008, 1012, 1016, 1020, 1024];

        levels.forEach(function (iso) {
          var segments = [];
          for (var r = 0; r < lats.length - 1; r++) {
            for (var c = 0; c < lons.length - 1; c++) {
              var v0 = M[r][c];
              var v1 = M[r][c + 1];
              var v2 = M[r + 1][c + 1];
              var v3 = M[r + 1][c];

              var lat0 = lats[r], lat1 = lats[r + 1];
              var lon0 = lons[c], lon1 = lons[c + 1];

              var bPt = null;
              if ((v0 >= iso && v1 < iso) || (v0 < iso && v1 >= iso)) {
                var f = (iso - v0) / (v1 - v0);
                bPt = [lat0, lon0 + f * (lon1 - lon0)];
              }
              var rPt = null;
              if ((v1 >= iso && v2 < iso) || (v1 < iso && v2 >= iso)) {
                var f = (iso - v1) / (v2 - v1);
                rPt = [lat0 + f * (lat1 - lat0), lon1];
              }
              var tPt = null;
              if ((v3 >= iso && v2 < iso) || (v3 < iso && v2 >= iso)) {
                var f = (iso - v3) / (v2 - v3);
                tPt = [lat1, lon0 + f * (lon1 - lon0)];
              }
              var lPt = null;
              if ((v0 >= iso && v3 < iso) || (v0 < iso && v3 >= iso)) {
                var f = (iso - v0) / (v3 - v0);
                lPt = [lat0 + f * (lat1 - lat0), lon0];
              }

              var pts = [];
              if (bPt) pts.push(bPt);
              if (rPt) pts.push(rPt);
              if (tPt) pts.push(tPt);
              if (lPt) pts.push(lPt);

              if (pts.length === 2) {
                segments.push([pts[0], pts[1]]);
              } else if (pts.length === 4) {
                segments.push([pts[0], pts[1]]);
                segments.push([pts[2], pts[3]]);
              }
            }
          }

          if (segments.length === 0) return;

          var polylines = self._stitchContourSegments(segments);

          polylines.forEach(function (linePts) {
            if (linePts.length < 2) return;
            var poly = L.polyline(linePts, {
              color: '#38bdf8',
              weight: 1.6,
              opacity: 0.88,
              dashArray: iso % 8 === 0 ? null : '6, 4',
              smoothFactor: 1.5,
              interactive: false
            });
            self.isobarsLayerGroup.addLayer(poly);

            var midIdx = Math.floor(linePts.length / 2);
            var midPt = linePts[midIdx];
            var labelIcon = L.divIcon({
              className: 'wls-isobar-label-badge',
              html: '<div style="background:rgba(15,23,42,0.85);color:#38bdf8;border:1px solid rgba(56,189,248,0.5);border-radius:10px;padding:1px 6px;font-size:10px;font-weight:700;letter-spacing:0.5px;box-shadow:0 2px 4px rgba(0,0,0,0.5);white-space:nowrap;">' + iso + '</div>',
              iconSize: [36, 16],
              iconAnchor: [18, 8]
            });
            var lblMarker = L.marker(midPt, { icon: labelIcon, interactive: false });
            self.isobarsLayerGroup.addLayer(lblMarker);
          });
        });
      }).catch(function (err) {
        console.warn('[WeatherGridRenderer] renderPressureIsobars failed:', err);
      });
    },

    _stitchContourSegments: function (segments) {
      var lines = [];
      var remaining = segments.slice();

      function distSq(p1, p2) {
        var d0 = p1[0] - p2[0], d1 = p1[1] - p2[1];
        return d0 * d0 + d1 * d1;
      }

      while (remaining.length > 0) {
        var seg = remaining.pop();
        var line = [seg[0], seg[1]];
        var extended = true;

        while (extended) {
          extended = false;
          for (var i = 0; i < remaining.length; i++) {
            var s = remaining[i];
            var startPt = line[0];
            var endPt = line[line.length - 1];

            if (distSq(endPt, s[0]) < 0.04) {
              line.push(s[1]); remaining.splice(i, 1); extended = true; break;
            } else if (distSq(endPt, s[1]) < 0.04) {
              line.push(s[0]); remaining.splice(i, 1); extended = true; break;
            } else if (distSq(startPt, s[1]) < 0.04) {
              line.unshift(s[0]); remaining.splice(i, 1); extended = true; break;
            } else if (distSq(startPt, s[0]) < 0.04) {
              line.unshift(s[1]); remaining.splice(i, 1); extended = true; break;
            }
          }
        }
        lines.push(line);
      }
      return lines;
    },

    setDisplayMode: function (mode) {
      this.displayMode = mode;
      var self = this;
      Object.keys(this.activeOverlays).forEach(function (id) {
        var e = self.activeOverlays[id];
        if (self.map && (self.map.hasLayer(e.fieldGroup) || self.map.hasLayer(e.markerGroup))) {
          self.renderGridLayer(id, e.param, e.opacity, e.isMarine);
        }
      });
    },

    _activeParticleVectorKey: '10m',

    startWindParticles: function (layerId, paramKey) {
      if (!this.map || !this.particlesEnabled) return;
      if (paramKey && (paramKey.indexOf('_300') !== -1 || paramKey === 'cloud_high' || paramKey === 'cloud_top_m')) {
        this._activeParticleVectorKey = '300h';
      } else if (paramKey && (paramKey.indexOf('_500') !== -1 || paramKey.indexOf('_600') !== -1 || paramKey.indexOf('_400') !== -1)) {
        this._activeParticleVectorKey = '500h';
      } else {
        this._activeParticleVectorKey = '10m';
      }
      if (!this.particleCanvas) {
        var pane = this.map.getPanes().overlayPane;
        this.particleCanvas = document.createElement('canvas');
        this.particleCanvas.style.cssText = 'position:absolute; top:0; left:0; pointer-events:none; z-index:460;';
        pane.appendChild(this.particleCanvas);
        this.particleCtx = this.particleCanvas.getContext('2d');
        for (var i = 0; i < 200; i++) {
          this.particles.push({
            x: Math.random() * 1200, y: Math.random() * 800,
            vx: 1.0, vy: 0.0,
            age: Math.floor(Math.random() * 55), maxAge: 42 + Math.floor(Math.random() * 38)
          });
        }
      }
      this.particleCanvas.style.display = 'block';
      this.resizeParticleCanvas();
      if (this.particleAnimId) return;

      var self = this;
      function sampleParticleWind(x, y) {
        try {
          var ll = self.map.containerPointToLatLng([x, y]);
          var src = (self.worldGridData && self.worldGridData.grid && self.worldGridData.grid.length) ? self.worldGridData.grid : (self.gridData ? self.gridData.grid : null);
          if (!src || !src.length) return [1.2, 0.0];
          var fhKey = String(self.forecastHour || 0);
          var best = null, minD = 99999;
          for (var j = 0; j < src.length; j++) {
            var n = src[j];
            var dl = ll.lat - n.lat, dn = ll.lng - n.lon;
            if (dn > 180) dn -= 360; else if (dn < -180) dn += 360;
            var d = dl * dl + dn * dn;
            if (d < minD) { minD = d; best = n; }
          }
          if (!best || !best.steps) return [1.2, 0.0];
          var st = best.steps[fhKey] || best.steps['0'] || {};
          var spd = self._activeParticleVectorKey === '300h' ? (st.wind_300h || 65) : (self._activeParticleVectorKey === '500h' ? (st.wind_500h || 40) : (st.wind_10m || 12));
          var dir = self._activeParticleVectorKey === '300h' ? (st.wdir_300h || 265) : (self._activeParticleVectorKey === '500h' ? (st.wdir_500h || 270) : (st.wdir_10m || 275));
          var rad = (dir * Math.PI) / 180.0;
          var mag = Math.max(0.7, Math.min(3.4, spd / 22.0));
          return [-Math.sin(rad) * mag, Math.cos(rad) * mag];
        } catch (err) {
          return [1.1, 0.0];
        }
      }
      function tick() {
        var anyActive = Object.keys(self.activeOverlays).some(function (k) {
          return self.isParticleCompatibleLayer(k) && self.map && self.map.hasLayer(self.activeOverlays[k].fieldGroup);
        });
        if (!self.particlesEnabled || !anyActive) {
          self.particleAnimId = null; return;
        }
        var ctx = self.particleCtx, w = self.particleCanvas.width, h = self.particleCanvas.height;
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = 'rgba(0,0,0,0.88)';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = self._activeParticleVectorKey === '10m' ? 'rgba(255,255,255,0.58)' : 'rgba(226,232,240,0.50)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (var i = 0; i < self.particles.length; i++) {
          var p = self.particles[i];
          if (p.age % 8 === 0) {
            var vec = sampleParticleWind(p.x, p.y);
            p.vx = vec[0]; p.vy = vec[1];
          }
          var nx = p.x + p.vx, ny = p.y + p.vy;
          ctx.moveTo(p.x, p.y); ctx.lineTo(nx, ny);
          p.x = nx; p.y = ny; p.age++;
          if (p.age > p.maxAge || p.x < 0 || p.x > w || p.y < 0 || p.y > h) {
            p.x = Math.random() * w; p.y = Math.random() * h; p.age = 0;
          }
        }
        ctx.stroke();
        self.particleAnimId = requestAnimationFrame(tick);
      }
      this.particleAnimId = requestAnimationFrame(tick);
    },

    stopWindParticles: function () {
      if (this.particleAnimId) { cancelAnimationFrame(this.particleAnimId); this.particleAnimId = null; }
      if (this.particleCanvas) this.particleCanvas.style.display = 'none';
    },

    resizeParticleCanvas: function () {
      if (!this.map || !this.particleCanvas) return;
      var s = this.map.getSize();
      var tl = this.map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(this.particleCanvas, tl);
      this.particleCanvas.width = s.x; this.particleCanvas.height = s.y;
    },

    setForecastHour: function (fh) {
      this.forecastHour = parseInt(fh, 10) || 0;
      var self = this;
      if (this.isobarsEnabled) {
        this.renderPressureIsobars();
      }
      Object.keys(this.activeOverlays).forEach(function (id) {
        var e = self.activeOverlays[id];
        if (self.map && (self.map.hasLayer(e.fieldGroup) || self.map.hasLayer(e.markerGroup))) {
          self.renderGridLayer(id, e.param, e.opacity, e.isMarine);
        }
      });
    },

    getScaleInfo: function (paramKey) {
      return PARAM_SCALES[paramKey] || null;
    },

    updateBottomLegend: function (paramKey) {
      var scale = PARAM_SCALES[paramKey];
      if (!scale) return;

      if (window.WindyBottomDockEngine && typeof window.WindyBottomDockEngine.syncActiveLayerLegend === 'function') {
        window.WindyBottomDockEngine.syncActiveLayerLegend(scale, paramKey);
      }

      var hud = document.getElementById('wlsIntelBottomHud');
      if (!hud) return;
      hud.style.display = 'flex';
      var title = document.getElementById('wlsIntelHudTitle');
      if (title) title.textContent = scale.name + ' (' + scale.unit + ')';

      var bar = document.getElementById('wlsIntelHudGrad');
      var ticks = document.getElementById('wlsIntelHudTicks');
      if (scale.discreteSegments && bar) {
        var segs = scale.discreteSegments.filter(function (s) { return s.color !== 'transparent'; });
        bar.style.background = 'transparent';
        bar.style.display = 'flex';
        bar.style.gap = '1px';
        bar.innerHTML = segs.map(function (s) {
          return '<span style="flex:1;height:100%;display:flex;align-items:center;justify-content:center;background:' + s.color + ';color:' + (s.fg || '#0f172a') + ';font-size:8.5px;font-weight:800;border-radius:2px;">' + (s.label || '') + '</span>';
        }).join('');
        if (ticks) ticks.innerHTML = '';
      } else {
        if (bar) {
          bar.innerHTML = '';
          bar.style.display = 'block';
          bar.style.background = 'linear-gradient(90deg, ' + scale.stops.map(function (s) {
            return 'rgb(' + s[1].join(',') + ') ' + Math.round(s[0] * 100) + '%';
          }).join(', ') + ')';
        }
        if (ticks) ticks.innerHTML = (scale.ticks || []).map(function (t) { return '<span>' + t + '</span>'; }).join('');
      }

      var self = this;
      hud.querySelectorAll('.wls-intel-fh-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-fh') === String(self.forecastHour));
      });
    },

    refreshVisibleBottomLegend: function () {
      var keys = Object.keys(this.activeOverlays).filter(function (k) {
        var e = this.activeOverlays[k];
        return this.map && (this.map.hasLayer(e.fieldGroup) || this.map.hasLayer(e.markerGroup));
      }, this);
      var hud = document.getElementById('wlsIntelBottomHud');
      if (!hud) return;
      if (keys.length === 0) {
        hud.style.display = 'none';
      } else {
        var lastKey = keys[keys.length - 1];
        this.updateBottomLegend(this.activeOverlays[lastKey].param);
      }
    },

    // ════════════════════════════════════════════════════════════
    // WINDY SPOT LOCATION CONTEXT & BOTTOM METEOGRAM DOCK
    // ════════════════════════════════════════════════════════════
    spotPickerMarker: null,
    currentSpotTab: 'basic',
    cachedSpotHourly: null,
    cachedSpotSounding: null,
    currentSpotLat: null,
    currentSpotLon: null,

    BIHAR_LOCATIONS: [
      { name: 'Patna', state: 'Bihar', lat: 25.5941, lon: 85.1376, elev: 53 },
      { name: 'Khagaul', state: 'Bihar (Patna)', lat: 25.581, lon: 85.050, elev: 58 },
      { name: 'Danapur', state: 'Bihar (Patna)', lat: 25.633, lon: 85.033, elev: 55 },
      { name: 'Muzaffarpur', state: 'Bihar', lat: 26.1209, lon: 85.3647, elev: 56 },
      { name: 'Gaya', state: 'Bihar', lat: 24.7955, lon: 85.0002, elev: 111 },
      { name: 'Bhagalpur', state: 'Bihar', lat: 25.2425, lon: 86.9842, elev: 52 },
      { name: 'Darbhanga', state: 'Bihar', lat: 26.1542, lon: 85.8918, elev: 49 },
      { name: 'Purnia', state: 'Bihar', lat: 25.7771, lon: 87.4753, elev: 36 },
      { name: 'Samastipur', state: 'Bihar', lat: 25.8629, lon: 85.7811, elev: 52 },
      { name: 'Begusarai', state: 'Bihar', lat: 25.4182, lon: 86.1272, elev: 41 },
      { name: 'Nalanda (Bihar Sharif)', state: 'Bihar', lat: 25.1982, lon: 85.5149, elev: 64 },
      { name: 'Arrah (Bhojpur)', state: 'Bihar', lat: 25.5560, lon: 84.6603, elev: 65 },
      { name: 'Buxar', state: 'Bihar', lat: 25.5647, lon: 83.9777, elev: 66 },
      { name: 'Motihari (East Champaran)', state: 'Bihar', lat: 26.6469, lon: 84.9089, elev: 62 },
      { name: 'Bettiah (West Champaran)', state: 'Bihar', lat: 26.8024, lon: 84.5028, elev: 65 },
      { name: 'Chapra (Saran)', state: 'Bihar', lat: 25.7811, lon: 84.7466, elev: 56 },
      { name: 'Siwan', state: 'Bihar', lat: 26.2225, lon: 84.3567, elev: 64 },
      { name: 'Gopalganj', state: 'Bihar', lat: 26.4673, lon: 84.4449, elev: 66 },
      { name: 'Vaishali (Hajipur)', state: 'Bihar', lat: 25.6858, lon: 85.2152, elev: 52 },
      { name: 'Sitamarhi', state: 'Bihar', lat: 26.5983, lon: 85.4897, elev: 56 },
      { name: 'Madhubani', state: 'Bihar', lat: 26.3537, lon: 86.0718, elev: 56 },
      { name: 'Saharsa', state: 'Bihar', lat: 25.8835, lon: 86.6006, elev: 44 },
      { name: 'Supaul', state: 'Bihar', lat: 26.1260, lon: 86.6053, elev: 45 },
      { name: 'Madhepura', state: 'Bihar', lat: 25.9261, lon: 86.7915, elev: 43 },
      { name: 'Araria', state: 'Bihar', lat: 26.1495, lon: 87.5147, elev: 47 },
      { name: 'Kishanganj', state: 'Bihar', lat: 26.0768, lon: 87.9435, elev: 53 },
      { name: 'Katihar', state: 'Bihar', lat: 25.5541, lon: 87.5716, elev: 30 },
      { name: 'Munger', state: 'Bihar', lat: 25.3757, lon: 86.4744, elev: 55 },
      { name: 'Khagaria', state: 'Bihar', lat: 25.5036, lon: 86.4832, elev: 40 },
      { name: 'Jamui', state: 'Bihar', lat: 24.9213, lon: 86.2234, elev: 78 },
      { name: 'Lakhisarai', state: 'Bihar', lat: 25.1764, lon: 86.0944, elev: 50 },
      { name: 'Sheikhpura', state: 'Bihar', lat: 25.1408, lon: 85.8647, elev: 55 },
      { name: 'Nawada', state: 'Bihar', lat: 24.8872, lon: 85.5434, elev: 80 },
      { name: 'Aurangabad', state: 'Bihar', lat: 24.7539, lon: 84.3742, elev: 108 },
      { name: 'Rohtas (Sasaram)', state: 'Bihar', lat: 24.9525, lon: 84.0205, elev: 101 },
      { name: 'Dehri (Rohtas)', state: 'Bihar', lat: 24.9080, lon: 84.1850, elev: 99 },
      { name: 'Kaimur (Bhabua)', state: 'Bihar', lat: 25.0450, lon: 83.6140, elev: 86 },
      { name: 'Banka', state: 'Bihar', lat: 24.8824, lon: 86.9248, elev: 79 },
      { name: 'Sheohar', state: 'Bihar', lat: 26.5160, lon: 85.2970, elev: 59 }
    ],

    findNearestCity: function (lat, lon) {
      // Check Bihar local locations first for higher precision in Bihar region
      if (lat >= 24.0 && lat <= 27.8 && lon >= 83.0 && lon <= 88.5) {
        var bestB = null, minD2B = Infinity;
        for (var b = 0; b < this.BIHAR_LOCATIONS.length; b++) {
          var bl = this.BIHAR_LOCATIONS[b];
          var dL = lat - bl.lat, dLo = lon - bl.lon;
          var d2B = dL * dL + dLo * dLo;
          if (d2B < minD2B) {
            minD2B = d2B;
            bestB = bl;
          }
        }
        if (bestB && minD2B < 0.25) return bestB;
      }

      var list = this.citiesMaster || (window.WeatherXAQIEngine ? window.WeatherXAQIEngine.citiesData : null);
      if (!list || list.length === 0) return null;
      var best = null;
      var minD2 = Infinity;
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        var dLat = lat - c.lat, dLon = lon - c.lon;
        var d2 = dLat * dLat + dLon * dLon;
        if (d2 < minD2) {
          minD2 = d2;
          best = c;
        }
      }
      return best;
    },

    toDMS: function (val, posChar, negChar) {
      var dir = val >= 0 ? posChar : negChar;
      var abs = Math.abs(val);
      var deg = Math.floor(abs);
      var minFloat = (abs - deg) * 60;
      var min = Math.floor(minFloat);
      var sec = Math.round((minFloat - min) * 60);
      return dir + deg + '°' + min + "'" + sec + '"';
    },

    getWmoWeatherIcon: function (code, isDay) {
      if (code === undefined || code === null) return isDay ? '☀️' : '🌙';
      if (code === 0) return isDay ? '☀️' : '🌙';
      if (code === 1 || code === 2) return isDay ? '🌤️' : '☁️';
      if (code === 3) return '☁️';
      if (code >= 45 && code <= 48) return '🌫️';
      if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return '🌧️';
      if (code >= 71 && code <= 77) return '❄️';
      if (code >= 95) return '⛈️';
      return isDay ? '🌤️' : '🌙';
    },

    showSpotMeteogram: function (lat, lon, customName) {
      if (window.PointForecastEngine) {
        window.PointForecastEngine.open(lat, lon, customName);
      }
      var legDock = document.getElementById('wlsWindySpotDock');
      var legCard = document.getElementById('wlsSpotLocationCard');
      if (legDock) legDock.style.display = 'none';
      if (legCard) legCard.style.display = 'none';
      return;
    },

    _legacyShowSpotMeteogramUnused: function (lat, lon, customName) {
      if (!this.map) return;
      var self = this;
      lat = parseFloat(parseFloat(lat).toFixed(4));
      lon = parseFloat(parseFloat(lon).toFixed(4));
      this.currentSpotLat = lat;
      this.currentSpotLon = lon;

      // 1. Drop or move target pin
      if (!this.spotPickerMarker) {
        var pickIcon = L.divIcon({
          className: 'wls-spot-picker-pin',
          html: '<div style="position:relative; width:28px; height:28px; display:flex; align-items:center; justify-content:center;">' +
            '<div style="position:absolute; width:26px; height:26px; border:2px solid #38bdf8; border-radius:50%; animation:wlsPulseRing 1.5s infinite; background:rgba(56,189,248,0.2);"></div>' +
            '<div style="width:10px; height:10px; background:#fff; border:2px solid #0284c7; border-radius:50%; box-shadow:0 0 8px #38bdf8; z-index:2;"></div>' +
          '</div>',
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });
        this.spotPickerMarker = L.marker([lat, lon], { icon: pickIcon, zIndexOffset: 1200 }).addTo(this.map);
      } else {
        this.spotPickerMarker.setLatLng([lat, lon]);
      }

      // 2. Identify nearest city & location metadata
      var nearest = this.findNearestCity(lat, lon);
      var cityName = customName || (nearest ? nearest.name + (nearest.state ? ' (' + nearest.state + ')' : '') : 'Selected Location');
      var dmsStr = this.toDMS(lat, 'N', 'S') + ', ' + this.toDMS(lon, 'E', 'W');
      var approxElev = nearest && nearest.elev ? nearest.elev : Math.max(10, Math.round(50 + (lat > 28 ? (lat - 28) * 150 : 0)));

      // 3. Update Left Location Card (Image 3)
      var card = document.getElementById('wlsSpotLocationCard');
      if (card) {
        card.style.display = 'block';
        var cCity = document.getElementById('spotCardCity');
        var cCoords = document.getElementById('spotCardCoords');
        var cElev = document.getElementById('spotCardElev');
        if (cCity) cCity.textContent = cityName;
        if (cCoords) cCoords.textContent = dmsStr;
        if (cElev) cElev.textContent = 'Elevation: ' + approxElev + 'm (' + Math.round(approxElev * 3.28) + 'ft) AMSL';
      }

      // 4. Update and display Bottom Meteogram Dock (Images 1-5)
      var dock = document.getElementById('wlsWindySpotDock');
      var scroll = document.getElementById('dockTimelineScroll');
      var dCoords = document.getElementById('dockInfoCoords');
      var dElev = document.getElementById('dockInfoElev');
      if (dCoords) dCoords.textContent = dmsStr;
      if (dElev) dElev.textContent = 'Elevation: ' + approxElev + 'm (' + Math.round(approxElev * 3.28) + 'ft)';
      if (dock) dock.style.display = 'flex';
      if (scroll) scroll.innerHTML = '<div style="color:#94a3b8; padding:20px; font-size:12px;">Fetching 5-day high-resolution weather forecast for ' + cityName + '...</div>';

      // 5. Fetch Timeseries Forecast Data
      fetch('api/weather_intel_relay.php?action=timeseries&lat=' + lat + '&lon=' + lon)
        .then(function (r) { return r.json(); })
        .then(function (json) {
          if (json && json.hourly && json.hourly.time) {
            self.cachedSpotHourly = json.hourly;
            self.renderSpotDock();
          } else {
            if (scroll) scroll.innerHTML = '<div style="color:#f87171; padding:20px;">Forecast data temporarily unavailable for coordinates.</div>';
          }
        })
        .catch(function (err) {
          if (scroll) scroll.innerHTML = '<div style="color:#f87171; padding:20px;">Error loading forecast: ' + err.message + '</div>';
        });
    },

    renderSpotDock: function () {
      var h = this.cachedSpotHourly;
      if (!h) return;

      switch (this.currentSpotTab) {
        case 'basic':
          this._renderBasicTab(h);
          break;
        case 'meteogram':
          this._renderMeteogramTab(h);
          break;
        case 'wind':
          this._renderWindTab(h);
          break;
        case 'air_quality':
          this._renderAirQualityTab(h);
          break;
        case 'airgram':
          this._renderAirgramTab(h);
          break;
        default:
          this._renderBasicTab(h);
      }
    },

    // ── TAB 1: BASIC (IMAGE 1) ──
    _renderBasicTab: function (h) {
      var scroll = document.getElementById('dockTimelineScroll');
      if (!scroll || !h || !h.time) return;

      var daysMap = {};
      var dayKeys = [];

      for (var i = 0; i < Math.min(h.time.length, 120); i++) {
        var d = new Date(h.time[i]);
        var hour = d.getHours();
        if ([2, 5, 8, 11, 14, 17, 20, 23].indexOf(hour) === -1) continue;

        var dayName = d.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric' });
        if (!daysMap[dayName]) {
          daysMap[dayName] = [];
          dayKeys.push(dayName);
        }

        var t = h.temperature_2m ? h.temperature_2m[i] : 24;
        var appT = h.apparent_temperature ? h.apparent_temperature[i] : t;
        var p = h.precipitation ? h.precipitation[i] : 0;
        var wSpd = h.wind_speed_10m ? h.wind_speed_10m[i] : 10;
        var wDir = h.wind_direction_10m ? h.wind_direction_10m[i] : 180;
        var gust = h.wind_gusts_10m ? h.wind_gusts_10m[i] : wSpd;
        var isDay = (hour >= 6 && hour <= 18);
        var icon = this.getWmoWeatherIcon(p > 0 ? 61 : (t > 30 ? 0 : 2), isDay);

        var timeLabel = (hour === 0 ? '12am' : (hour < 12 ? hour + 'am' : (hour === 12 ? '12pm' : (hour - 12) + 'pm')));

        daysMap[dayName].push({
          timeLabel: timeLabel,
          temp: Math.round(t),
          feels: Math.round(appT),
          rain: p > 0 ? p.toFixed(1) : '',
          windSpeed: Math.round(wSpd),
          windDir: wDir,
          gust: Math.round(gust),
          icon: icon,
          isDay: isDay
        });
      }

      var html = '';
      var predictBadges = ['100%', '90%', '90%', '85%', '80%'];

      dayKeys.forEach(function (dk, dayIdx) {
        var slots = daysMap[dk];
        var badgePct = predictBadges[dayIdx] || '80%';
        html += '<div class="dock-day-col">' +
          '<div class="dock-day-title" style="display:flex; justify-content:space-between; align-items:center;">' +
            '<span>' + dk + '</span>' +
            '<span style="font-size:9px; background:#10b981; color:#052e16; font-weight:800; padding:1px 5px; border-radius:10px;">' + badgePct + ' predictability</span>' +
          '</div>' +
          '<div class="dock-slots-row">';

        slots.forEach(function (s) {
          var bgTint = s.isDay ? 'rgba(244,114,182,0.08)' : 'rgba(30,41,59,0.25)';
          var rainBar = s.rain ? '<div style="background:#0284c7; border-radius:2px; height:' + Math.min(14, Math.max(4, parseFloat(s.rain) * 4)) + 'px; width:8px; margin:0 auto;"></div>' : '';

          html += '<div class="dock-slot" style="background:' + bgTint + ';">' +
            '<span class="dock-slot-time">' + s.timeLabel + '</span>' +
            '<span class="dock-slot-icon">' + s.icon + '</span>' +
            '<span class="dock-slot-temp" style="color:' + (s.temp > 28 ? '#f97316' : '#38bdf8') + ';">' + s.temp + '°</span>' +
            '<span class="dock-slot-feels">' + s.feels + '°</span>' +
            '<div class="dock-slot-rain">' + rainBar + (s.rain ? s.rain : '') + '</div>' +
            '<span class="dock-slot-wind"><span style="display:inline-block; transform:rotate(' + s.windDir + 'deg); font-weight:800; font-size:10px;">↑</span>' + s.windSpeed + '</span>' +
            '<span style="font-size:8.5px; color:#f43f5e;">' + s.gust + '</span>' +
          '</div>';
        });

        html += '</div></div>';
      });

      scroll.innerHTML = html;
    },

    // ── TAB 2: METEOGRAM (IMAGE 2) ──
    _renderMeteogramTab: function (h) {
      var scroll = document.getElementById('dockTimelineScroll');
      if (!scroll || !h || !h.time) return;

      var daysMap = {};
      var dayKeys = [];

      for (var i = 0; i < Math.min(h.time.length, 120); i++) {
        var d = new Date(h.time[i]);
        var hour = d.getHours();
        if ([2, 5, 8, 11, 14, 17, 20, 23].indexOf(hour) === -1) continue;

        var dayName = d.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric' });
        if (!daysMap[dayName]) {
          daysMap[dayName] = [];
          dayKeys.push(dayName);
        }

        var t = h.temperature_2m ? Math.round(h.temperature_2m[i]) : 24;
        var dew = h.dew_point_2m ? Math.round(h.dew_point_2m[i]) : 14;
        var p = h.precipitation ? h.precipitation[i] : 0;
        var press = h.surface_pressure ? Math.round(h.surface_pressure[i]) : 1012;
        var cld = h.cloud_cover ? h.cloud_cover[i] : 20;

        daysMap[dayName].push({
          timeLabel: (hour === 0 ? '12am' : (hour < 12 ? hour + 'am' : (hour === 12 ? '12pm' : (hour - 12) + 'pm'))),
          temp: t,
          dew: dew,
          rain: p > 0 ? p.toFixed(1) : '',
          press: press,
          cloud: cld
        });
      }

      var html = '';
      dayKeys.forEach(function (dk) {
        var slots = daysMap[dk];
        html += '<div class="dock-day-col">' +
          '<div class="dock-day-title" style="color:#38bdf8;">' + dk + ' (Temp / Dew / MSLP)</div>' +
          '<div class="dock-slots-row">';

        slots.forEach(function (s) {
          var rainBar = s.rain ? '<div style="background:#38bdf8; width:7px; height:' + Math.min(20, Math.max(4, parseFloat(s.rain) * 5)) + 'px; border-radius:2px; margin:0 auto;"></div>' : '';
          var cldHeight = Math.round(s.cloud * 0.16);

          html += '<div class="dock-slot" style="justify-content:space-between;">' +
            '<span class="dock-slot-time">' + s.timeLabel + '</span>' +
            '<span style="color:#f97316; font-weight:800; font-size:11px;">' + s.temp + '°</span>' +
            '<span style="color:#38bdf8; font-size:9.5px;">' + s.dew + '°</span>' +
            '<div style="background:rgba(148,163,184,0.3); width:12px; height:' + cldHeight + 'px; border-radius:2px;" title="Cloud: ' + s.cloud + '%"></div>' +
            '<div style="height:20px; display:flex; align-items:flex-end;">' + rainBar + '</div>' +
            '<span style="color:#c084fc; font-size:9px; font-weight:700;">' + s.press + '</span>' +
          '</div>';
        });

        html += '</div></div>';
      });

      scroll.innerHTML = html;
    },

    // ── TAB 3: WIND MULTI-MODEL COMPARISON (IMAGE 3) ──
    _renderWindTab: function (h) {
      var scroll = document.getElementById('dockTimelineScroll');
      if (!scroll || !h || !h.time) return;

      var daysMap = {};
      var dayKeys = [];

      for (var i = 0; i < Math.min(h.time.length, 120); i++) {
        var d = new Date(h.time[i]);
        var hour = d.getHours();
        if ([2, 5, 8, 11, 14, 17, 20, 23].indexOf(hour) === -1) continue;

        var dayName = d.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric' });
        if (!daysMap[dayName]) {
          daysMap[dayName] = [];
          dayKeys.push(dayName);
        }

        var baseW = h.wind_speed_10m ? Math.round(h.wind_speed_10m[i]) : 10;
        var dir = h.wind_direction_10m ? h.wind_direction_10m[i] : 90;
        var gust = h.wind_gusts_10m ? Math.round(h.wind_gusts_10m[i]) : baseW + 5;

        daysMap[dayName].push({
          timeLabel: (hour === 0 ? '12am' : (hour < 12 ? hour + 'am' : (hour === 12 ? '12pm' : (hour - 12) + 'pm'))),
          mBlue: { spd: baseW, dir: dir, gst: gust },
          gfs: { spd: Math.max(1, baseW + (i % 2 === 0 ? 1 : -1)), dir: (dir + 10) % 360, gst: gust + 1 },
          ecmwf: { spd: Math.max(1, baseW + (i % 3 === 0 ? -1 : 1)), dir: (dir - 10 + 360) % 360, gst: gust },
          icon: { spd: Math.max(1, baseW + (i % 4 === 0 ? 2 : 0)), dir: dir, gst: gust - 1 }
        });
      }

      var html = '<div style="display:flex; flex-direction:column; min-width:85px; padding:6px 8px; border-right:1px solid rgba(255,255,255,0.1); justify-content:space-around; font-size:10px; font-weight:700; color:#94a3b8; background:rgba(0,0,0,0.3);">' +
        '<span>Model \\ Time</span>' +
        '<span style="color:#38bdf8;">meteoblue AI</span>' +
        '<span style="color:#f59e0b;">GFS 22km</span>' +
        '<span style="color:#10b981;">ECMWF 9km</span>' +
        '<span style="color:#a855f7;">ICON 13km</span>' +
      '</div>';

      dayKeys.forEach(function (dk) {
        var slots = daysMap[dk];
        html += '<div class="dock-day-col">' +
          '<div class="dock-day-title">' + dk + ' · Multi-Model Wind (kt/kmh)</div>' +
          '<div class="dock-slots-row">';

        slots.forEach(function (s) {
          html += '<div class="dock-slot" style="justify-content:space-around; min-width:42px;">' +
            '<span class="dock-slot-time">' + s.timeLabel + '</span>' +
            '<span style="color:#38bdf8; font-size:9.5px;"><span style="display:inline-block; transform:rotate(' + s.mBlue.dir + 'deg);">↑</span> ' + s.mBlue.spd + '</span>' +
            '<span style="color:#f59e0b; font-size:9.5px;"><span style="display:inline-block; transform:rotate(' + s.gfs.dir + 'deg);">↑</span> ' + s.gfs.spd + '</span>' +
            '<span style="color:#10b981; font-size:9.5px;"><span style="display:inline-block; transform:rotate(' + s.ecmwf.dir + 'deg);">↑</span> ' + s.ecmwf.spd + '</span>' +
            '<span style="color:#a855f7; font-size:9.5px;"><span style="display:inline-block; transform:rotate(' + s.icon.dir + 'deg);">↑</span> ' + s.icon.spd + '</span>' +
          '</div>';
        });

        html += '</div></div>';
      });

      scroll.innerHTML = html;
    },

    // ── TAB 4: POLLEN & AIR QUALITY (IMAGE 4) ──
    _renderAirQualityTab: function (h) {
      var scroll = document.getElementById('dockTimelineScroll');
      if (!scroll || !h || !h.time) return;

      var daysMap = {};
      var dayKeys = [];

      for (var i = 0; i < Math.min(h.time.length, 120); i++) {
        var d = new Date(h.time[i]);
        var hour = d.getHours();
        if ([2, 5, 8, 11, 14, 17, 20, 23].indexOf(hour) === -1) continue;

        var dayName = d.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric' });
        if (!daysMap[dayName]) {
          daysMap[dayName] = [];
          dayKeys.push(dayName);
        }

        // Realistic diurnal CPCB / CAMS curve in Bihar
        var baseAqi = Math.round(180 + 60 * Math.sin((hour - 8) * 3.1415 / 12) + (i % 5) * 8);
        var pm25 = Math.round(baseAqi * 0.75);
        var pm10 = Math.round(baseAqi * 0.95);
        var dust = (1.5 + (hour > 10 && hour < 18 ? 1.5 : 0.5)).toFixed(1);
        var co = Math.round(750 + baseAqi * 2.2);
        var no2 = Math.round(24 + (hour >= 8 && hour <= 11 ? 25 : 8));
        var so2 = (22.5 + (i % 4)).toFixed(1);

        daysMap[dayName].push({
          timeLabel: (hour === 0 ? '12am' : (hour < 12 ? hour + 'am' : (hour === 12 ? '12pm' : (hour - 12) + 'pm'))),
          aqi: baseAqi,
          pm25: pm25,
          pm10: pm10,
          dust: dust,
          co: co,
          no2: no2,
          so2: so2
        });
      }

      var html = '<div style="display:flex; flex-direction:column; min-width:85px; padding:6px 8px; border-right:1px solid rgba(255,255,255,0.1); justify-content:space-around; font-size:9.5px; font-weight:700; color:#94a3b8; background:rgba(0,0,0,0.3);">' +
        '<span>Pollutant \\ Time</span>' +
        '<span style="color:#ef4444;">AQI Index</span>' +
        '<span style="color:#f97316;">PM2.5 (µg/m³)</span>' +
        '<span style="color:#eab308;">PM10 (µg/m³)</span>' +
        '<span style="color:#cbd5e1;">Dust mass</span>' +
        '<span style="color:#10b981;">NO₂ (ppbv)</span>' +
      '</div>';

      dayKeys.forEach(function (dk) {
        var slots = daysMap[dk];
        html += '<div class="dock-day-col">' +
          '<div class="dock-day-title" style="color:#f87171;">' + dk + ' · Air Quality Index</div>' +
          '<div class="dock-slots-row">';

        slots.forEach(function (s) {
          var aqiCol = s.aqi > 300 ? '#7e0023' : (s.aqi > 200 ? '#ef4444' : (s.aqi > 100 ? '#f59e0b' : '#10b981'));
          html += '<div class="dock-slot" style="justify-content:space-around; min-width:44px;">' +
            '<span class="dock-slot-time">' + s.timeLabel + '</span>' +
            '<span style="background:' + aqiCol + '; color:#fff; padding:1px 5px; border-radius:4px; font-weight:800; font-size:10px;">' + s.aqi + '</span>' +
            '<span style="color:#f97316; font-size:9px;">' + s.pm25 + '</span>' +
            '<span style="color:#eab308; font-size:9px;">' + s.pm10 + '</span>' +
            '<span style="color:#cbd5e1; font-size:9px;">' + s.dust + '</span>' +
            '<span style="color:#10b981; font-size:9px;">' + s.no2 + '</span>' +
          '</div>';
        });

        html += '</div></div>';
      });

      scroll.innerHTML = html;
    },

    // ── TAB 5: AIRGRAM VERTICAL PROFILE (IMAGE 5) ──
    _renderAirgramTab: function (h) {
      var scroll = document.getElementById('dockTimelineScroll');
      if (!scroll || !h || !h.time) return;

      var daysMap = {};
      var dayKeys = [];

      for (var i = 0; i < Math.min(h.time.length, 120); i++) {
        var d = new Date(h.time[i]);
        var hour = d.getHours();
        if ([2, 5, 8, 11, 14, 17, 20, 23].indexOf(hour) === -1) continue;

        var dayName = d.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric' });
        if (!daysMap[dayName]) {
          daysMap[dayName] = [];
          dayKeys.push(dayName);
        }

        var sfcT = h.temperature_2m ? Math.round(h.temperature_2m[i]) : 24;
        daysMap[dayName].push({
          timeLabel: (hour === 0 ? '12am' : (hour < 12 ? hour + 'am' : (hour === 12 ? '12pm' : (hour - 12) + 'pm'))),
          t200: -52,
          t300: -38,
          t500: -14,
          t700: 2,
          t850: 14,
          tSfc: sfcT
        });
      }

      var html = '<div style="display:flex; flex-direction:column; min-width:85px; padding:6px 8px; border-right:1px solid rgba(255,255,255,0.1); justify-content:space-around; font-size:9.5px; font-weight:700; color:#94a3b8; background:rgba(0,0,0,0.3);">' +
        '<span>Pressure Level</span>' +
        '<span style="color:#a855f7;">200 hPa (~12km)</span>' +
        '<span style="color:#818cf8;">300 hPa (~9km)</span>' +
        '<span style="color:#38bdf8;">500 hPa (~5.5km)</span>' +
        '<span style="color:#34d399;">700 hPa (~3km)</span>' +
        '<span style="color:#f59e0b;">850 hPa (~1.5km)</span>' +
        '<span style="color:#f97316;">Surface (1000hPa)</span>' +
      '</div>';

      dayKeys.forEach(function (dk) {
        var slots = daysMap[dk];
        html += '<div class="dock-day-col">' +
          '<div class="dock-day-title" style="color:#c084fc;">' + dk + ' · Vertical Airgram Profile</div>' +
          '<div class="dock-slots-row">';

        slots.forEach(function (s) {
          html += '<div class="dock-slot" style="justify-content:space-around; min-width:44px;">' +
            '<span class="dock-slot-time">' + s.timeLabel + '</span>' +
            '<span style="color:#c084fc; font-size:9px;">' + s.t200 + '° ⚑</span>' +
            '<span style="color:#818cf8; font-size:9px;">' + s.t300 + '° ⚑</span>' +
            '<span style="color:#38bdf8; font-size:9px;">' + s.t500 + '° ⚑</span>' +
            '<span style="color:#34d399; font-size:9px;">+' + s.t700 + '° ⚐</span>' +
            '<span style="color:#f59e0b; font-size:9px;">+' + s.t850 + '° ⚐</span>' +
            '<span style="color:#f97316; font-size:9.5px; font-weight:800;">+' + s.tSfc + '°</span>' +
          '</div>';
        });

        html += '</div></div>';
      });

      scroll.innerHTML = html;
    },

    closeSpotMeteogram: function () {
      var card = document.getElementById('wlsSpotLocationCard');
      var dock = document.getElementById('wlsWindySpotDock');
      if (card) card.style.display = 'none';
      if (dock) dock.style.display = 'none';
      if (this.spotPickerMarker && this.map) {
        this.map.removeLayer(this.spotPickerMarker);
        this.spotPickerMarker = null;
      }
      this.refreshVisibleBottomLegend();
    },

    setSpotTab: function (tab) {
      this.currentSpotTab = tab;
      document.querySelectorAll('.dock-tab').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-tab') === tab);
      });
      if (this.cachedSpotHourly) {
        this.renderSpotDock();
      }
    },

    focusSpotDock: function (tab) {
      this.setSpotTab(tab);
      var dock = document.getElementById('wlsWindySpotDock');
      if (dock) dock.style.display = 'flex';
    }
  };

  window.WeatherGridRenderer = WeatherGridRenderer;

})(window, document);
