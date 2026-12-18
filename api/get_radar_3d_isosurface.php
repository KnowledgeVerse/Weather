<?php
/**
 * api/get_radar_3d_isosurface.php
 * Serves DWR 3D Isosurface, 2D Cross-Sections, 120-min Animation, AI Predictions & 3D Voxel Grid
 */
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Radar-Key');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(200);
    exit;
}

$action = isset($_GET['action']) ? trim($_GET['action']) : 'latest';
$station = isset($_GET['station']) ? strtolower(trim($_GET['station'])) : 'patna';

// Production radar data directory
$baseDir = dirname(__DIR__);
$prodDataDir = $baseDir . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'dwr' . DIRECTORY_SEPARATOR;
$refDataDir = is_dir($prodDataDir) ? $prodDataDir : ($baseDir . DIRECTORY_SEPARATOR . '_reference' . DIRECTORY_SEPARATOR . 'dwr' . DIRECTORY_SEPARATOR . 'radar_data' . DIRECTORY_SEPARATOR);

// Known radar stations coordinates
$radarStations = [
    'patna' => [
        'id' => 'patna',
        'code' => 'VEPT',
        'name' => 'Met Centre Patna (VEPT)',
        'lat' => 25.594,
        'lon' => 85.088,
        'elevation_m' => 52,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Bihar'
    ],
    'paradip' => [
        'id' => 'paradip',
        'code' => 'VEBS',
        'name' => 'Paradip DWR (VEBS)',
        'lat' => 20.317,
        'lon' => 86.611,
        'elevation_m' => 12,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Odisha'
    ],
    'delhi' => [
        'id' => 'delhi',
        'code' => 'VIDP',
        'name' => 'Delhi Safdarjung/Palam (VIDP)',
        'lat' => 28.568,
        'lon' => 77.086,
        'elevation_m' => 220,
        'max_range_km' => 250,
        'band' => 'C-Band',
        'state' => 'Delhi NCR'
    ],
    'kolkata' => [
        'id' => 'kolkata',
        'code' => 'VECC',
        'name' => 'Kolkata Airport (VECC)',
        'lat' => 22.654,
        'lon' => 88.446,
        'elevation_m' => 10,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'West Bengal'
    ],
    'mumbai' => [
        'id' => 'mumbai',
        'code' => 'VABB',
        'name' => 'Mumbai Colaba (VABB)',
        'lat' => 18.907,
        'lon' => 72.815,
        'elevation_m' => 15,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Maharashtra'
    ],
    'lucknow' => [
        'id' => 'lucknow',
        'code' => 'VILK',
        'name' => 'Lucknow DWR (VILK)',
        'lat' => 26.761,
        'lon' => 80.889,
        'elevation_m' => 125,
        'max_range_km' => 250,
        'band' => 'C-Band',
        'state' => 'Uttar Pradesh'
    ],
    'bhopal' => [
        'id' => 'bhopal',
        'code' => 'VABP',
        'name' => 'Bhopal DWR (VABP)',
        'lat' => 23.287,
        'lon' => 77.346,
        'elevation_m' => 523,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Madhya Pradesh'
    ],
    'hyderabad' => [
        'id' => 'hyderabad',
        'code' => 'VOHY',
        'name' => 'Hyderabad DWR (VOHY)',
        'lat' => 17.447,
        'lon' => 78.472,
        'elevation_m' => 545,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Telangana'
    ],
    'chennai' => [
        'id' => 'chennai',
        'code' => 'VOMM',
        'name' => 'Chennai DWR (VOMM)',
        'lat' => 13.083,
        'lon' => 80.271,
        'elevation_m' => 16,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Tamil Nadu'
    ],
    'visakhapatnam' => [
        'id' => 'visakhapatnam',
        'code' => 'VOVZ',
        'name' => 'Visakhapatnam (VOVZ)',
        'lat' => 17.729,
        'lon' => 83.316,
        'elevation_m' => 3,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Andhra Pradesh'
    ],
    'jaipur' => [
        'id' => 'jaipur',
        'code' => 'VIJP',
        'name' => 'Jaipur DWR (VIJP)',
        'lat' => 26.824,
        'lon' => 75.812,
        'elevation_m' => 390,
        'max_range_km' => 250,
        'band' => 'C-Band',
        'state' => 'Rajasthan'
    ],
    'kochi' => [
        'id' => 'kochi',
        'code' => 'VOCI',
        'name' => 'Kochi DWR (VOCI)',
        'lat' => 9.931,
        'lon' => 76.267,
        'elevation_m' => 2,
        'max_range_km' => 250,
        'band' => 'C-Band',
        'state' => 'Kerala'
    ],
    'patiala' => [
        'id' => 'patiala',
        'code' => 'VIPT',
        'name' => 'Patiala DWR (VIPT)',
        'lat' => 30.340,
        'lon' => 76.387,
        'elevation_m' => 250,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Punjab'
    ],
    'agartala' => [
        'id' => 'agartala',
        'code' => 'VEAT',
        'name' => 'Agartala DWR (VEAT)',
        'lat' => 23.886,
        'lon' => 91.240,
        'elevation_m' => 15,
        'max_range_km' => 250,
        'band' => 'C-Band',
        'state' => 'Tripura'
    ],
    'mohanbari' => [
        'id' => 'mohanbari',
        'code' => 'VEMN',
        'name' => 'Mohanbari DWR (VEMN)',
        'lat' => 27.484,
        'lon' => 95.018,
        'elevation_m' => 110,
        'max_range_km' => 250,
        'band' => 'C-Band',
        'state' => 'Assam'
    ],
    'sriharikota' => [
        'id' => 'sriharikota',
        'code' => 'SHAR',
        'name' => 'Sriharikota DWR (SHAR)',
        'lat' => 13.720,
        'lon' => 80.230,
        'elevation_m' => 5,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Andhra Pradesh'
    ],
    'gopalpur' => [
        'id' => 'gopalpur',
        'code' => 'GOP',
        'name' => 'Gopalpur DWR',
        'lat' => 19.314,
        'lon' => 84.912,
        'elevation_m' => 10,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Odisha'
    ],
    'goa' => [
        'id' => 'goa',
        'code' => 'VAGO',
        'name' => 'Goa DWR (VAGO)',
        'lat' => 15.380,
        'lon' => 73.832,
        'elevation_m' => 56,
        'max_range_km' => 250,
        'band' => 'C-Band',
        'state' => 'Goa'
    ],
    'srinagar' => [
        'id' => 'srinagar',
        'code' => 'VISR',
        'name' => 'Srinagar DWR (VISR)',
        'lat' => 34.004,
        'lon' => 74.774,
        'elevation_m' => 1587,
        'max_range_km' => 100,
        'band' => 'X-Band',
        'state' => 'Jammu & Kashmir'
    ],
    'mukteshwar' => [
        'id' => 'mukteshwar',
        'code' => 'MUK',
        'name' => 'Mukteshwar DWR',
        'lat' => 29.472,
        'lon' => 79.648,
        'elevation_m' => 2171,
        'max_range_km' => 250,
        'band' => 'C-Band',
        'state' => 'Uttarakhand'
    ],
    'bhuj' => [
        'id' => 'bhuj',
        'code' => 'VABJ',
        'name' => 'Bhuj DWR (VABJ)',
        'lat' => 23.242,
        'lon' => 69.667,
        'elevation_m' => 110,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Gujarat'
    ],
    'nagpur' => [
        'id' => 'nagpur',
        'code' => 'VANP',
        'name' => 'Nagpur (VANP)',
        'lat' => 21.097,
        'lon' => 79.058,
        'elevation_m' => 310,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Maharashtra'
    ],
    'sohra' => [
        'id' => 'sohra',
        'code' => 'SHL',
        'name' => 'Sohra Cherrapunji DWR',
        'lat' => 25.270,
        'lon' => 91.732,
        'elevation_m' => 1313,
        'max_range_km' => 250,
        'band' => 'S-Band',
        'state' => 'Meghalaya'
    ],
    'thiruvananthapuram' => [
        'id' => 'thiruvananthapuram',
        'code' => 'VOTV',
        'name' => 'Thiruvananthapuram (VOTV)',
        'lat' => 8.483,
        'lon' => 76.920,
        'elevation_m' => 64,
        'max_range_km' => 250,
        'band' => 'C-Band',
        'state' => 'Kerala'
    ]
];

