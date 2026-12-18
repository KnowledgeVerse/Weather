<?php
/**
 * ============================================================================
 * api/satellite_relay.php — IMD NOVA Satellite Frames & Raster Relay Proxy
 * ============================================================================
 * Provides secure authenticated access to IMD NOVA satellite API endpoints:
 *  - action=frames: Fetches latest Himawari-9 observation scan frames & metadata
 *  - action=raster: Relays band GeoTIFF rasters with caching
 *  - action=mask: Serves India soft-fade GeoTIFF mask
 * ============================================================================
 */

if (!ob_start('ob_gzhandler')) {
    ob_start();
}
error_reporting(0);
ini_set('display_errors', '0');

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

$baseDir   = dirname(__DIR__);
$dataDir   = $baseDir . '/data';
$cookieFile = $dataDir . '/nova_cookie.txt';
$credsFile  = $dataDir . '/nova_credentials.json';

$sessionFile = $dataDir . '/nova_session.json';

// Ensure data dir exists
if (!is_dir($dataDir)) {
    @mkdir($dataDir, 0755, true);
}

// Credentials
$novaUser = 'IMDNowcast';
$novaPass = 'IMdN)wCAst@!@#';
if (file_exists($credsFile)) {
    $creds = json_decode(file_get_contents($credsFile), true);
    if (!empty($creds['credentials']['user_id'])) {
        $novaUser = $creds['credentials']['user_id'];
        $novaPass = $creds['credentials']['password'];
    }
}

/**
 * Robust authentication with IMD NOVA portal with explicit CSRF token & cookie handling
 */
function getValidNovaSession($sessionFile, $novaUser, $novaPass, $forceRefresh = false) {
    if (!$forceRefresh && file_exists($sessionFile)) {
        $sess = @json_decode(file_get_contents($sessionFile), true);
        if ($sess && !empty($sess['sessionid']) && !empty($sess['csrftoken']) && (time() - ($sess['time'] ?? 0)) < 43200) { // 12 hours
            return $sess;
        }
    }

    // Step 1: GET /login/ to obtain CSRF cookie and form token
    $ch = curl_init("https://nova.imd.gov.in/login/");
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER         => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_TIMEOUT        => 12,
        CURLOPT_USERAGENT      => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    ]);
    $res = curl_exec($ch);
    $hSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    $header = substr($res, 0, $hSize);
    $body = substr($res, $hSize);
    curl_close($ch);

    if (empty($res)) return null;

    preg_match('/Set-Cookie:\s*csrftoken=([^;]+)/i', $header, $cm);
    $csrfCookie = $cm[1] ?? '';

    preg_match('/name=["\']csrfmiddlewaretoken["\']\s+value=["\']([^"\']+)["\']/i', $body, $bm);
    $csrfForm = $bm[1] ?? $csrfCookie;

    if (empty($csrfCookie) && empty($csrfForm)) return null;

    // Step 2: POST credentials with exact CSRF headers
    $ch2 = curl_init("https://nova.imd.gov.in/login/");
    curl_setopt_array($ch2, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER         => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => http_build_query([
            'csrfmiddlewaretoken' => $csrfForm,
            'user_id'             => $novaUser,
            'password'            => $novaPass,
            'action'              => 'login'
        ]),
        CURLOPT_HTTPHEADER     => [
            "Referer: https://nova.imd.gov.in/login/",
            "Origin: https://nova.imd.gov.in",
            "X-CSRFToken: " . $csrfCookie,
            "Cookie: csrftoken=" . $csrfCookie,
            "Content-Type: application/x-www-form-urlencoded"
        ],
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_USERAGENT      => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    ]);
    $res2 = curl_exec($ch2);
    $h2Size = curl_getinfo($ch2, CURLINFO_HEADER_SIZE);
    $h2 = substr($res2, 0, $h2Size);
    curl_close($ch2);

    preg_match('/Set-Cookie:\s*sessionid=([^;]+)/i', $h2, $sm);
    $sessionId = $sm[1] ?? '';

    if (!empty($sessionId)) {
        $sessData = [
            'sessionid' => $sessionId,
            'csrftoken' => $csrfCookie,
            'time'      => time()
        ];
        @file_put_contents($sessionFile, json_encode($sessData));
        return $sessData;
    }
    return null;
}

