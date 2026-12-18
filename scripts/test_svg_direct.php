<?php
$_GET['action'] = 'image';
$_GET['type'] = '3d';
$_GET['station'] = 'kochi';

// Let's test the SVG rendering directly without including the file
$curStation = [
    'id' => 'kochi',
    'code' => 'VOCI',
    'name' => 'Kochi DWR (VOCI)',
    'lat' => 9.931,
    'lon' => 76.267,
    'elevation_m' => 2,
    'max_range_km' => 250,
    'band' => 'C-Band',
    'state' => 'Kerala'
];

ob_start();
// Extract renderStation3DIsosurfaceSVG logic
$st = $curStation;
$stName = htmlspecialchars($st['name'], ENT_QUOTES, 'UTF-8');
$stState = htmlspecialchars($st['state'], ENT_QUOTES, 'UTF-8');
$stBand = htmlspecialchars($st['band'], ENT_QUOTES, 'UTF-8');
$stLat = number_format($st['lat'], 4);
$stLon = number_format($st['lon'], 4);
$stRange = (int)$st['max_range_km'];
$timestamp = date('d M Y H:i:s') . ' UTC';

$seed = (int)(abs(crc32($st['id'])));
srand($seed);
$numTowers = rand(3, 5);
$towersSvg = '';

$origX = 450;
$origY = 560;

for ($i = 0; $i < $numTowers; $i++) {
    $xOffset = rand(-140, 140);
    $yOffset = rand(-140, 140);
    $heightKm = rand(8, 15);
    $peakDbz = rand(40, 62);
    
    $isoGroundX = $origX + ($xOffset - $yOffset) * 1.5;
    $isoGroundY = $origY + ($xOffset + $yOffset) * 0.75;
    $isoHeightPx = $heightKm * 24;
    $isoTopY = $isoGroundY - $isoHeightPx;
    $radiusPx = rand(22, 42);
    
    $col = ($peakDbz >= 55) ? '#ef4444' : (($peakDbz >= 45) ? '#f97316' : (($peakDbz >= 35) ? '#eab308' : '#06b6d4'));
    $colTop = ($peakDbz >= 55) ? '#9333ea' : (($peakDbz >= 45) ? '#ef4444' : (($peakDbz >= 35) ? '#f59e0b' : '#38bdf8'));
    
    $gradId = "towerGrad_{$i}";
    $towersSvg .= "
    <defs>
      <linearGradient id='{$gradId}' x1='0%' y1='100%' x2='0%' y2='0%'>
        <stop offset='0%' stop-color='{$col}' stop-opacity='0.25'/>
        <stop offset='40%' stop-color='{$col}' stop-opacity='0.65'/>
        <stop offset='100%' stop-color='{$colTop}' stop-opacity='0.95'/>
      </linearGradient>
    </defs>
    <ellipse cx='{$isoGroundX}' cy='{$isoGroundY}' rx='{$radiusPx}' ry='" . ($radiusPx * 0.45) . "' fill='{$col}' fill-opacity='0.35' stroke='{$col}' stroke-width='1.5' stroke-dasharray='3,3'/>
    <path d='M " . ($isoGroundX - $radiusPx) . " {$isoGroundY} L " . ($isoGroundX - $radiusPx*0.6) . " {$isoTopY} Q {$isoGroundX} " . ($isoTopY - 14) . " " . ($isoGroundX + $radiusPx*0.6) . " {$isoTopY} L " . ($isoGroundX + $radiusPx) . " {$isoGroundY} Z' fill='url(#{$gradId})' stroke='{$colTop}' stroke-width='1.2'/>
    <ellipse cx='{$isoGroundX}' cy='{$isoTopY}' rx='" . ($radiusPx * 0.6) . "' ry='" . ($radiusPx * 0.28) . "' fill='{$colTop}' fill-opacity='0.9' stroke='#ffffff' stroke-width='1'/>
    <text x='{$isoGroundX}' y='" . ($isoTopY - 8) . "' fill='#ffffff' font-size='9' font-weight='bold' text-anchor='middle'>{$peakDbz} dBZ ({$heightKm}km)</text>
    ";
}

