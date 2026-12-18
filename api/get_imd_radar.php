<?php
/**
 * IMD Radar Backend Proxy
 * Serves radar GIF images from IMD (mausam.imd.gov.in) with caching.
 *
 * Usage:
 *   ?action=stations              → JSON list of all stations
 *   ?station=patna&product=MAXZ  → Serve GIF for station+product
 *
 * Cache TTL: 300 seconds. Falls back to stale cache on IMD error.
 */

// ─── CORS & Common Headers ────────────────────────────────────────────────────
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Requested-With');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// ─── Station Map: key → IMD station code ─────────────────────────────────────
const STATIONS = [
    'patna' => ['code' => 'ptn', 'lat' => 25.5941, 'lon' => 85.0877, 'band' => 'S', 'range' => 250, 'name' => 'Met Centre Patna (VEPT)', 'imdId' => 'Patna'],
    'delhi' => ['code' => 'delhi', 'lat' => 28.5651, 'lon' => 77.1033, 'band' => 'S', 'range' => 250, 'name' => 'Safdarjung/Palam (VIDP)', 'imdId' => 'Delhi'],
    'kolkata' => ['code' => 'kol', 'lat' => 22.5726, 'lon' => 88.3639, 'band' => 'S', 'range' => 250, 'name' => 'Kolkata DWR (VECC)', 'imdId' => 'Kolkata'],
    'mumbai' => ['code' => 'vrv', 'lat' => 19.0760, 'lon' => 72.8777, 'band' => 'S', 'range' => 250, 'name' => 'Mumbai Colaba (VABB)', 'imdId' => 'Mumbai'],
    'lucknow' => ['code' => 'lkn', 'lat' => 26.7606, 'lon' => 80.8893, 'band' => 'C', 'range' => 250, 'name' => 'Lucknow DWR (VILK)', 'imdId' => 'Lucknow'],
    'bhopal' => ['code' => 'bhp', 'lat' => 23.2599, 'lon' => 77.4126, 'band' => 'S', 'range' => 250, 'name' => 'Bhopal DWR (VABP)', 'imdId' => 'Bhopal'],
    'hyderabad' => ['code' => 'hyd', 'lat' => 17.4065, 'lon' => 78.4772, 'band' => 'S', 'range' => 250, 'name' => 'Hyderabad DWR (VOHY)', 'imdId' => 'Hyderabad'],
    'chennai' => ['code' => 'cni', 'lat' => 13.0827, 'lon' => 80.2707, 'band' => 'S', 'range' => 250, 'name' => 'Chennai DWR (VOMM)', 'imdId' => 'Chennai'],
    'visakhapatnam' => ['code' => 'vsk', 'lat' => 17.6868, 'lon' => 83.2185, 'band' => 'S', 'range' => 250, 'name' => 'Visakhapatnam (VOVZ)', 'imdId' => 'Visakhapatnam'],
    'paradip' => ['code' => 'pdp', 'lat' => 20.3167, 'lon' => 86.6111, 'band' => 'S', 'range' => 250, 'name' => 'Paradip DWR (VEBS)', 'imdId' => 'Paradip'],
    'jaipur' => ['code' => 'jpr', 'lat' => 26.9124, 'lon' => 75.7873, 'band' => 'C', 'range' => 250, 'name' => 'Jaipur DWR (VIJP)', 'imdId' => 'Jaipur'],
    'kochi' => ['code' => 'koc', 'lat' => 9.9312, 'lon' => 76.2673, 'band' => 'C', 'range' => 250, 'name' => 'Kochi DWR (VOCI)', 'imdId' => 'Kochi'],
    'patiala' => ['code' => 'ptl', 'lat' => 30.3398, 'lon' => 76.3869, 'band' => 'S', 'range' => 250, 'name' => 'Patiala DWR (VIPT)', 'imdId' => 'Patiala'],
    'agartala' => ['code' => 'agt', 'lat' => 23.8869, 'lon' => 91.2619, 'band' => 'C', 'range' => 250, 'name' => 'Agartala DWR (VEAT)', 'imdId' => 'Agartala'],
    'mohanbari' => ['code' => 'mbr', 'lat' => 27.4836, 'lon' => 95.0176, 'band' => 'C', 'range' => 250, 'name' => 'Mohanbari DWR (VEMN)', 'imdId' => 'Mohanbari'],
    'sriharikota' => ['code' => 'shr', 'lat' => 13.7205, 'lon' => 80.2298, 'band' => 'S', 'range' => 250, 'name' => 'Sriharikota DWR', 'imdId' => 'Sriharikota'],
    'karaikal' => ['code' => 'kkl', 'lat' => 10.9254, 'lon' => 79.8381, 'band' => 'S', 'range' => 250, 'name' => 'Karaikal DWR', 'imdId' => 'Karaikal'],
    'machilipatnam' => ['code' => 'mpt', 'lat' => 16.1875, 'lon' => 81.1389, 'band' => 'S', 'range' => 250, 'name' => 'Machilipatnam DWR', 'imdId' => 'Machilipatnam'],
    'gopalpur' => ['code' => 'gop', 'lat' => 19.2732, 'lon' => 84.9045, 'band' => 'S', 'range' => 250, 'name' => 'Gopalpur DWR', 'imdId' => 'Gopalpur'],
    'goa' => ['code' => 'goa', 'lat' => 15.4909, 'lon' => 73.8278, 'band' => 'C', 'range' => 250, 'name' => 'Goa DWR (VAGO)', 'imdId' => 'Goa'],
    'srinagar' => ['code' => 'srn', 'lat' => 34.0836, 'lon' => 74.7973, 'band' => 'S', 'range' => 250, 'name' => 'Srinagar DWR (VISR)', 'imdId' => 'Srinagar'],
    'mukteshwar' => ['code' => 'mks', 'lat' => 29.4650, 'lon' => 79.6440, 'band' => 'S', 'range' => 250, 'name' => 'Mukteshwar DWR', 'imdId' => 'Mukteshwar'],
    'bhuj' => ['code' => 'bhj', 'lat' => 23.2500, 'lon' => 69.6667, 'band' => 'S', 'range' => 250, 'name' => 'Bhuj DWR (VABJ)', 'imdId' => 'Bhuj'],
    'nagpur' => ['code' => 'ngp', 'lat' => 21.1458, 'lon' => 79.0882, 'band' => 'S', 'range' => 250, 'name' => 'Nagpur DWR (VANP)', 'imdId' => 'Nagpur'],
    'sohra' => ['code' => 'cpj', 'lat' => 25.2600, 'lon' => 91.7300, 'band' => 'S', 'range' => 250, 'name' => 'Sohra/Cherrapunji DWR', 'imdId' => 'Sohra'],
    'thiruvananthapuram' => ['code' => 'tvm', 'lat' => 8.5241, 'lon' => 76.9366, 'band' => 'S', 'range' => 250, 'name' => 'Thiruvananthapuram DWR (VOTV)', 'imdId' => 'Thiruvananthapuram'],
];