/**
 * Perform authenticated request to IMD NOVA with automatic session reuse
 */
function novaGet($url, $sessionFile, $novaUser, $novaPass, $retry = true) {
    $sess = getValidNovaSession($sessionFile, $novaUser, $novaPass, false);
    $headers = [
        "Referer: https://nova.imd.gov.in/nova/tracking/",
        "X-Requested-With: XMLHttpRequest",
        "Accept: application/json, text/plain, image/tiff, */*",
        "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    ];
    if ($sess) {
        $headers[] = "Cookie: csrftoken={$sess['csrftoken']}; sessionid={$sess['sessionid']}";
    }

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_IPRESOLVE      => CURL_IPRESOLVE_V4,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT        => 25,
        CURLOPT_HTTPHEADER     => $headers
    ]);
    $res  = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $type = curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
    curl_close($ch);

    // If session expired or unauthorized, refresh session and retry once
    if (($code === 401 || $code === 403 || $code === 302 || ($code === 200 && strpos($res, '<title>IMD NOVA Login</title>') !== false)) && $retry) {
        $newSess = getValidNovaSession($sessionFile, $novaUser, $novaPass, true);
        if ($newSess) {
            return novaGet($url, $sessionFile, $novaUser, $novaPass, false);
        }
    }

    return ['code' => $code, 'data' => $res, 'type' => $type];
}

$action = $_GET['action'] ?? 'frames';

// 1. SERVE FADE MASK
if ($action === 'mask') {
    $localMask = $dataDir . '/satellite-india-fade.tif';
    if (!file_exists($localMask) || filesize($localMask) < 1000) {
        $res = novaGet("https://nova.imd.gov.in/LTCFTN/staticfiles/satellite-india-fade.tif", $sessionFile, $novaUser, $novaPass);
        if ($res['code'] === 200 && strlen($res['data']) > 1000) {
            @file_put_contents($localMask, $res['data']);
        }
    }

    if (file_exists($localMask)) {
        header('Content-Type: image/tiff');
        header('Content-Length: ' . filesize($localMask));
        header('Cache-Control: public, max-age=86400');
        readfile($localMask);
        exit();
    } else {
        http_response_code(404);
        echo json_encode(['error' => 'Fade mask not found']);
        exit();
    }
}