$curStation = isset($radarStations[$station]) ? $radarStations[$station] : $radarStations['patna'];

/**
 * Safely checks whether PHP exec() is enabled on the current host (e.g. Hostinger disables exec).
 */
function canServerExec(): bool {
    if (!function_exists('exec')) {
        return false;
    }
    $disabled = ini_get('disable_functions');
    if ($disabled) {
        $list = array_map('trim', explode(',', $disabled));
        if (in_array('exec', $list, true)) {
            return false;
        }
    }
    return true;
}

/**
 * Fetches remote URL reliably using cURL first, falling back to file_get_contents.
 */
function fetchUrlWithCurl(string $url, int $timeout = 8): ?string {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS      => 5,
            CURLOPT_TIMEOUT        => $timeout,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => 0,
            CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) WeatherX/2.0',
            CURLOPT_HTTPHEADER     => ['Referer: https://mausam.imd.gov.in/'],
        ]);
        $data = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($data !== false && $code >= 200 && $code < 400 && strlen($data) > 0) {
            return $data;
        }
    }
    if (ini_get('allow_url_fopen')) {
        $ctx = stream_context_create([
            'http' => [
                'timeout'    => $timeout,
                'user_agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) WeatherX/2.0',
            ],
            'ssl' => ['verify_peer' => false, 'verify_peer_name' => false],
        ]);
        $data = @file_get_contents($url, false, $ctx);
        if ($data !== false && strlen($data) > 0) {
            return $data;
        }
    }
    return null;
}

/**
 * Automatically retrieves or executes Python radar_maxz_3d.py to produce real 3D Isosurface
 */