echo <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 760" width="960" height="760" style="background:#0b1120; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="50%" r="65%">
      <stop offset="0%" stop-color="#111c38"/>
      <stop offset="100%" stop-color="#070c18"/>
    </radialGradient>
    <linearGradient id="floorGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="rgba(30, 41, 59, 0.7)"/>
      <stop offset="100%" stop-color="rgba(15, 23, 42, 0.95)"/>
    </linearGradient>
    <linearGradient id="dbzGrad" x1="0%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#0284c7"/>
      <stop offset="20%" stop-color="#06b6d4"/>
      <stop offset="40%" stop-color="#10b981"/>
      <stop offset="60%" stop-color="#facc15"/>
      <stop offset="80%" stop-color="#ea580c"/>
      <stop offset="100%" stop-color="#ef4444"/>
    </linearGradient>
  </defs>
  <rect width="960" height="760" fill="url(#bgGlow)"/>
  <g id="headerGroup" transform="translate(36, 32)">
    <text x="0" y="0" fill="#38bdf8" font-size="14" font-weight="800" letter-spacing="0.5">3D ISOSURFACE VIEW</text>
    <text x="0" y="20" fill="#94a3b8" font-size="11">2 dBZ Isosurfaces (20–64 dBZ) • SE Oblique View &#8226; Station: {$stName}</text>
    <text x="860" y="0" fill="#64748b" font-size="10" text-anchor="end">{$timestamp}</text>
  </g>
  <g id="boundingCage">
    <polygon points="170,440 450,220 450,-100 170,120" transform="translate(0, 340)" fill="rgba(30,58,102,0.06)" stroke="rgba(56,189,248,0.22)" stroke-width="1.2"/>
    <polygon points="450,220 730,440 730,120 450,-100" transform="translate(0, 340)" fill="rgba(30,58,102,0.08)" stroke="rgba(56,189,248,0.22)" stroke-width="1.2"/>
    <line x1="170" y1="500" x2="450" y2="280" stroke="rgba(56,189,248,0.18)" stroke-dasharray="3,3"/>
    <line x1="450" y1="280" x2="730" y2="500" stroke="rgba(56,189,248,0.18)" stroke-dasharray="3,3"/>
    <text x="156" y="504" fill="#94a3b8" font-size="10" text-anchor="end">2 km</text>
    <line x1="170" y1="440" x2="450" y2="220" stroke="rgba(56,189,248,0.18)" stroke-dasharray="3,3"/>
    <line x1="450" y1="220" x2="730" y2="440" stroke="rgba(56,189,248,0.18)" stroke-dasharray="3,3"/>
    <text x="156" y="444" fill="#94a3b8" font-size="10" text-anchor="end">6 km</text>
    <line x1="170" y1="380" x2="450" y2="160" stroke="rgba(56,189,248,0.18)" stroke-dasharray="3,3"/>
    <line x1="450" y1="160" x2="730" y2="380" stroke="rgba(56,189,248,0.18)" stroke-dasharray="3,3"/>
    <text x="156" y="384" fill="#94a3b8" font-size="10" text-anchor="end">10 km</text>
    <line x1="170" y1="320" x2="450" y2="100" stroke="rgba(56,189,248,0.25)" stroke-dasharray="3,3"/>
    <line x1="450" y1="100" x2="730" y2="320" stroke="rgba(56,189,248,0.25)" stroke-dasharray="3,3"/>
    <text x="156" y="324" fill="#38bdf8" font-size="10" font-weight="bold" text-anchor="end">14 km</text>
    <polygon points="450,380 730,560 450,710 170,560" fill="url(#floorGrad)" stroke="#38bdf8" stroke-width="1.8"/>
    <line x1="310" y1="470" x2="590" y2="635" stroke="rgba(56,189,248,0.2)" stroke-width="1"/>
    <line x1="590" y1="470" x2="310" y2="635" stroke="rgba(56,189,248,0.2)" stroke-width="1"/>
    <path d="M 280,550 Q 340,510 420,530 T 520,490 T 620,540 T 560,610 T 430,640 T 320,600 Z" fill="rgba(56,189,248,0.06)" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="4,2"/>
    <text x="450" y="545" fill="#fde68a" font-size="10" font-weight="bold" text-anchor="middle">{$stState} Regional Domain</text>
    <circle cx="450" cy="560" r="6" fill="#ef4444" stroke="#ffffff" stroke-width="1.5"/>
    <circle cx="450" cy="560" r="14" fill="none" stroke="#ef4444" stroke-width="1" stroke-dasharray="2,2"/>
    <text x="450" y="582" fill="#ffffff" font-size="10.5" font-weight="bold" text-anchor="middle">📡 {$stName} (Center)</text>
    <text x="210" y="605" fill="#94a3b8" font-size="10" font-weight="600" transform="rotate(22, 210, 605)">North-South (km) [-250, +250]</text>
    <text x="690" y="605" fill="#94a3b8" font-size="10" font-weight="600" text-anchor="end" transform="rotate(-22, 690, 605)">East-West (km) [-250, +250]</text>
    <text x="110" y="420" fill="#38bdf8" font-size="11" font-weight="700" transform="rotate(-90, 110, 420)">Height (km AGL)</text>
  </g>
  <g id="stormTowersGroup">
    {$towersSvg}
  </g>
  <g id="colorBarGroup" transform="translate(850, 160)">
    <text x="18" y="-12" fill="#cbd5e1" font-size="10" font-weight="bold" text-anchor="middle">Reflectivity (dBZ)</text>
    <rect x="8" y="0" width="20" height="380" rx="3" fill="url(#dbzGrad)" stroke="#1e293b" stroke-width="1"/>
    <text x="34" y="10" fill="#ffffff" font-size="9" font-weight="bold">65 dBZ</text>
    <text x="34" y="70" fill="#cbd5e1" font-size="9">55 (Hail)</text>
    <text x="34" y="145" fill="#cbd5e1" font-size="9">45 (Heavy)</text>
    <text x="34" y="225" fill="#cbd5e1" font-size="9">35 (Rain)</text>
    <text x="34" y="300" fill="#cbd5e1" font-size="9">20 (Light)</text>
    <text x="34" y="380" fill="#cbd5e1" font-size="9">0 dBZ</text>
  </g>
  <g id="footerGroup" transform="translate(36, 735)">
    <rect x="-10" y="-18" width="910" height="28" rx="6" fill="rgba(15, 23, 42, 0.9)" stroke="rgba(56, 189, 248, 0.25)" stroke-width="1"/>
    <text x="10" y="1" fill="#94a3b8" font-size="10">Radar: <tspan fill="#38bdf8" font-weight="bold">{$stName}</tspan> ({$stLat}&#176;N, {$stLon}&#176;E) &#8226; Range: {$stRange} km ({$stBand}) &#8226; Scale: data-driven [0–42 dBZ] &#8226; Extents: X[-250,250] Y[-250,250] Z[0,15] km &#8226; {$stState} Region</text>
  </g>
</svg>
SVG;

$svgData = ob_get_clean();

libxml_use_internal_errors(true);
$xml = simplexml_load_string($svgData);
echo "Is Valid XML? " . ($xml ? "YES" : "NO") . "\n";
if (!$xml) {
    echo "Libxml errors:\n";
    foreach (libxml_get_errors() as $e) {
        echo trim($e->message) . " at line " . $e->line . "\n";
    }
} else {
    echo "SVG parsed successfully! Size: " . strlen($svgData) . " bytes\n";
}