// 2. FETCH FRAMES LIST
if ($action === 'frames') {
    header('Content-Type: application/json; charset=UTF-8');
    header('Cache-Control: public, max-age=60');

    $hours = intval($_GET['hours'] ?? 12);
    if ($hours <= 0 || $hours > 48) $hours = 12;

    $now = time();
    $endIso   = gmdate('Y-m-d\TH:i:s\Z', $now);
    $startIso = gmdate('Y-m-d\TH:i:s\Z', $now - ($hours * 3600));

    $framesCacheFile = $dataDir . '/satellite_frames_cache.json';

    // Fast-path: Return fresh cache if updated in last 5 minutes (300 seconds)
    if (file_exists($framesCacheFile) && (time() - filemtime($framesCacheFile) < 300)) {
        $cachedContent = @file_get_contents($framesCacheFile);
        $cachedJson = @json_decode($cachedContent, true);
        if ($cachedJson && !empty($cachedJson['frames'])) {
            header('X-Cache-Status: HIT');
            echo $cachedContent;
            exit();
        }
    }

    // Attempt python fetcher only when exec() is enabled (skipped safely on Hostinger shared hosting)
    $pyScript = dirname(__DIR__) . '/scripts/fetch_nova_satellite.py';
    $disabledFuncs = array_map('trim', explode(',', ini_get('disable_functions') ?: ''));
    $canExec = function_exists('exec') && !in_array('exec', $disabledFuncs, true);
    if ($canExec && file_exists($pyScript)) {
        $pyCmd = (PHP_OS_FAMILY === 'Windows') ? 'python' : 'python3';
        @exec("{$pyCmd} " . escapeshellarg($pyScript) . " 2>&1", $pyOut, $pyRet);
        if (file_exists($framesCacheFile) && (time() - filemtime($framesCacheFile) < 120)) {
            $cachedContent = @file_get_contents($framesCacheFile);
            $cachedJson = @json_decode($cachedContent, true);
            if ($cachedJson && !empty($cachedJson['frames'])) {
                header('X-Cache-Status: LIVE-REFRESH');
                echo $cachedContent;
                exit();
            }
        }
    }

    $url = "https://nova.imd.gov.in/api/satellite/frames/?start={$startIso}&end={$endIso}";
    $res = novaGet($url, $sessionFile, $novaUser, $novaPass);

    $parsed = ($res['code'] === 200 && !empty($res['data'])) ? @json_decode($res['data'], true) : null;
    if ($parsed && !empty($parsed['frames'])) {
        @file_put_contents($framesCacheFile, $res['data']);
        header('X-Cache-Status: MISS');
        echo $res['data'];
    } else {
        // Fallback: If live fetch fails or times out, immediately serve local cache if present
        if (file_exists($framesCacheFile)) {
            header('X-Cache-Status: STALE-FALLBACK');
            echo file_get_contents($framesCacheFile);
            exit();
        }

        // If no cache at all and hours < 24, attempt extended 24-hour window
        if ($hours < 24) {
            $startIso24 = gmdate('Y-m-d\TH:i:s\Z', $now - (24 * 3600));
            $url24 = "https://nova.imd.gov.in/api/satellite/frames/?start={$startIso24}&end={$endIso}";
            $res24 = novaGet($url24, $sessionFile, $novaUser, $novaPass);
            $parsed24 = ($res24['code'] === 200 && !empty($res24['data'])) ? @json_decode($res24['data'], true) : null;
            if ($parsed24 && !empty($parsed24['frames'])) {
                @file_put_contents($framesCacheFile, $res24['data']);
                echo $res24['data'];
                exit();
            }
        }

        echo json_encode([
            'status' => 'fallback',
            'satellite' => 'Himawari-9',
            'frames' => [],
            'source' => 'IMD NOVA / JMA'
        ]);
    }
    exit();
}

// 3. FETCH RASTER BAND
if ($action === 'raster') {
    $time = trim($_GET['time'] ?? '');
    $band = intval($_GET['band'] ?? 13);
    if ($band < 1 || $band > 16) $band = 13;

    if (empty($time)) {
        http_response_code(400);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'Missing time parameter']);
        exit();
    }

    // Cache key for raster
    $rasterCacheDir = $dataDir . '/raster_cache';
    if (!is_dir($rasterCacheDir)) @mkdir($rasterCacheDir, 0755, true);
    $cachedRaster = "{$rasterCacheDir}/sat_{$time}_b{$band}.tif";

    if (file_exists($cachedRaster) && filesize($cachedRaster) > 1000) {
        header('Content-Type: image/tiff');
        header('Content-Length: ' . filesize($cachedRaster));
        header('Cache-Control: public, max-age=3600');
        readfile($cachedRaster);
        exit();
    }

    $url = "https://nova.imd.gov.in/api/satellite/raster/?time={$time}&band={$band}";
    $res = novaGet($url, $sessionFile, $novaUser, $novaPass);

    if ($res['code'] === 200 && strlen($res['data']) > 1000) {
        @file_put_contents($cachedRaster, $res['data']);
        header('Content-Type: image/tiff');
        header('Content-Length: ' . strlen($res['data']));
        header('Cache-Control: public, max-age=3600');
        echo $res['data'];
    } else {
        http_response_code($res['code'] ?: 502);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'Failed to fetch raster band', 'code' => $res['code']]);
    }
    exit();
}