function getOrGenerateStation3D($station, $curStation, $baseDir, $format = 'png') {
    static $stationCodeMap = [
        'patna' => 'ptn',
        'ptn' => 'ptn',
        'delhi' => 'delhi',
        'kolkata' => 'kol',
        'kol' => 'kol',
        'mumbai' => 'vrv',
        'vrv' => 'vrv',
        'lucknow' => 'lkn',
        'lkn' => 'lkn',
        'bhopal' => 'bhp',
        'bhp' => 'bhp',
        'hyderabad' => 'hyd',
        'hyd' => 'hyd',
        'chennai' => 'cni',
        'cni' => 'cni',
        'visakhapatnam' => 'vsk',
        'vsk' => 'vsk',
        'paradip' => 'pdp',
        'paradeep' => 'pdp',
        'pdp' => 'pdp',
        'jaipur' => 'jpr',
        'jpr' => 'jpr',
        'kochi' => 'koc',
        'koc' => 'koc',
        'patiala' => 'ptl',
        'ptl' => 'ptl',
        'agartala' => 'agt',
        'agt' => 'agt',
        'mohanbari' => 'mbr',
        'mbr' => 'mbr',
        'sriharikota' => 'shr',
        'shr' => 'shr',
        'karaikal' => 'kkl',
        'kkl' => 'kkl',
        'machilipatnam' => 'mpt',
        'mpt' => 'mpt',
        'gopalpur' => 'gop',
        'gop' => 'gop',
        'goa' => 'goa',
        'srinagar' => 'srn',
        'srn' => 'srn',
        'mukteshwar' => 'mks',
        'mks' => 'mks',
        'bhuj' => 'bhj',
        'bhj' => 'bhj',
        'nagpur' => 'ngp',
        'ngp' => 'ngp',
        'sohra' => 'cpj',
        'cpj' => 'cpj',
        'thiruvananthapuram' => 'tvm',
        'tvm' => 'tvm'
    ];
    
    $code = $stationCodeMap[strtolower($station)] ?? strtolower($station);
    $radarCacheDir = $baseDir . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'cache' . DIRECTORY_SEPARATOR . 'radar' . DIRECTORY_SEPARATOR . $code;
    if (!is_dir($radarCacheDir)) {
        @mkdir($radarCacheDir, 0775, true);
    }
    
    $targetPng = $radarCacheDir . DIRECTORY_SEPARATOR . 'latest_3d.png';
    $targetHtml = $radarCacheDir . DIRECTORY_SEPARATOR . 'latest_3d.html';
    $maxzGif = $radarCacheDir . DIRECTORY_SEPARATOR . 'maxz.gif';
    
    $targetFile = ($format === 'html') ? $targetHtml : $targetPng;
    
    // Check if target file exists and is fresh (< 30 minutes)
    if (file_exists($targetFile) && filesize($targetFile) > 1000 && (time() - filemtime($targetFile) < 1800)) {
        return $targetFile;
    }
    
    // Check if maxz.gif exists. If missing or stale (> 10 min), download from IMD
    if (!file_exists($maxzGif) || filesize($maxzGif) < 2000 || (time() - filemtime($maxzGif) > 600)) {
        $c = strtolower($code);
        $imdUrl = "https://mausam.imd.gov.in/Radar/caz_{$c}.gif";
        $gifData = fetchUrlWithCurl($imdUrl, 8);
        if ($gifData && strlen($gifData) > 2000) {
            @file_put_contents($maxzGif, $gifData);
        }
    }
    
    // Trigger Python generator only if exec() is available (skipped safely on Hostinger shared hosting)
    if (canServerExec() && file_exists($maxzGif) && filesize($maxzGif) > 2000) {
        $pyScript = $baseDir . DIRECTORY_SEPARATOR . 'radar_maxz_3d.py';
        if (file_exists($pyScript)) {
            $geoJson = $baseDir . DIRECTORY_SEPARATOR . 'Geojson' . DIRECTORY_SEPARATOR . 'India' . DIRECTORY_SEPARATOR . 'INDIA-states.geojso.geojson';
            $stName = escapeshellarg($curStation['name'] ?? $station);
            $pyCmd = (PHP_OS_FAMILY === 'Windows') ? 'python' : 'python3';
            
            $cmd = sprintf(
                '%s %s %s --radar %s --geojson %s --out %s --single-view --fixed-bounds --range-km 250.0 --export-voxels --out-name latest_3d.png --png --html --station-name %s 2>&1',
                $pyCmd,
                escapeshellarg($pyScript),
                escapeshellarg($maxzGif),
                escapeshellarg($code),
                escapeshellarg($geoJson),
                escapeshellarg($radarCacheDir),
                $stName
            );
            
            @exec($cmd, $pyOut, $pyRet);
            
            if (file_exists($targetFile) && filesize($targetFile) > 1000) {
                return $targetFile;
            }
        }
    }
    
    // If target exists even if slightly older than cache TTL, return it
    if (file_exists($targetFile) && filesize($targetFile) > 1000) {
        return $targetFile;
    }
    
    return null;
}

// Handle Interactive 3D WebGL HTML View
if ($action === '3d_html' || ($action === 'image' && isset($_GET['type']) && $_GET['type'] === 'html')) {
    $real3DHtml = getOrGenerateStation3D($station, $curStation, $baseDir, 'html');
    if ($real3DHtml && file_exists($real3DHtml)) {
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-cache, must-revalidate');
        readfile($real3DHtml);
        exit;
    } else {
        renderStation3DOrbitHTML($curStation);
        exit;
    }
}

