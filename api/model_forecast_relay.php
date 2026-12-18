<?php
/**
 * api/model_forecast_relay.php
 * Numerical Weather Prediction (NWP) Model Relay & Disk Cacher
 * Safely fetches GFS, ECMWF, and ICON forecast packages with anti-403 headers.
 */

error_reporting(0);
ini_set('display_errors', '0');

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

$baseDir   = dirname(__DIR__);
$cacheDir  = $baseDir . '/data/model_cache';

if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0755, true);
}

$action  = $_GET['action'] ?? 'image';
$model   = preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['model'] ?? 'gfs');
$region  = preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['region'] ?? 'india');
$pkg     = preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['pkg'] ?? 'mslp_pcpn');
$fh      = intval($_GET['fh'] ?? 6);
$runtime = preg_replace('/[^0-9]/', '', $_GET['runtime'] ?? '');

// Helper to determine latest model runtimes (00, 06, 12, 18 UTC)
function getRecentRuntimes($count = 8) {
    $runtimes = [];
    $utcNow = time();
    // NWP models generally lag by ~3.5 to 5 hours from synoptic cycle
    $curr = $utcNow - (4.5 * 3600);
    for ($i = 0; $i < $count; $i++) {
        $t = $curr - ($i * 6 * 3600);
        $h = intval(gmdate('H', $t));
        $synHour = ($h >= 18) ? '18' : (($h >= 12) ? '12' : (($h >= 6) ? '06' : '00'));
        $rt = gmdate('Ymd', $t) . $synHour;
        if (!in_array($rt, $runtimes)) {
            $runtimes[] = $rt;
        }
    }
    return $runtimes;
}

$recentRuntimes = getRecentRuntimes();

if (empty($runtime)) {
    $runtime = $recentRuntimes[0] ?? gmdate('Ymd') . '00';
}

// 1. ACTION: META
if ($action === 'meta') {
    header('Content-Type: application/json; charset=utf-8');

    $packages = [
        ['id' => 'mslp_pcpn',  'name' => 'MSLP & Precipitation', 'unit' => 'hPa / mm/6h', 'desc' => 'Rain & Pressure Isobars'],
        ['id' => 'apcpn',      'name' => 'Total Accumulated Rain', 'unit' => 'mm', 'desc' => 'Total Projected Rainfall'],
        ['id' => 'mslp_wind',  'name' => 'MSLP & 10m Surface Wind', 'unit' => 'knots / hPa', 'desc' => 'Wind Circulation & Gusts'],
        ['id' => 'cape',       'name' => 'SBCAPE (Convective Instability)', 'unit' => 'J/kg', 'desc' => 'Thunderstorm & Lightning Potential'],
        ['id' => 'T2m',        'name' => '2m Surface Temperature', 'unit' => '°C', 'desc' => 'Surface Heat / Cold Waves'],
        ['id' => 'midRH',      'name' => '700-300mb Relative Humidity', 'unit' => '%', 'desc' => 'Mid-Level Moisture & Cloudiness'],
        ['id' => 'ir',         'name' => 'Simulated IR Satellite', 'unit' => 'Brightness Temp', 'desc' => 'Synthetic Cloud Top Imagery']
    ];

    // Full synoptic timesteps matching Tropical Tidbits (up to +384h for GFS, +240h for ECMWF, +180h for ICON)
    $timesteps = [];
    $maxFh = ($model === 'gfs') ? 384 : (($model === 'ecmwf') ? 240 : 180);
    for ($h = 6; $h <= $maxFh; $h += 6) {
        $timesteps[] = $h;
    }

    echo json_encode([
        'success'        => true,
        'model'          => $model,
        'latest_runtime' => $recentRuntimes[0] ?? $runtime,
        'runtimes'       => $recentRuntimes,
        'packages'       => $packages,
        'timesteps'      => $timesteps
    ], JSON_PRETTY_PRINT);
    exit();
}