// ─── Product URL Builders ─────────────────────────────────────────────────────
const PRODUCTS = ['MAXZ', 'PPI', 'SRI', 'PPZ', 'PAC', 'PPV', 'VVP2', 'ANIM_MAXZ', 'ANIM_SRI'];

function getProductUrl(string $product, string $code): string
{
    $c = strtolower($code);
    $C = strtoupper($code);
    switch ($product) {
        case 'MAXZ':
            return "https://mausam.imd.gov.in/Radar/caz_{$c}.gif";
        case 'PPI':
            return "https://mausam.imd.gov.in/Radar/ppi_{$c}.gif";
        case 'SRI':
            return "https://mausam.imd.gov.in/Radar/sri_{$c}.gif";
        case 'PPZ':
            return "https://mausam.imd.gov.in/Radar/ppz_{$c}.gif";
        case 'PAC':
            return "https://mausam.imd.gov.in/Radar/pac_{$c}.gif";
        case 'PPV':
            return "https://mausam.imd.gov.in/Radar/ppv_{$c}.gif";
        case 'VVP2':
            return "https://mausam.imd.gov.in/Radar/vp2_{$c}.gif";
        case 'ANIM_MAXZ':
            return "https://mausam.imd.gov.in/Radar/animation/Converted/{$C}_MAXZ.gif";
        case 'ANIM_SRI':
            return "https://mausam.imd.gov.in/Radar/animation/Converted/{$C}_SRI.gif";
        default:
            return '';
    }
}

// ─── Cache Helpers ────────────────────────────────────────────────────────────
define('CACHE_BASE', dirname(__DIR__) . '/data/cache/radar');
define('CACHE_TTL', 300); // seconds

function getCacheDir(string $code): string
{
    $dir = CACHE_BASE . '/' . $code;
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    return $dir;
}