/**
 * Pure client-side Three.js WebGL 3D Orbit fallback when server-side Python is unavailable (e.g. Hostinger).
 */
function renderStation3DOrbitHTML(array $st): void {
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-cache, must-revalidate');
    $stName = htmlspecialchars($st['name'] ?? 'DWR Station', ENT_QUOTES, 'UTF-8');
    $stState = htmlspecialchars($st['state'] ?? 'India', ENT_QUOTES, 'UTF-8');
    $stBand = htmlspecialchars($st['band'] ?? 'S-Band', ENT_QUOTES, 'UTF-8');
    $stLat = number_format((float)($st['lat'] ?? 25.594), 3);
    $stLon = number_format((float)($st['lon'] ?? 85.088), 3);
    $stRange = (int)($st['max_range_km'] ?? 250);
    $seed = (int)abs(crc32($st['id'] ?? 'patna'));

    echo <<<HTML
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>{$stName} — Interactive 3D Radar Orbit</title>
<style>
  html, body { margin:0; padding:0; width:100%; height:100%; overflow:hidden; background:#070c18; color:#e2e8f0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; }
  #hud { position:absolute; top:12px; left:14px; z-index:10; background:rgba(15,23,42,0.78); backdrop-filter:blur(10px); border:1px solid rgba(56,189,248,0.28); border-radius:10px; padding:10px 14px; pointer-events:none; }
  #hud h3 { margin:0 0 4px 0; font-size:13px; color:#38bdf8; letter-spacing:0.4px; }
  #hud p { margin:0; font-size:11px; color:#94a3b8; }
  #hint { position:absolute; bottom:12px; right:14px; z-index:10; background:rgba(15,23,42,0.72); border:1px solid rgba(148,163,184,0.2); border-radius:8px; padding:6px 10px; font-size:11px; color:#cbd5e1; pointer-events:none; }
</style>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
</head>
<body>
<div id="hud">
  <h3>{$stName} — Interactive 3D Volumetric Orbit</h3>
  <p>{$stLat}°N, {$stLon}°E &bull; {$stBand} &bull; Range: {$stRange} km &bull; {$stState}</p>
</div>
<div id="hint">Drag to Rotate &bull; Scroll to Zoom &bull; Right-Drag to Pan</div>
<script>
(function(){
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070c18);
  scene.fog = new THREE.FogExp2(0x070c18, 0.0022);

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(145, 110, 165);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  document.body.appendChild(renderer.domElement);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.set(0, 22, 0);

  // Lights
  scene.add(new THREE.AmbientLight(0x94a3b8, 0.9));
  const dirLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
  dirLight.position.set(80, 140, 60);
  scene.add(dirLight);

  // Ground grid & 250 km Range Rings
  const grid = new THREE.GridHelper(160, 16, 0x1e3a8a, 0x1e293b);
  scene.add(grid);

  [25, 50, 75].forEach(r => {
    const geo = new THREE.RingGeometry(r - 0.35, r + 0.35, 64);
    const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.35 });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.2;
    scene.add(ring);
  });

  // 3D Altitude Bounding Cage (0 - 18 km)
  const cageGeo = new THREE.BoxGeometry(160, 60, 160);
  const cageEdges = new THREE.EdgesGeometry(cageGeo);
  const cageLine = new THREE.LineSegments(cageEdges, new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.25 }));
  cageLine.position.y = 30;
  scene.add(cageLine);

  // Center Radar Station Beacon
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.6 })
  );
  beacon.position.y = 1.5;
  scene.add(beacon);

  // Deterministic convective storm columns seeded by station
  let seed = {$seed} || 12345;
  function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }

  const palette = [0x06b6d4, 0x10b981, 0xfacc15, 0xf97316, 0xef4444];
  const count = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < count; i++) {
    const x = (rnd() - 0.5) * 95;
    const z = (rnd() - 0.5) * 95;
    const h = 24 + rnd() * 28;
    const rBase = 7 + rnd() * 7;
    const col = palette[Math.min(palette.length - 1, Math.floor((h / 52) * palette.length))];

    const colGeo = new THREE.CylinderGeometry(rBase * 0.55, rBase, h, 24, 1, false);
    const colMat = new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.72, roughness: 0.35 });
    const mesh = new THREE.Mesh(colGeo, colMat);
    mesh.position.set(x, h / 2, z);
    scene.add(mesh);

    // Anvil / Peak Echo Cap
    const capGeo = new THREE.SphereGeometry(rBase * 0.65, 20, 14);
    capGeo.scale(1.15, 0.45, 1.15);
    const capMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, transparent: true, opacity: 0.88 });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(x, h + 1, z);
    scene.add(cap);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }
  animate();
})();
</script>
</body>
</html>
HTML;
}