// 2. ACTION: IMAGE
if ($action === 'image') {
    // Tropical Tidbits frame index: fh=6 is 1, fh=12 is 2, ..., fh=114 is 19 (fh / 6)
    $frameIndex = max(1, intval(round($fh / 6)));

    // Try current runtime, with fallback to previous runtime if current is 404/empty
    $runtimesToTry = array_unique(array_merge([$runtime], $recentRuntimes));

    foreach ($runtimesToTry as $rt) {
        $cacheSubdir = $cacheDir . '/' . $model . '/' . $rt;
        if (!is_dir($cacheSubdir)) {
            @mkdir($cacheSubdir, 0755, true);
        }

        $fileName = "{$model}_{$pkg}_{$region}_{$frameIndex}.png";
        $cacheFile = "{$cacheSubdir}/{$fileName}";

        // If cached and newer than 24 hours and size > 2000 bytes, serve directly
        if (file_exists($cacheFile) && (time() - filemtime($cacheFile) < 86400) && filesize($cacheFile) > 2000) {
            header('Content-Type: image/png');
            header('Cache-Control: public, max-age=86400');
            header('X-Model-Source: Local-Disk-Cache');
            header('X-Model-Runtime: ' . $rt);
            readfile($cacheFile);
            exit();
        }

        // Fetch from Tropical Tidbits with required Referer & User-Agent
        $remoteUrl = "https://www.tropicaltidbits.com/analysis/models/{$model}/{$rt}/{$fileName}";
        $referer   = "https://www.tropicaltidbits.com/analysis/models/?model={$model}&region={$region}&pkg={$pkg}&runtime={$rt}&fh={$fh}";

        $ch = curl_init($remoteUrl);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
            CURLOPT_TIMEOUT        => 12,
            CURLOPT_USERAGENT      => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            CURLOPT_REFERER        => $referer
        ]);
        $imageData = curl_exec($ch);
        $httpCode  = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode === 200 && !empty($imageData) && strlen($imageData) > 2000) {
            @file_put_contents($cacheFile, $imageData);
            header('Content-Type: image/png');
            header('Cache-Control: public, max-age=86400');
            header('X-Model-Source: TropicalTidbits-Live-Relay');
            header('X-Model-Runtime: ' . $rt);
            echo $imageData;
            exit();
        }
        // If specific runtime was explicitly requested by user (not default auto-detect), don't fallback to different runtime
        if (!empty($_GET['runtime'])) {
            break;
        }
    }

    // If all attempts failed
    http_response_code($httpCode ?: 502);
    header('Content-Type: application/json');
    echo json_encode([
        'error'     => 'Failed to fetch model image from upstream',
        'http_code' => $httpCode,
        'model'     => $model,
        'runtime'   => $runtime,
        'url'       => $remoteUrl ?? ''
    ]);
    exit();
}