function getCachePath(string $code, string $product): string
{
    return getCacheDir($code) . '/' . strtolower($product) . '.gif';
}

function isCacheValid(string $path): bool
{
    return file_exists($path) && (time() - filemtime($path)) < CACHE_TTL;
}

// ─── Fetch from IMD ───────────────────────────────────────────────────────────
function fetchFromIMD(string $url): ?string
{
    $data = null;

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 5,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => 0,
            CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; IMD-Radar-Proxy/1.0)',
            CURLOPT_HTTPHEADER => [
                'Referer: https://mausam.imd.gov.in/',
                'Accept: image/gif,image/*,*/*',
            ],
        ]);
        $res = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);
        if ($res !== false && $httpCode >= 200 && $httpCode < 400) {
            $data = $res;
        }
    }

    if ($data === null && ini_get('allow_url_fopen')) {
        $context = stream_context_create([
            'http' => [
                'method' => 'GET',
                'timeout' => 10,
                'follow_location' => true,
                'max_redirects' => 5,
                'user_agent' => 'Mozilla/5.0 (compatible; IMD-Radar-Proxy/1.0)',
                'header' => implode("\r\n", [
                    'Referer: https://mausam.imd.gov.in/',
                    'Accept: image/gif,image/*,*/*',
                ]),
            ],
            'ssl' => [
                'verify_peer' => false,
                'verify_peer_name' => false,
            ],
        ]);
        $res = @file_get_contents($url, false, $context);
        if ($res !== false) {
            $data = $res;
        }
    }

    if ($data === null || $data === false || strlen($data) < 100) {
        return null;
    }
    // Validate it starts with GIF header
    if (strncmp($data, 'GIF8', 4) !== 0) {
        return null;
    }
    return $data;
}

// ─── Error JSON Response ──────────────────────────────────────────────────────
function sendError(int $code, string $message, array $extra = []): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(array_merge(['error' => $message, 'code' => $code], $extra), JSON_PRETTY_PRINT);
    exit;
}

// ─── Route: ?action=stations ──────────────────────────────────────────────────
$action = isset($_GET['action']) ? trim($_GET['action']) : '';

if ($action === 'stations') {
    $result = [];
    foreach (STATIONS as $key => $s) {
        $result[] = [
            'key' => $key,
            'code' => $s['code'],
            'name' => $s['name'],
            'imdId' => $s['imdId'],
            'lat' => $s['lat'],
            'lon' => $s['lon'],
            'band' => $s['band'],
            'range' => $s['range'],
        ];
    }
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    echo json_encode(['stations' => $result, 'count' => count($result)], JSON_PRETTY_PRINT);
    exit;
}

if ($action === 'realearth_globalir') {
    $z = isset($_GET['z']) ? intval($_GET['z']) : -1;
    $x = isset($_GET['x']) ? intval($_GET['x']) : -1;
    $y = isset($_GET['y']) ? intval($_GET['y']) : -1;

    if ($z < 0 || $z > 6) {
        sendError(400, 'Invalid zoom level for GlobalIR (expected 0..6)');
    }
    $dim = 1 << $z;
    if ($y < 0 || $y >= $dim) {
        sendError(400, 'Tile Y out of range');
    }
    $x = (($x % $dim) + $dim) % $dim;

    $isErrorPng = function ($bin) {
        if (!$bin || strlen($bin) < 1200 || strncmp($bin, "\x89PNG", 4) !== 0) {
            return true;
        }
        if (stripos($bin, 'Size limit') !== false || stripos($bin, 'UW-Madison') !== false) {
            return true;
        }
        return false;
    };

    $irDir = CACHE_BASE . '/globalir';
    if (!is_dir($irDir)) {
        @mkdir($irDir, 0775, true);
    }
    $cachePath = "{$irDir}/{$z}_{$x}_{$y}.png";
    $ttl = 900; // 15 minutes
    $pngData = null;

    if (file_exists($cachePath) && (time() - filemtime($cachePath)) < $ttl) {
        $cached = @file_get_contents($cachePath);
        if (!$isErrorPng($cached)) {
            $pngData = $cached;
        } else {
            @unlink($cachePath);
        }
    }
    if ($pngData === null) {
        $tileUrl = "https://realearth.ssec.wisc.edu/tiles/globalir/{$z}/{$x}/{$y}.png";
        if (function_exists('curl_init')) {
            $ch = curl_init($tileUrl);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_TIMEOUT => 8,
                CURLOPT_CONNECTTIMEOUT => 4,
                CURLOPT_SSL_VERIFYPEER => false,
                CURLOPT_SSL_VERIFYHOST => 0,
                CURLOPT_USERAGENT => 'SWFC-WeatherX-GlobalIR/1.0',
            ]);
            $res = curl_exec($ch);
            $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            unset($ch);
            if ($res !== false && $code === 200 && !$isErrorPng($res)) {
                $pngData = $res;
                @file_put_contents($cachePath, $pngData, LOCK_EX);
            }
        }
        if ($pngData === null && file_exists($cachePath)) {
            $stale = @file_get_contents($cachePath);
            if (!$isErrorPng($stale)) {
                $pngData = $stale;
            } else {
                @unlink($cachePath);
            }
        }
    }

    if (!$pngData || strlen($pngData) < 64) {
        http_response_code(204);
        exit;
    }

    header('Content-Type: image/png');
    header('Content-Length: ' . strlen($pngData));
    header('Cache-Control: public, max-age=600');
    echo $pngData;
    exit;
}