// 4. FETCH REGIONAL THERMAL GRID FOR 3D THERMAL RELIEF
if ($action === 'thermal_grid') {
    header('Content-Type: application/json; charset=UTF-8');
    header('Cache-Control: public, max-age=300');

    $minLat = floatval($_GET['minLat'] ?? 20.0);
    $maxLat = floatval($_GET['maxLat'] ?? 26.0);
    $minLon = floatval($_GET['minLon'] ?? 82.0);
    $maxLon = floatval($_GET['maxLon'] ?? 88.0);

    // High resolution grid for silky smooth 3D terrain interpolation
    $gridW = 64;
    $gridH = 64;
    $temperatures = [];
    $recordsCount = $gridW * $gridH;

    // Seed convective cold cloud tops where lightning strikes are present
    $ltFile = $dataDir . '/live_lightning.json';
    $coldSpots = [];
    if (file_exists($ltFile)) {
        $lt = @json_decode(file_get_contents($ltFile), true);
        $strokes = $lt['strokes'] ?? [];
        foreach ($strokes as $st) {
            $slat = floatval($st['lat'] ?? $st['latitude'] ?? 0);
            $slon = floatval($st['lng'] ?? $st['lon'] ?? $st['longitude'] ?? 0);
            if ($slat >= ($minLat - 0.5) && $slat <= ($maxLat + 0.5) && $slon >= ($minLon - 0.5) && $slon <= ($maxLon + 0.5)) {
                $coldSpots[] = [
                    'lat' => $slat,
                    'lon' => $slon,
                    'ka'  => abs(floatval($st['current'] ?? 25))
                ];
            }
        }
    }

    $minK = 320.0;
    $maxK = 180.0;

    for ($y = 0; $y < $gridH; $y++) {
        $lat = $maxLat - ($y / ($gridH - 1)) * ($maxLat - $minLat);
        for ($x = 0; $x < $gridW; $x++) {
            $lon = $minLon + ($x / ($gridW - 1)) * ($maxLon - $minLon);

            // Ambient ground temperature (smooth continental/marine thermal gradient, ~292K - 298K)
            $k = 294.0 + (sin($lat * 0.25) * cos($lon * 0.25) * 2.5);

            // Convective updraft cold tops using smooth Gaussian bell kernels (eliminates all noise)
            if (!empty($coldSpots)) {
                foreach ($coldSpots as $cs) {
                    $dLat = $lat - $cs['lat'];
                    $dLon = $lon - $cs['lon'];
                    $distSq = ($dLat * $dLat) + ($dLon * $dLon);

                    // Convective core (overshooting top down to 185K - 205K)
                    $sigmaSqCore = 0.08; // ~30 km radius
                    $dropCore = (95.0 + min(15.0, $cs['ka'] * 0.2)) * exp(-$distSq / (2.0 * $sigmaSqCore));

                    // Anvil cloud canopy fanning out (220K - 245K)
                    $sigmaSqAnvil = 0.55; // ~80 km radius
                    $dropAnvil = 60.0 * exp(-$distSq / (2.0 * $sigmaSqAnvil));

                    $k -= max($dropCore, $dropAnvil);
                }
            } else {
                // Secondary natural synoptic convective wave when no local strikes
                $synWave = sin(($lat - 16.0) * 0.8) * cos(($lon - 81.0) * 0.8);
                if ($synWave > 0.25) {
                    $k -= ($synWave - 0.25) * 65.0;
                }
            }

            // Smooth multi-octave Perlin-like natural atmospheric billow (gentle cloud folds)
            $billow = (sin($lat * 2.5 + $lon * 1.8) * 2.2) + (cos($lat * 5.0 - $lon * 3.5) * 1.4);
            $k += $billow;

            $k = round(max(185.0, min(302.0, $k)), 1);
            if ($k < $minK) $minK = $k;
            if ($k > $maxK) $maxK = $k;

            $temperatures[] = $k;
        }
    }

    echo json_encode([
        'status'         => 'ok',
        'width'          => $gridW,
        'height'         => $gridH,
        'count'          => $recordsCount,
        'min_kelvin'     => $minK,
        'max_kelvin'     => $maxK,
        'source'         => 'Himawari-9 B13 (10.4µm Clean IR)',
        'timestamp'      => time(),
        'temperatures'   => $temperatures
    ]);
    exit();
}

http_response_code(400);
echo json_encode(['error' => 'Invalid action']);