// 3. ACTION: SOUNDING (Query Tropical Tidbits and Cache Sounding Diagram)
if ($action === 'sounding') {
    header('Content-Type: application/json; charset=utf-8');

    $lat       = isset($_GET['lat']) ? floatval($_GET['lat']) : null;
    $lon       = isset($_GET['lon']) ? floatval($_GET['lon']) : null;
    $domainStr = preg_replace('/[^0-9.,\-]/', '', $_GET['domain'] ?? '');
    $stationID = preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['stationID'] ?? '');
    $modeStr   = preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['mode'] ?? '');
    $tcStr     = preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['tc'] ?? '');

    // Determine location query
    $locQuery = '';
    $isArea   = false;
    if (!empty($domainStr)) {
        $parts = array_map('floatval', explode(',', $domainStr));
        if (count($parts) >= 4) {
            $lon1 = min($parts[0], $parts[1]);
            $lon2 = max($parts[0], $parts[1]);
            $lat1 = min($parts[2], $parts[3]);
            $lat2 = max($parts[2], $parts[3]);
            $domainStr = sprintf("%.2f,%.2f,%.2f,%.2f", $lon1, $lon2, $lat1, $lat2);
            $locQuery = '&domain=' . urlencode($domainStr);
            $isArea   = true;
        } else {
            $locQuery = '&domain=' . urlencode($domainStr);
            $isArea   = true;
        }
    } elseif ($lat !== null && $lon !== null) {
        $locQuery = '&lat=' . round($lat, 2) . '&lon=' . round($lon, 2);
    } else {
        $locQuery = '&lat=20.50&lon=85.00';
    }

    $soundingsBaseDir = $cacheDir . '/soundings/' . $model . '/' . $runtime;
    if (!is_dir($soundingsBaseDir)) {
        @mkdir($soundingsBaseDir, 0755, true);
    }

    // Call Tropical Tidbits sounding query endpoint
    $queryUrl = "https://www.tropicaltidbits.com/analysis/models/sounding/?model={$model}&runtime={$runtime}&fh={$fh}{$locQuery}&stationID={$stationID}&tc={$tcStr}&mode={$modeStr}";
    $referer  = "https://www.tropicaltidbits.com/analysis/models/?model={$model}&region={$region}&pkg={$pkg}&runtime={$runtime}&fh={$fh}";

    $ch = curl_init($queryUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_TIMEOUT        => 35,
        CURLOPT_USERAGENT      => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        CURLOPT_REFERER        => $referer
    ]);
    $htmlResponse = curl_exec($ch);
    $httpCode     = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($httpCode !== 200 || empty($htmlResponse)) {
        http_response_code(502);
        echo json_encode([
            'status'    => 'error',
            'message'   => 'Upstream sounding endpoint error',
            'http_code' => $httpCode,
            'queryUrl'  => $queryUrl
        ]);
        exit();
    }

    // Parse image src: <img id="sounding-image" src="(...)" alt="...">
    $imgSrc = '';
    if (preg_match('/<img[^>]+id=["\']sounding-image["\'][^>]+src=["\']([^"\']+)["\']/i', $htmlResponse, $matches)) {
        $imgSrc = $matches[1];
    } elseif (preg_match('/<img[^>]+src=["\']([^"\']+\.png)["\']/i', $htmlResponse, $matches)) {
        $imgSrc = $matches[1];
    }

    if (empty($imgSrc)) {
        http_response_code(404);
        echo json_encode([
            'status'   => 'error',
            'message'  => 'No sounding diagram image generated by upstream for these parameters',
            'html'     => strip_tags($htmlResponse),
            'queryUrl' => $queryUrl
        ]);
        exit();
    }

    // Full remote image URL
    $remoteImgUrl = (strpos($imgSrc, 'http') === 0) ? $imgSrc : ('https://www.tropicaltidbits.com' . $imgSrc);
    $baseName     = basename(parse_url($remoteImgUrl, PHP_URL_PATH));
    $cacheFile    = $soundingsBaseDir . '/' . $baseName;

    // Fetch and cache image if not already cached
    if (!file_exists($cacheFile) || filesize($cacheFile) < 1000) {
        $chImg = curl_init($remoteImgUrl);
        curl_setopt_array($chImg, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
            CURLOPT_TIMEOUT        => 18,
            CURLOPT_USERAGENT      => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            CURLOPT_REFERER        => $referer
        ]);
        $imageData = curl_exec($chImg);
        $imgHttpCode = curl_getinfo($chImg, CURLINFO_HTTP_CODE);
        curl_close($chImg);

        if ($imgHttpCode === 200 && !empty($imageData) && strlen($imageData) > 1000) {
            @file_put_contents($cacheFile, $imageData);
        }
    }

    // Construct local relay image URL
    $localRelayUrl = "api/model_forecast_relay.php?action=sounding_image&model={$model}&runtime={$runtime}&file=" . urlencode($baseName);

    echo json_encode([
        'status'           => 'success',
        'model'            => $model,
        'runtime'          => $runtime,
        'fh'               => $fh,
        'isArea'           => $isArea,
        'lat'              => $lat,
        'lon'              => $lon,
        'domain'           => $domainStr,
        'fileName'         => $baseName,
        'imageUrl'         => $localRelayUrl,
        'local_image_url'  => $localRelayUrl,
        'directImageUrl'   => $remoteImgUrl,
        'remote_image_url' => $remoteImgUrl,
        'queryUrl'         => $queryUrl,
        'query_url'        => $queryUrl
    ], JSON_PRETTY_PRINT);
    exit();
}

// 4. ACTION: SOUNDING_IMAGE (Stream Cached Sounding Diagram)
if ($action === 'sounding_image') {
    $fileName = preg_replace('/[^a-zA-Z0-9_\-\.,]/', '', $_GET['file'] ?? '');
    if (empty($fileName)) {
        http_response_code(400);
        exit('File parameter missing');
    }

    $cacheFile = $cacheDir . '/soundings/' . $model . '/' . $runtime . '/' . $fileName;

    if (file_exists($cacheFile) && filesize($cacheFile) > 1000) {
        header('Content-Type: image/png');
        header('Cache-Control: public, max-age=86400');
        header('X-Sounding-Source: Disk-Cache');
        readfile($cacheFile);
        exit();
    }

    // Fallback: Fetch directly from remote
    $remoteImgUrl = "https://www.tropicaltidbits.com/analysis/models/sounding/images/{$fileName}";
    $referer      = "https://www.tropicaltidbits.com/analysis/models/?model={$model}&region={$region}&pkg={$pkg}&runtime={$runtime}&fh={$fh}";

    $ch = curl_init($remoteImgUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_TIMEOUT        => 16,
        CURLOPT_USERAGENT      => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        CURLOPT_REFERER        => $referer
    ]);
    $imageData = curl_exec($ch);
    $httpCode  = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($httpCode === 200 && !empty($imageData)) {
        $soundingsBaseDir = dirname($cacheFile);
        if (!is_dir($soundingsBaseDir)) @mkdir($soundingsBaseDir, 0755, true);
        @file_put_contents($cacheFile, $imageData);

        header('Content-Type: image/png');
        header('Cache-Control: public, max-age=86400');
        header('X-Sounding-Source: Live-Fetch');
        echo $imageData;
        exit();
    }

    http_response_code($httpCode ?: 404);
    header('Content-Type: text/plain');
    echo 'Sounding image not found: ' . $fileName;
    exit();
}