// ─── Route: ?station=&product= ───────────────────────────────────────────────
$stationKey = isset($_GET['station']) ? strtolower(trim($_GET['station'])) : '';
$product = isset($_GET['product']) ? strtoupper(trim($_GET['product'])) : 'MAXZ';

// Validate station
if ($stationKey === '') {
    sendError(400, 'Missing required parameter: station', ['available' => array_keys(STATIONS)]);
}
if (!array_key_exists($stationKey, STATIONS)) {
    // Check if stationKey matches a 3-letter station code (e.g. 'agt', 'ptn', 'pdp', 'kkl')
    $foundKey = null;
    foreach (STATIONS as $k => $s) {
        if (strtolower($s['code']) === $stationKey) {
            $foundKey = $k;
            break;
        }
    }
    if ($foundKey !== null) {
        $stationKey = $foundKey;
    } else {
        sendError(404, "Unknown station: '{$stationKey}'", ['available' => array_keys(STATIONS)]);
    }
}

// Validate product
if (!in_array($product, PRODUCTS, true)) {
    sendError(400, "Unknown product: '{$product}'", ['available' => PRODUCTS]);
}

$stationMeta = STATIONS[$stationKey];
$code = $stationMeta['code'];
$cachePath = getCachePath($code, $product);
$imdUrl = getProductUrl($product, $code);

// ─── Try cache first ──────────────────────────────────────────────────────────
$gifData = null;
$fromCache = false;
$stale = false;

if (isCacheValid($cachePath)) {
    $gifData = file_get_contents($cachePath);
    $fromCache = true;
} else {
    // Attempt live fetch
    $fetched = fetchFromIMD($imdUrl);
    if ($fetched !== null) {
        $gifData = $fetched;
        file_put_contents($cachePath, $gifData);
        $fromCache = false;
    } elseif (file_exists($cachePath)) {
        // Fallback to stale cache
        $gifData = file_get_contents($cachePath);
        $fromCache = true;
        $stale = true;
    }
}

// ─── Fail if no data ─────────────────────────────────────────────────────────
if ($gifData === null || $gifData === false || strlen($gifData) < 100) {
    sendError(503, 'Radar image unavailable from IMD and no cache available.', [
        'station' => $stationKey,
        'product' => $product,
        'imdUrl' => $imdUrl,
    ]);
}

// ─── Serve GIF ───────────────────────────────────────────────────────────────
$cacheAge = $fromCache && file_exists($cachePath) ? (time() - filemtime($cachePath)) : 0;
$maxAge = max(0, CACHE_TTL - $cacheAge);

header('Content-Type: image/gif');
header('Content-Length: ' . strlen($gifData));
header('Cache-Control: public, max-age=' . $maxAge);
header('X-Radar-Station: ' . $stationMeta['name']);
header('X-Radar-Station-Key: ' . $stationKey);
header('X-Radar-Station-Code: ' . $code);
header('X-Radar-Product: ' . $product);
header('X-Radar-Source: ' . ($stale ? 'stale-cache' : ($fromCache ? 'cache' : 'live')));
header('X-Radar-IMD-URL: ' . $imdUrl);
header('X-Radar-Cache-Age: ' . $cacheAge . 's');
header('Vary: Accept-Encoding');

echo $gifData;
exit;