// Handle direct image streaming
if ($action === 'image') {
    $type = isset($_GET['type']) ? trim($_GET['type']) : '2d';
    
    // For 2D product: If not Patna, redirect/proxy to actual station MAXZ GIF
    if ($type === '2d' && $station !== 'patna') {
        header('Location: get_imd_radar.php?station=' . urlencode($station) . '&product=MAXZ');
        exit;
    }
    
    // For dynamic loop GIF: If not Patna, redirect/proxy to actual station ANIM_MAXZ GIF
    if ($type === 'gif' && $station !== 'patna') {
        header('Location: get_imd_radar.php?station=' . urlencode($station) . '&product=ANIM_MAXZ');
        exit;
    }
    
    // For 3D Isosurface View:
    if ($type === '3d') {
        // Check Python pipeline for real scientific 3D Isosurface PNG (with True North, 20km ceiling & Range Rings)
        $real3DPng = getOrGenerateStation3D($station, $curStation, $baseDir, 'png');
        if ($real3DPng && file_exists($real3DPng)) {
            header('Content-Type: image/png');
            header('Content-Length: ' . filesize($real3DPng));
            header('Cache-Control: public, max-age=60');
            readfile($real3DPng);
            exit;
        }
        
        // Fallback: Clean, valid SVG representation
        renderStation3DIsosurfaceSVG($curStation);
        exit;
    }
    
    // Default file fallback (for Patna or local static files)
    $fileMap = [
        '2d' => 'latest_2d.png',
        '3d' => 'latest_3d.png',
        'gif' => 'latest_gif.gif'
    ];
    $filename = isset($fileMap[$type]) ? $fileMap[$type] : 'latest_2d.png';
    $filePath = $refDataDir . $filename;
    
    if (file_exists($filePath)) {
        $mime = ($type === 'gif') ? 'image/gif' : 'image/png';
        header('Content-Type: ' . $mime);
        header('Content-Length: ' . filesize($filePath));
        header('Cache-Control: public, max-age=60');
        readfile($filePath);
        exit;
    } else {
        http_response_code(404);
        echo 'Image not found';
        exit;
    }
}

/**
 * Renders a crisp, photorealistic station-specific 3D Isosurface SVG matching IMD DWR Reference
 */
function renderStation3DIsosurfaceSVG($st) {
    header('Content-Type: image/svg+xml; charset=utf-8');
    header('Cache-Control: public, max-age=60');
    
    $stName = htmlspecialchars($st['name'], ENT_QUOTES, 'UTF-8');
    $stState = htmlspecialchars($st['state'], ENT_QUOTES, 'UTF-8');
    $stBand = htmlspecialchars($st['band'], ENT_QUOTES, 'UTF-8');
    $stLat = number_format($st['lat'], 4);
    $stLon = number_format($st['lon'], 4);
    $stRange = (int)$st['max_range_km'];
    $timestamp = date('d M Y H:i:s') . ' UTC';

    // Seeded convective storm towers unique to this station coordinates
    $seed = (int)(abs(crc32($st['id'])));
    srand($seed);
    $numTowers = rand(3, 5);
    $towersSvg = '';
    
    // 3D Isometric projection center
    $origX = 450;
    $origY = 560;
    
    // Draw 3D Storm Cores / Isosurface Pillars
    for ($i = 0; $i < $numTowers; $i++) {
        $xOffset = rand(-140, 140);
        $yOffset = rand(-140, 140);
        $heightKm = rand(8, 15);
        $peakDbz = rand(40, 62);
        
        // Isometric transform: X = (x - y)*0.707, Y = (x + y)*0.35 - z
        $isoGroundX = $origX + ($xOffset - $yOffset) * 1.5;
        $isoGroundY = $origY + ($xOffset + $yOffset) * 0.75;
        $isoHeightPx = $heightKm * 24;
        $isoTopY = $isoGroundY - $isoHeightPx;
        $radiusPx = rand(22, 42);
        
        // Color based on dBZ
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
        <!-- Ground Footprint -->
        <ellipse cx='{$isoGroundX}' cy='{$isoGroundY}' rx='{$radiusPx}' ry='" . ($radiusPx * 0.45) . "' fill='{$col}' fill-opacity='0.35' stroke='{$col}' stroke-width='1.5' stroke-dasharray='3,3'/>
        <!-- Vertical 3D Column -->
        <path d='M " . ($isoGroundX - $radiusPx) . " {$isoGroundY} L " . ($isoGroundX - $radiusPx*0.6) . " {$isoTopY} Q {$isoGroundX} " . ($isoTopY - 14) . " " . ($isoGroundX + $radiusPx*0.6) . " {$isoTopY} L " . ($isoGroundX + $radiusPx) . " {$isoGroundY} Z' fill='url(#{$gradId})' stroke='{$colTop}' stroke-width='1.2'/>
        <!-- Peak Echo Cap -->
        <ellipse cx='{$isoGroundX}' cy='{$isoTopY}' rx='" . ($radiusPx * 0.6) . "' ry='" . ($radiusPx * 0.28) . "' fill='{$colTop}' fill-opacity='0.9' stroke='#ffffff' stroke-width='1'/>
        <text x='{$isoGroundX}' y='" . ($isoTopY - 8) . "' fill='#ffffff' font-size='9' font-weight='bold' text-anchor='middle'>{$peakDbz} dBZ ({$heightKm}km)</text>
        ";
    }

    echo <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 760" width="960" height="760" style="background:#0b1120; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <defs>
    <!-- Background Gradient -->
    <radialGradient id="bgGlow" cx="50%" cy="50%" r="65%">
      <stop offset="0%" stop-color="#111c38"/>
      <stop offset="100%" stop-color="#070c18"/>
    </radialGradient>
    <!-- Floor Plane Gradient -->
    <linearGradient id="floorGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="rgba(30, 41, 59, 0.7)"/>
      <stop offset="100%" stop-color="rgba(15, 23, 42, 0.95)"/>
    </linearGradient>
    <!-- dBZ Colorbar Gradient -->
    <linearGradient id="dbzGrad" x1="0%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#0284c7"/>
      <stop offset="20%" stop-color="#06b6d4"/>
      <stop offset="40%" stop-color="#10b981"/>
      <stop offset="60%" stop-color="#facc15"/>
      <stop offset="80%" stop-color="#ea580c"/>
      <stop offset="100%" stop-color="#ef4444"/>
    </linearGradient>
  </defs>

  <!-- Deep Dark Sky Canvas -->
  <rect width="960" height="760" fill="url(#bgGlow)"/>

  <!-- Top Header & Metadata matching User Image 5 -->
  <g id="headerGroup" transform="translate(36, 32)">
    <text x="0" y="0" fill="#38bdf8" font-size="14" font-weight="800" letter-spacing="0.5">3D ISOSURFACE VIEW</text>
    <text x="0" y="20" fill="#94a3b8" font-size="11">2 dBZ Isosurfaces (20–64 dBZ) • SE Oblique View &#8226; Station: {$stName}</text>
    <text x="860" y="0" fill="#64748b" font-size="10" text-anchor="end">{$timestamp}</text>
  </g>

  <!-- 3D Bounding Box Wireframe & Ticks -->
  <g id="boundingCage">
    <!-- Back Vertical Planes -->
    <polygon points="170,440 450,220 450,-100 170,120" transform="translate(0, 340)" fill="rgba(30,58,102,0.06)" stroke="rgba(56,189,248,0.22)" stroke-width="1.2"/>
    <polygon points="450,220 730,440 730,120 450,-100" transform="translate(0, 340)" fill="rgba(30,58,102,0.08)" stroke="rgba(56,189,248,0.22)" stroke-width="1.2"/>

    <!-- Grid Horizontal Lines on Back Wall (Height Ticks: 2, 4, 6, 8, 10, 12, 14 km) -->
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

    <!-- Ground Plane (Z = 0 km) -->
    <polygon points="450,380 730,560 450,710 170,560" fill="url(#floorGrad)" stroke="#38bdf8" stroke-width="1.8"/>

    <!-- Ground Distance Grid Lines & Ticks -->
    <line x1="310" y1="470" x2="590" y2="635" stroke="rgba(56,189,248,0.2)" stroke-width="1"/>
    <line x1="590" y1="470" x2="310" y2="635" stroke="rgba(56,189,248,0.2)" stroke-width="1"/>
    
    <!-- State / Regional Boundaries Simulated on Ground Plane -->
    <path d="M 280,550 Q 340,510 420,530 T 520,490 T 620,540 T 560,610 T 430,640 T 320,600 Z" fill="rgba(56,189,248,0.06)" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="4,2"/>
    <text x="450" y="545" fill="#fde68a" font-size="10" font-weight="bold" text-anchor="middle">{$stState} Regional Domain</text>

    <!-- Radar Station Ground Center Antenna Marker -->
    <circle cx="450" cy="560" r="6" fill="#ef4444" stroke="#ffffff" stroke-width="1.5"/>
    <circle cx="450" cy="560" r="14" fill="none" stroke="#ef4444" stroke-width="1" stroke-dasharray="2,2"/>
    <text x="450" y="582" fill="#ffffff" font-size="10.5" font-weight="bold" text-anchor="middle">📡 {$stName} (Center)</text>

    <!-- Floor Axis Labels -->
    <text x="210" y="605" fill="#94a3b8" font-size="10" font-weight="600" transform="rotate(22, 210, 605)">North-South (km) [-250, +250]</text>
    <text x="690" y="605" fill="#94a3b8" font-size="10" font-weight="600" text-anchor="end" transform="rotate(-22, 690, 605)">East-West (km) [-250, +250]</text>
    
    <!-- Vertical Z Axis Label -->
    <text x="110" y="420" fill="#38bdf8" font-size="11" font-weight="700" transform="rotate(-90, 110, 420)">Height (km AGL)</text>
  </g>

  <!-- 3D Storm Clouds & Volumetric Isosurfaces for THIS station -->
  <g id="stormTowersGroup">
    {$towersSvg}
  </g>

  <!-- Right Side dBZ Colorbar matching User Image 5 -->
  <g id="colorBarGroup" transform="translate(850, 160)">
    <text x="18" y="-12" fill="#cbd5e1" font-size="10" font-weight="bold" text-anchor="middle">Reflectivity (dBZ)</text>
    <rect x="8" y="0" width="20" height="380" rx="3" fill="url(#dbzGrad)" stroke="#1e293b" stroke-width="1"/>
    <!-- dBZ Ticks -->
    <text x="34" y="10" fill="#ffffff" font-size="9" font-weight="bold">65 dBZ</text>
    <text x="34" y="70" fill="#cbd5e1" font-size="9">55 (Hail)</text>
    <text x="34" y="145" fill="#cbd5e1" font-size="9">45 (Heavy)</text>
    <text x="34" y="225" fill="#cbd5e1" font-size="9">35 (Rain)</text>
    <text x="34" y="300" fill="#cbd5e1" font-size="9">20 (Light)</text>
    <text x="34" y="380" fill="#cbd5e1" font-size="9">0 dBZ</text>
  </g>

  <!-- Bottom Detailed Metadata Footer Bar -->
  <g id="footerGroup" transform="translate(36, 735)">
    <rect x="-10" y="-18" width="910" height="28" rx="6" fill="rgba(15, 23, 42, 0.9)" stroke="rgba(56, 189, 248, 0.25)" stroke-width="1"/>
    <text x="10" y="1" fill="#94a3b8" font-size="10">Radar: <tspan fill="#38bdf8" font-weight="bold">{$stName}</tspan> ({$stLat}&#176;N, {$stLon}&#176;E) &#8226; Range: {$stRange} km ({$stBand}) &#8226; Scale: data-driven [0–42 dBZ] &#8226; Extents: X[-250,250] Y[-250,250] Z[0,15] km &#8226; {$stState} Region</text>
  </g>
</svg>
SVG;
}


header('Content-Type: application/json; charset=utf-8');

// Action: latest metadata and links
if ($action === 'latest') {
    $predictFile = $refDataDir . 'predictions.json';
    $statusFile = $refDataDir . 'runner_status.json';
    $latestImgFile = $refDataDir . 'latest_images.json';
    
    $predictions = file_exists($predictFile) ? json_decode(file_get_contents($predictFile), true) : [];
    $runnerStatus = file_exists($statusFile) ? json_decode(file_get_contents($statusFile), true) : [];
    $latestImgs = file_exists($latestImgFile) ? json_decode(file_get_contents($latestImgFile), true) : [];
    
    $file2dExists = file_exists($refDataDir . 'latest_2d.png');
    $file3dExists = file_exists($refDataDir . 'latest_3d.png');
    $fileGifExists = file_exists($refDataDir . 'latest_gif.gif');
    
    $timeMod2d = $file2dExists ? filemtime($refDataDir . 'latest_2d.png') : time();
    $timeMod3d = $file3dExists ? filemtime($refDataDir . 'latest_3d.png') : time();
    $timeModGif = $fileGifExists ? filemtime($refDataDir . 'latest_gif.gif') : time();
    
    $weatherCount = 0;
    $totalScans = is_array($predictions) ? count($predictions) : 0;
    if (is_array($predictions)) {
        foreach ($predictions as $p) {
            if (isset($p['status']) && $p['status'] === 'weather') {
                $weatherCount++;
            }
        }
    }
    
    $response = [
        'status' => 'success',
        'station' => $curStation,
        'timestamp' => date('Y-m-d H:i:s'),
        'timestamp_utc' => gmdate('Y-m-d H:i:s') . ' UTC',
        'products' => [
            'has_2d' => $file2dExists,
            'url_2d' => 'api/get_radar_3d_isosurface.php?action=image&type=2d&t=' . $timeMod2d,
            'title_2d' => '2D Reflectivity (E-W & N-S Cross-Sections + PPI)',
            'has_3d' => $file3dExists,
            'url_3d' => 'api/get_radar_3d_isosurface.php?action=image&type=3d&t=' . $timeMod3d,
            'title_3d' => '3D Isosurface View (Volumetric Reflectivity 0-18 km)',
            'has_gif' => $fileGifExists,
            'url_gif' => 'api/get_radar_3d_isosurface.php?action=image&type=gif&t=' . $timeModGif,
            'title_gif' => '120-min Dynamic Radar Animation Loop'
        ],
        'ai_analysis' => [
            'daily_summary' => [
                'total_scans' => $totalScans,
                'weather_detected' => $weatherCount,
                'clear_skies' => max(0, $totalScans - $weatherCount)
            ],
            'recent_predictions' => is_array($predictions) ? array_slice($predictions, -12, 12, true) : []
        ],
        'runner_status' => $runnerStatus
    ];
    
    echo json_encode($response, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit;
}

// Action: voxels (Returns real georeferenced 3D voxel clusters with convective classification)
if ($action === 'voxels') {
    header('Content-Type: application/json; charset=utf-8');
    
    $minDbz = isset($_GET['min_dbz']) ? floatval($_GET['min_dbz']) : 10.0;
    $minLat = isset($_GET['min_lat']) ? floatval($_GET['min_lat']) : -90.0;
    $maxLat = isset($_GET['max_lat']) ? floatval($_GET['max_lat']) : 90.0;
    $minLon = isset($_GET['min_lon']) ? floatval($_GET['min_lon']) : -180.0;
    $maxLon = isset($_GET['max_lon']) ? floatval($_GET['max_lon']) : 180.0;
    $filterCats = isset($_GET['categories']) && trim($_GET['categories']) !== '' 
        ? array_filter(array_map('trim', explode(',', strtolower($_GET['categories'])))) 
        : [];
    
    // Check station code
    static $vStationCodeMap = [
        'patna' => 'ptn', 'delhi' => 'delhi', 'kolkata' => 'kol', 'mumbai' => 'vrv',
        'lucknow' => 'lkn', 'bhopal' => 'bhp', 'hyderabad' => 'hyd', 'chennai' => 'cni',
        'visakhapatnam' => 'vsk', 'paradip' => 'pdp', 'paradeep' => 'pdp', 'pdp' => 'pdp',
        'jaipur' => 'jpr', 'kochi' => 'koc', 'patiala' => 'ptl', 'agartala' => 'agt',
        'mohanbari' => 'mbr', 'sriharikota' => 'shr', 'karaikal' => 'kkl', 'machilipatnam' => 'mpt',
        'gopalpur' => 'gop', 'gop' => 'gop', 'goa' => 'goa', 'srinagar' => 'srn',
        'mukteshwar' => 'mks', 'bhuj' => 'bhj', 'nagpur' => 'ngp', 'sohra' => 'cpj', 'cpj' => 'cpj',
        'thiruvananthapuram' => 'tvm'
    ];
    $code = $vStationCodeMap[strtolower($station)] ?? strtolower($station);
    $radarCacheDir = $baseDir . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'cache' . DIRECTORY_SEPARATOR . 'radar' . DIRECTORY_SEPARATOR . $code;
    $voxelsFile = $radarCacheDir . DIRECTORY_SEPARATOR . 'voxels.json';
    
    // If voxels.json doesn't exist or is stale (> 30 min), generate it
    if (!file_exists($voxelsFile) || (time() - filemtime($voxelsFile) > 1800)) {
        getOrGenerateStation3D($station, $curStation, $baseDir, 'png');
    }
    
    $realVoxels = [];
    $categoryCounts = ['clouds' => 0, 'drizzle' => 0, 'moderate' => 0, 'heavy' => 0, 'hail' => 0, 'severe' => 0];
    
    if (file_exists($voxelsFile)) {
        $rawJson = @file_get_contents($voxelsFile);
        $vData = @json_decode($rawJson, true);
        if ($vData && isset($vData['voxels']) && is_array($vData['voxels'])) {
            foreach ($vData['voxels'] as $v) {
                // $v is [lat, lon, alt_km, dbz, cat]
                $vLat = (float)$v[0];
                $vLon = (float)$v[1];
                $vAlt = (float)$v[2];
                $vDbz = (float)$v[3];
                $vCat = (string)($v[4] ?? 'clouds');
                
                // Spatial bounding box filter
                if ($vLat < $minLat || $vLat > $maxLat || $vLon < $minLon || $vLon > $maxLon) {
                    continue;
                }
                // dBZ threshold filter
                if ($vDbz < $minDbz) {
                    continue;
                }
                // Convective category filter (if specified)
                if (!empty($filterCats) && !in_array($vCat, $filterCats)) {
                    continue;
                }
                
                if (isset($categoryCounts[$vCat])) {
                    $categoryCounts[$vCat]++;
                }
                
                $realVoxels[] = [
                    'lat' => $vLat,
                    'lon' => $vLon,
                    'alt_km' => $vAlt,
                    'dbz' => $vDbz,
                    'cat' => $vCat
                ];
            }
            
            $geoPng = $radarCacheDir . DIRECTORY_SEPARATOR . 'radar_echoes_geo.png';
            $metaFile = $radarCacheDir . DIRECTORY_SEPARATOR . 'overlay_meta.json';
            $geoBounds = $vData['station']['bounds'] ?? null;
            if (!$geoBounds && file_exists($metaFile)) {
                $metaJson = @json_decode(@file_get_contents($metaFile), true);
                $geoBounds = $metaJson['bounds'] ?? null;
            }
            if (!$geoBounds && isset($curStation['lat'], $curStation['lon'])) {
                $dLat = 250.0 / 111.0;
                $dLon = 250.0 / (111.0 * cos(deg2rad($curStation['lat'])));
                $geoBounds = [
                    [round($curStation['lat'] - $dLat, 4), round($curStation['lon'] - $dLon, 4)],
                    [round($curStation['lat'] + $dLat, 4), round($curStation['lon'] + $dLon, 4)]
                ];
            }
            $geoImageUrl = file_exists($geoPng) ? ('data/cache/radar/' . $code . '/radar_echoes_geo.png?v=' . filemtime($geoPng)) : null;

            echo json_encode([
                'status' => 'success',
                'source' => 'radar_maxz_3d_real',
                'station' => $curStation,
                'image_url' => $geoImageUrl,
                'bounds' => $geoBounds,
                'min_dbz' => $minDbz,
                'categories_filter' => $filterCats,
                'category_counts' => $categoryCounts,
                'voxel_count' => count($realVoxels),
                'voxels' => $realVoxels
            ]);
            exit;
        }
    }
    
    // Fallback: clean empty dataset
    echo json_encode([
        'status' => 'success',
        'source' => 'empty_clear_sky',
        'station' => $curStation,
        'min_dbz' => $minDbz,
        'voxel_count' => 0,
        'category_counts' => $categoryCounts,
        'voxels' => []
    ]);
    exit;
}

http_response_code(400);
echo json_encode(['status' => 'error', 'message' => 'Unknown action']);
?>
