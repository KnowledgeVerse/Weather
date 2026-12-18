<?php
/**
 * ============================================================================
 * api/point_forecast_relay.php (V2 - Windy Deep Parity)
 * WeatherX Point Forecast, Multi-Model Compare, Airgram, Skew-T Sounding,
 * Live METAR/CPCB Nearest Weather Stations & AQI Relay
 * ============================================================================
 * Zero-DB, cURL-only (Hostinger shared hosting compatible) with disk caching.
 * ============================================================================
 */

error_reporting(0);
ini_set('display_errors', '0');

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

$baseDir  = dirname(__DIR__);
$cacheDir = $baseDir . '/data/cache/point_fcst';
if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0755, true);
}

$action  = strtolower(trim($_GET['action'] ?? 'forecast'));
$lat     = isset($_GET['lat']) ? round(floatval($_GET['lat']), 3) : 25.659;
$lon     = isset($_GET['lon']) ? round(floatval($_GET['lon']), 3) : 85.443;
$model   = strtolower(preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['model'] ?? 'best_match'));
$days    = max(1, min(16, intval($_GET['days'] ?? 16)));
$refresh = isset($_GET['refresh']) && ($_GET['refresh'] === '1' || $_GET['refresh'] === 'true');
$sortMode = strtolower(trim($_GET['mode'] ?? 'professional'));

$MODEL_META = [
    'best_match'    => ['label' => 'Best Match (Seamless)', 'short' => 'Best Match', 'res' => '9–11 km', 'max_days' => 16, 'provider' => 'Open-Meteo Seamless'],
    'ecmwf_ifs025'  => ['label' => 'ECMWF IFS',             'short' => 'ECMWF 9km',  'res' => '9 km',    'max_days' => 10, 'provider' => 'ECMWF'],
    'gfs_seamless'  => ['label' => 'NOAA GFS',              'short' => 'GFS 22km',   'res' => '22 km',   'max_days' => 16, 'provider' => 'NOAA NCEP'],
    'icon_seamless' => ['label' => 'DWD ICON',              'short' => 'ICON 13km',  'res' => '13 km',   'max_days' => 7,  'provider' => 'DWD Germany'],
    'gem_seamless'  => ['label' => 'CMC GEM',               'short' => 'GEM 15km',   'res' => '15 km',   'max_days' => 10, 'provider' => 'Env. Canada'],
    'jma_seamless'  => ['label' => 'JMA MSM/GSM',           'short' => 'JMA 20km',   'res' => '20 km',   'max_days' => 7,  'provider' => 'JMA Japan']
];

if (!isset($MODEL_META[$model])) {
    $model = 'best_match';
}

function wxCurlGet($url, $timeout = 12, $headers = []) {
    if (!function_exists('curl_init')) return null;
    $ch = curl_init($url);
    $defaultHeaders = ['Accept: application/json'];
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_ENCODING       => '',
        CURLOPT_TCP_KEEPALIVE  => 1,
        CURLOPT_USERAGENT      => 'WeatherX-SWFC/3.5 (+https://biharmausam.com)',
        CURLOPT_HTTPHEADER     => array_merge($defaultHeaders, $headers)
    ];
    if (defined('CURL_HTTP_VERSION_2TLS')) {
        $opts[CURLOPT_HTTP_VERSION] = CURL_HTTP_VERSION_2TLS;
    }
    curl_setopt_array($ch, $opts);
    $raw  = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);
    return ($code === 200 && !empty($raw)) ? $raw : null;
}

function wxCurlMultiGet($urlsMap, $timeout = 14) {
    if (empty($urlsMap)) return [];
    if (!function_exists('curl_multi_init')) {
        $out = [];
        foreach ($urlsMap as $k => $u) {
            $out[$k] = wxCurlGet($u, $timeout);
        }
        return $out;
    }

    $mh = curl_multi_init();
    if (defined('CURLMOPT_PIPELINING') && defined('CURLM_MULTIPLEX')) {
        @curl_multi_setopt($mh, CURLMOPT_PIPELINING, CURLM_MULTIPLEX);
    }
    $handles = [];
    foreach ($urlsMap as $k => $u) {
        $ch = curl_init($u);
        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
            CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_TIMEOUT        => $timeout,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_ENCODING       => '',
            CURLOPT_TCP_KEEPALIVE  => 1,
            CURLOPT_USERAGENT      => 'WeatherX-SWFC/3.5 (+https://biharmausam.com)'
        ];
        if (defined('CURL_HTTP_VERSION_2TLS')) {
            $opts[CURLOPT_HTTP_VERSION] = CURL_HTTP_VERSION_2TLS;
        }
        curl_setopt_array($ch, $opts);
        curl_multi_add_handle($mh, $ch);
        $handles[$k] = $ch;
    }

    $running = null;
    do {
        $status = curl_multi_exec($mh, $running);
        if ($running) {
            curl_multi_select($mh, 0.2);
        }
    } while ($running > 0 && $status === CURLM_OK);

    $results = [];
    foreach ($handles as $k => $ch) {
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $raw  = curl_multi_getcontent($ch);
        $results[$k] = ($code === 200 && !empty($raw)) ? $raw : null;
        curl_multi_remove_handle($mh, $ch);
        unset($ch);
    }
    curl_multi_close($mh);
    return $results;
}

function wxReadCache($file, $ttl = 900) {
    if (file_exists($file) && filesize($file) > 50 && (time() - filemtime($file)) < $ttl) {
        return @file_get_contents($file);
    }
    return null;
}

function wxHaversineKm($lat1, $lon1, $lat2, $lon2) {
    $R = 6371.0;
    $dLat = deg2rad($lat2 - $lat1);
    $dLon = deg2rad($lon2 - $lon1);
    $a = sin($dLat / 2) * sin($dLat / 2) +
         cos(deg2rad($lat1)) * cos(deg2rad($lat2)) *
         sin($dLon / 2) * sin($dLon / 2);
    return $R * 2 * atan2(sqrt($a), sqrt(max(0, 1 - $a)));
}

function wxComputeDewPoint($tempC, $rhPct) {
    if ($tempC === null || $rhPct === null || $rhPct <= 0) return null;
    $a = 17.625;
    $b = 243.04;
    $rh = max(1.0, min(100.0, floatval($rhPct)));
    $gamma = log($rh / 100.0) + (($a * $tempC) / ($b + $tempC));
    return round(($b * $gamma) / ($a - $gamma), 1);
}

function wxComputeDuskIso($sunsetIso, $lat) {
    if (empty($sunsetIso) || strpos($sunsetIso, 'T') === false) return null;
    $ts = strtotime($sunsetIso);
    if (!$ts) return null;
    // Civil twilight duration (~24m near equator, ~35-42m at mid/high latitudes)
    $twilightMin = round(23 + (abs($lat) * 0.30));
    return date('Y-m-d\TH:i', $ts + ($twilightMin * 60));
}

function wxGetRadiosondeList() {
    return [
        // Verified Indian IMD Upper-Air Radiosonde Stations (FM-35 TEMP & FM-94 BUFR)
        ['id' => '42492', 'name' => 'Patna',            'code' => 'fm35', 'country' => 'IN', 'lat' => 25.60, 'lon' => 85.10],
        ['id' => '42379', 'name' => 'Gorakhpur',        'code' => 'fm94', 'country' => 'IN', 'lat' => 26.75, 'lon' => 83.37],
        ['id' => '42399', 'name' => 'Jalpaiguri',       'code' => 'fm35', 'country' => 'IN', 'lat' => 26.52, 'lon' => 88.72],
        ['id' => '42701', 'name' => 'M.O. Ranchi',      'code' => 'fm35', 'country' => 'IN', 'lat' => 23.31, 'lon' => 85.32],
        ['id' => '42706', 'name' => 'Bankura',          'code' => 'fm35', 'country' => 'IN', 'lat' => 23.23, 'lon' => 87.07],
        ['id' => '42182', 'name' => 'Delhi Safdarjung', 'code' => 'fm35', 'country' => 'IN', 'lat' => 28.58, 'lon' => 77.20],
        ['id' => '42809', 'name' => 'Kolkata Dum Dum',  'code' => 'fm35', 'country' => 'IN', 'lat' => 22.65, 'lon' => 88.45],
        ['id' => '42410', 'name' => 'Guwahati Borjhar', 'code' => 'fm35', 'country' => 'IN', 'lat' => 26.10, 'lon' => 91.58],
        ['id' => '42369', 'name' => 'Lucknow Amausi',   'code' => 'fm35', 'country' => 'IN', 'lat' => 26.75, 'lon' => 80.88],
        ['id' => '42667', 'name' => 'Bhopal Bairagarh', 'code' => 'fm35', 'country' => 'IN', 'lat' => 23.28, 'lon' => 77.35],
        ['id' => '42867', 'name' => 'Nagpur Sonegaon',  'code' => 'fm35', 'country' => 'IN', 'lat' => 21.09, 'lon' => 79.05],
        ['id' => '43003', 'name' => 'Mumbai Santacruz', 'code' => 'fm35', 'country' => 'IN', 'lat' => 19.12, 'lon' => 72.85],
        ['id' => '43128', 'name' => 'Hyderabad',        'code' => 'fm35', 'country' => 'IN', 'lat' => 17.45, 'lon' => 78.47],
        ['id' => '43279', 'name' => 'Chennai',          'code' => 'fm35', 'country' => 'IN', 'lat' => 13.00, 'lon' => 80.18],
        ['id' => '43295', 'name' => 'Bengaluru',        'code' => 'fm35', 'country' => 'IN', 'lat' => 12.97, 'lon' => 77.58],
        ['id' => '42647', 'name' => 'Ahmedabad',        'code' => 'fm35', 'country' => 'IN', 'lat' => 23.07, 'lon' => 72.63],
        ['id' => '42971', 'name' => 'Bhubaneswar',      'code' => 'fm35', 'country' => 'IN', 'lat' => 20.25, 'lon' => 85.83],
        ['id' => '43150', 'name' => 'Visakhapatnam',    'code' => 'fm35', 'country' => 'IN', 'lat' => 17.72, 'lon' => 83.23],
        ['id' => '43371', 'name' => 'Thiruvananthapuram','code' => 'fm35','country' => 'IN', 'lat' => 8.48,  'lon' => 76.95],
        ['id' => '42027', 'name' => 'Srinagar',         'code' => 'fm35', 'country' => 'IN', 'lat' => 34.08, 'lon' => 74.83],
        ['id' => '42339', 'name' => 'Jodhpur',          'code' => 'fm35', 'country' => 'IN', 'lat' => 26.30, 'lon' => 73.02],
        ['id' => '42111', 'name' => 'Patiala / Dehradun','code' => 'fm35','country' => 'IN', 'lat' => 30.33, 'lon' => 76.47],
        ['id' => '42724', 'name' => 'Agartala',         'code' => 'fm35', 'country' => 'IN', 'lat' => 23.88, 'lon' => 91.25],
        ['id' => '43192', 'name' => 'Goa Panjim',       'code' => 'fm35', 'country' => 'IN', 'lat' => 15.48, 'lon' => 73.82],
        // Global reference RAOB hubs
        ['id' => '71815', 'name' => 'Stephenville Ua',  'code' => 'fm35', 'country' => 'CA', 'lat' => 48.55, 'lon' => -58.55],
        ['id' => '71802', 'name' => 'St Johns West Ua', 'code' => 'fm35', 'country' => 'CA', 'lat' => 47.52, 'lon' => -52.78],
        ['id' => '10410', 'name' => 'Essen Bredeney UA','code' => 'fm35', 'country' => 'DE', 'lat' => 51.40, 'lon' => 6.97],
        ['id' => '10304', 'name' => 'Meppen UA',        'code' => 'fm35', 'country' => 'DE', 'lat' => 52.72, 'lon' => 7.32]
    ];
}

$coordKey = sprintf('%.2f_%.2f', $lat, $lon);
$gridLat  = round($lat * 20) / 20;
$gridLon  = round($lon * 20) / 20;
$gridKey  = sprintf('%.2f_%.2f', $gridLat, $gridLon);

/**
 * Shared 10x10 degree AWC METAR/stationinfo tile cache (10 min TTL) so nearby
 * map clicks never trigger redundant aviationweather.gov HTTP calls.
 */
function wxGetAwcTileData($lat, $lon, $cacheDir, $refresh = false, $prefetchedMulti = null) {
    $tLat = intval(floor($lat / 10.0) * 10);
    $tLon = intval(floor($lon / 10.0) * 10);
    $tileFile = "{$cacheDir}/awc_tile_{$tLat}_{$tLon}.json";
    if (!$refresh && ($cached = wxReadCache($tileFile, 600))) {
        $dec = @json_decode($cached, true);
        if (is_array($dec)) return $dec;
    }
    $sLat = max(-89, $tLat - 5);
    $nLat = min(89, $tLat + 15);
    $wLon = $tLon - 5;
    $eLon = $tLon + 15;
    if (is_array($prefetchedMulti) && (isset($prefetchedMulti['awc_metar']) || isset($prefetchedMulti['awc_stinfo']))) {
        $multi = [
            'metar'  => $prefetchedMulti['awc_metar'] ?? null,
            'stinfo' => $prefetchedMulti['awc_stinfo'] ?? null
        ];
    } else {
        $multi = wxCurlMultiGet([
            'metar'  => "https://aviationweather.gov/api/data/metar?bbox={$sLat},{$wLon},{$nLat},{$eLon}&format=json",
            'stinfo' => "https://aviationweather.gov/api/data/stationinfo?bbox={$sLat},{$wLon},{$nLat},{$eLon}&format=json"
        ], 8);
    }
    $out = [
        'metar'  => !empty($multi['metar']) ? (@json_decode($multi['metar'], true) ?: []) : [],
        'stinfo' => !empty($multi['stinfo']) ? (@json_decode($multi['stinfo'], true) ?: []) : []
    ];
    if (!empty($out['metar']) || !empty($out['stinfo'])) {
        @file_put_contents($tileFile, json_encode($out, JSON_UNESCAPED_SLASHES), LOCK_EX);
    } elseif (file_exists($tileFile)) {
        $stale = @json_decode(@file_get_contents($tileFile), true);
        if (is_array($stale)) return $stale;
    }
    return $out;
}

function wxResolveLocalPlace($lat, $lon, $baseDir, $maxKm = 12.0) {
    $best = null;
    $bestDist = $maxKm;
    $citiesPath = $baseDir . '/data/india_all_cities_aqi.json';
    if (file_exists($citiesPath) && wxHaversineKm($lat, $lon, 22.5, 82.0) < 2500) {
        $cd = @json_decode(@file_get_contents($citiesPath), true);
        foreach (($cd['cities'] ?? []) as $c) {
            if (!isset($c['lat'], $c['lon'])) continue;
            $d = wxHaversineKm($lat, $lon, floatval($c['lat']), floatval($c['lon']));
            if ($d < $bestDist) {
                $bestDist = $d;
                $best = [
                    'name'     => $c['name'],
                    'state'    => $c['state'] ?? 'India',
                    'district' => $c['district'] ?? '',
                    'country'  => 'India',
                    'dist_km'  => $d
                ];
            }
        }
    }
    return $best;
}

function wxBuildForecastPayload($lat, $lon, $model, $days, $refresh, $cacheDir, $gridKey, $MODEL_META, $prefetchedMulti = null) {
    $modelDays = min($days, $MODEL_META[$model]['max_days']);
    $cacheFile = "{$cacheDir}/fcst_v2_{$gridKey}_{$model}_{$modelDays}d.json";

    if (!$refresh && ($cached = wxReadCache($cacheFile, 900))) {
        return ['json' => $cached, 'hit' => true];
    }

    $hourlyVars = implode(',', [
        'temperature_2m', 'apparent_temperature', 'dew_point_2m', 'relative_humidity_2m',
        'precipitation', 'rain', 'showers', 'snowfall', 'weather_code', 'pressure_msl',
        'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high',
        'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m',
        'wind_speed_80m', 'wind_speed_120m', 'freezing_level_height', 'cape'
    ]);
    $dailyVars = 'sunrise,sunset,uv_index_max,precipitation_sum,temperature_2m_max,temperature_2m_min,weather_code';

    $urlForecast = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}"
                 . "&hourly={$hourlyVars}&daily={$dailyVars}&models={$model}"
                 . "&wind_speed_unit=kn&timezone=auto&forecast_days={$modelDays}";
    $urlElev = "https://api.open-meteo.com/v1/elevation?latitude={$lat}&longitude={$lon}";

    $multi = is_array($prefetchedMulti)
        ? ['fcst' => $prefetchedMulti['fcst'] ?? null, 'elev' => $prefetchedMulti['elev'] ?? null]
        : wxCurlMultiGet(['fcst' => $urlForecast, 'elev' => $urlElev], 12);
    $parsed = !empty($multi['fcst']) ? @json_decode($multi['fcst'], true) : null;
    $elevParsed = !empty($multi['elev']) ? @json_decode($multi['elev'], true) : null;

    if ((!$parsed || empty($parsed['hourly']['time'])) && $model !== 'best_match') {
        $fbUrl = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}"
               . "&hourly={$hourlyVars}&daily={$dailyVars}&models=best_match"
               . "&wind_speed_unit=kn&timezone=auto&forecast_days=16";
        $rawFb = wxCurlGet($fbUrl, 12);
        $parsed = $rawFb ? @json_decode($rawFb, true) : null;
    }

    if (!$parsed || empty($parsed['hourly']['time'])) {
        if (file_exists($cacheFile)) {
            return ['json' => @file_get_contents($cacheFile), 'hit' => true];
        }
        // Fallback to nearest cached grid forecast within 2.5 deg when upstream rate-limits (429)
        $bestNear = null; $bestNearDist = 280.0;
        foreach (glob("{$cacheDir}/fcst_v2_*.json") ?: [] as $cf) {
            if (preg_match('/fcst_v2_(-?\d+\.\d+)_(-?\d+\.\d+)_/', basename($cf), $cm)) {
                $dKm = wxHaversineKm($lat, $lon, floatval($cm[1]), floatval($cm[2]));
                if ($dKm < $bestNearDist && filesize($cf) > 500) {
                    $bestNearDist = $dKm;
                    $bestNear = $cf;
                }
            }
        }
        if ($bestNear && ($nearJson = @file_get_contents($bestNear))) {
            return ['json' => $nearJson, 'hit' => true];
        }
        return ['json' => json_encode(['status' => 'error', 'message' => 'Forecast upstream unavailable']), 'hit' => false];
    }

    $h = &$parsed['hourly'];
    $n = count($h['time']);
    $cloudBase = [];
    $warnings  = [];
    for ($i = 0; $i < $n; $i++) {
        $t  = $h['temperature_2m'][$i] ?? null;
        $td = $h['dew_point_2m'][$i] ?? null;
        $cl = $h['cloud_cover_low'][$i] ?? 0;
        $cm = $h['cloud_cover_mid'][$i] ?? 0;
        $ch = $h['cloud_cover_high'][$i] ?? 0;
        if ($t !== null && $td !== null && ($cl > 15 || $cm > 35)) {
            $lcl = max(0, round((($t - $td) * 125) / 50) * 50);
            if ($cl <= 15 && $cm > 35) $lcl = max($lcl, 2200);
            $cloudBase[] = $lcl;
        } elseif ($ch > 50) {
            $cloudBase[] = 6500;
        } else {
            $cloudBase[] = null;
        }

        $p = $h['precipitation'][$i] ?? 0;
        $sn = $h['snowfall'][$i] ?? 0;
        $wg = $h['wind_gusts_10m'][$i] ?? 0;
        $cp = $h['cape'][$i] ?? 0;
        if ($p > 0.2 && $sn <= 0 && $t !== null && $t <= 0.5) {
            $warnings[] = 'Freezing rain';
        } elseif ($sn >= 1.0) {
            $warnings[] = 'Heavy snow';
        } elseif ($p >= 7.0) {
            $warnings[] = 'Heavy rain';
        } elseif ($cp >= 1200) {
            $warnings[] = 'Severe T-Storm';
        } elseif ($wg >= 34) {
            $warnings[] = 'Gale gusts';
        } elseif ($t !== null && $t >= 41) {
            $warnings[] = 'Heat wave';
        } else {
            $warnings[] = null;
        }
    }
    $h['cloud_base_m'] = $cloudBase;
    $h['warning_flag'] = $warnings;

    $modelElev = $parsed['elevation'] ?? null;
    $demElev   = $elevParsed['elevation'][0] ?? $modelElev;
    $duskArr   = [];
    foreach (($parsed['daily']['sunset'] ?? []) as $ss) {
        $duskArr[] = wxComputeDuskIso($ss, $lat);
    }
    if (!empty($parsed['daily'])) {
        $parsed['daily']['dusk'] = $duskArr;
    }

    $payload = json_encode([
        'status'          => 'success',
        'model'           => $model,
        'model_meta'      => $MODEL_META[$model],
        'models_list'     => $MODEL_META,
        'latitude'        => $parsed['latitude'] ?? $lat,
        'longitude'       => $parsed['longitude'] ?? $lon,
        'elevation'       => $demElev,
        'model_elevation' => $modelElev,
        'timezone'        => $parsed['timezone'] ?? 'Asia/Kolkata',
        'utc_offset_s'    => $parsed['utc_offset_seconds'] ?? 19800,
        'timezone_abbr'   => $parsed['timezone_abbreviation'] ?? 'IST',
        'hourly'          => $parsed['hourly'],
        'daily'           => $parsed['daily'] ?? [],
        'updated_at'      => date('c')
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    @file_put_contents($cacheFile, $payload, LOCK_EX);
    return ['json' => $payload, 'hit' => false];
}

// ----------------------------------------------------------------------------
// 0. ACTION: POINT_BUNDLE (Unified Single-Trip Forecast + Meta + Nearest Stations)
// ----------------------------------------------------------------------------
if ($action === 'point_bundle') {
    $tStart = microtime(true);
    $modelDays = min($days, $MODEL_META[$model]['max_days']);
    $fcstCacheFile = "{$cacheDir}/fcst_v2_{$gridKey}_{$model}_{$modelDays}d.json";
    $stCacheFile   = "{$cacheDir}/stations_v3_{$gridKey}_{$sortMode}.json";
    $locCacheFile  = "{$cacheDir}/loc_v3_{$coordKey}.json";

    $fcstCached = !$refresh ? wxReadCache($fcstCacheFile, 900) : null;
    $stCached   = !$refresh ? wxReadCache($stCacheFile, 600) : null;
    $locCached  = !$refresh ? wxReadCache($locCacheFile, 604800) : null;

    $urls = [];
    if (!$fcstCached) {
        $hourlyVars = implode(',', [
            'temperature_2m', 'apparent_temperature', 'dew_point_2m', 'relative_humidity_2m',
            'precipitation', 'rain', 'showers', 'snowfall', 'weather_code', 'pressure_msl',
            'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high',
            'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m',
            'wind_speed_80m', 'wind_speed_120m', 'freezing_level_height', 'cape'
        ]);
        $dailyVars = 'sunrise,sunset,uv_index_max,precipitation_sum,temperature_2m_max,temperature_2m_min,weather_code';
        $urls['fcst'] = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}"
                      . "&hourly={$hourlyVars}&daily={$dailyVars}&models={$model}"
                      . "&wind_speed_unit=kn&timezone=auto&forecast_days={$modelDays}";
        $urls['elev'] = "https://api.open-meteo.com/v1/elevation?latitude={$lat}&longitude={$lon}";
    }

    $tLat = intval(floor($lat / 10.0) * 10);
    $tLon = intval(floor($lon / 10.0) * 10);
    $tileFile = "{$cacheDir}/awc_tile_{$tLat}_{$tLon}.json";
    if (!$stCached && ($refresh || !wxReadCache($tileFile, 600))) {
        $sLat = max(-89, $tLat - 5); $nLat = min(89, $tLat + 15);
        $wLon = $tLon - 5;           $eLon = $tLon + 15;
        $urls['awc_metar']  = "https://aviationweather.gov/api/data/metar?bbox={$sLat},{$wLon},{$nLat},{$eLon}&format=json";
        $urls['awc_stinfo'] = "https://aviationweather.gov/api/data/stationinfo?bbox={$sLat},{$wLon},{$nLat},{$eLon}&format=json";
    }

    $localPlace = !$locCached ? wxResolveLocalPlace($lat, $lon, $baseDir, 12.0) : null;
    if (!$locCached && !$localPlace) {
        $urls['nom'] = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat={$lat}&lon={$lon}&zoom=12&accept-language=en";
    }

    $prefetched = !empty($urls) ? wxCurlMultiGet($urls, 12) : [];

    // 1. Forecast
    if ($fcstCached) {
        $fcstData = @json_decode($fcstCached, true);
    } else {
        $fcRes = wxBuildForecastPayload($lat, $lon, $model, $days, $refresh, $cacheDir, $gridKey, $MODEL_META, $prefetched);
        $fcstData = @json_decode($fcRes['json'], true);
    }
    $demElev = $fcstData['elevation'] ?? null;

    // 2. Location meta (using local place first, else Nominatim, reusing DEM elev)
    if ($locCached) {
        $locData = @json_decode($locCached, true);
    } else {
        $parsedNom = !empty($prefetched['nom']) ? @json_decode($prefetched['nom'], true) : null;
        $addr = $parsedNom['address'] ?? [];
        if ($localPlace) {
            $name = $localPlace['name'];
            $state = $localPlace['state'];
            $district = $localPlace['district'];
            $country = $localPlace['country'];
        } else {
            $name = $addr['village'] ?? $addr['town'] ?? $addr['city'] ?? $addr['suburb'] ?? $addr['county'] ?? $addr['state_district'] ?? $parsedNom['name'] ?? null;
            $state = $addr['state'] ?? $addr['country'] ?? '';
            $district = $addr['state_district'] ?? $addr['county'] ?? '';
            $country = $addr['country'] ?? '';
            if (!$name) {
                $fb = wxResolveLocalPlace($lat, $lon, $baseDir, 80.0);
                if ($fb) { $name = $fb['name']; $state = $fb['state']; $district = $fb['district']; $country = $fb['country']; }
            }
        }
        $display = $name ? ($state ? "{$name}, {$state}" : $name) : sprintf('%.3f°, %.3f°', $lat, $lon);
        $locData = [
            'status'       => 'success',
            'name'         => $name ?: $display,
            'display_name' => $display,
            'state'        => $state,
            'district'     => $district,
            'country'      => $country,
            'elevation_m'  => $demElev !== null ? round(floatval($demElev)) : null
        ];
        @file_put_contents($locCacheFile, json_encode($locData, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX);
    }

    // 3. Nearest stations (served from regional tile + local master datasets)
    if ($stCached) {
        $stData = @json_decode($stCached, true);
    } else {
        $awcTile = wxGetAwcTileData($lat, $lon, $cacheDir, $refresh, $prefetched);
        $metarList = $awcTile['metar'] ?? [];
        $stInfoList = $awcTile['stinfo'] ?? [];

        $wmoLookup = [];
        $masterApFile = $baseDir . '/data/indian_airports_master.json';
        if (file_exists($masterApFile)) {
            $mAp = @json_decode(@file_get_contents($masterApFile), true);
            foreach (($mAp['airports'] ?? []) as $ap) {
                if (!empty($ap['icao']) && !empty($ap['wmo'])) $wmoLookup[strtoupper($ap['icao'])] = $ap['wmo'];
            }
        }
        foreach ($stInfoList as $si) {
            $ic = strtoupper($si['icaoId'] ?? ($si['id'] ?? ''));
            if ($ic && !empty($si['wmoId'])) $wmoLookup[$ic] = $si['wmoId'];
        }

        $stations = []; $seenIds = []; $nowTs = time();
        foreach ($metarList as $m) {
            $mLat = isset($m['lat']) ? floatval($m['lat']) : null;
            $mLon = isset($m['lon']) ? floatval($m['lon']) : null;
            if ($mLat === null || $mLon === null) continue;
            $dist = round(wxHaversineKm($lat, $lon, $mLat, $mLon), 1);
            if ($dist > 550) continue;
            $id = strtoupper($m['icaoId'] ?? 'METAR');
            if (isset($seenIds[$id])) continue;
            $seenIds[$id] = true;
            $obsTs = !empty($m['reportTime']) ? strtotime($m['reportTime']) : (!empty($m['obsTime']) ? intval($m['obsTime']) : $nowTs);
            $stations[] = [
                'id' => $id, 'icao' => $id, 'wmo' => $wmoLookup[$id] ?? '',
                'name' => $m['name'] ?? ($id . ' Airport'), 'type' => 'METAR', 'station_kind' => 'airport',
                'priority' => 1, 'lat' => $mLat, 'lon' => $mLon, 'distance' => $dist,
                'age_min' => max(0, round(($nowTs - $obsTs) / 60)),
                'temp_c' => isset($m['temp']) ? round(floatval($m['temp']), 1) : null,
                'dewp_c' => isset($m['dewp']) ? round(floatval($m['dewp']), 1) : null,
                'wind_kt' => isset($m['wspd']) ? intval($m['wspd']) : null,
                'wind_gust' => isset($m['wgst']) ? intval($m['wgst']) : null,
                'wind_dir' => (isset($m['wdir']) && is_numeric($m['wdir'])) ? intval($m['wdir']) : null,
                'pres_hpa' => isset($m['altim']) ? round(floatval($m['altim']), 0) : null,
                'raw_ob' => $m['rawOb'] ?? ''
            ];
        }

        $wmoCandidates = [];
        $indiaWmoFile = $baseDir . '/data/cache/ogimet/india_wmo_coords.json';
        if (file_exists($indiaWmoFile) && wxHaversineKm($lat, $lon, 22.5, 82.0) < 2500) {
            $iw = @json_decode(@file_get_contents($indiaWmoFile), true) ?: [];
            foreach ($iw as $st) {
                if (!isset($st['lat'], $st['lon'])) continue;
                $d = wxHaversineKm($lat, $lon, floatval($st['lat']), floatval($st['lon']));
                if ($d <= 450) {
                    $wKmh = is_numeric($st['wind_kmh'] ?? '') ? floatval($st['wind_kmh']) : null;
                    $wmoCandidates[] = [
                        'id' => $st['wmo'], 'wmo' => $st['wmo'],
                        'name' => ($st['name'] ?? 'WMO') . (!empty($st['state']) ? ', ' . $st['state'] : ''),
                        'type' => 'WMO', 'station_kind' => 'wmo', 'priority' => 1,
                        'lat' => floatval($st['lat']), 'lon' => floatval($st['lon']), 'distance' => round($d, 1),
                        'age_min' => 30,
                        'temp_c' => is_numeric($st['temp_avg'] ?? '') ? round(floatval($st['temp_avg']), 1) : null,
                        'dewp_c' => is_numeric($st['dewp'] ?? '') ? round(floatval($st['dewp']), 1) : null,
                        'wind_kt' => ($wKmh !== null) ? round($wKmh * 0.539957) : null,
                        'wind_gust' => null, 'wind_dir' => null,
                        'pres_hpa' => is_numeric($st['mslp_hpa'] ?? '') ? round(floatval($st['mslp_hpa']), 0) : null
                    ];
                }
            }
        }
        usort($wmoCandidates, fn($a, $b) => $a['distance'] <=> $b['distance']);
        foreach (array_slice($wmoCandidates, 0, 5) as $wc) {
            if (!isset($seenIds[$wc['id']])) { $seenIds[$wc['id']] = true; $stations[] = $wc; }
        }

        $aqiJsonPath = $baseDir . '/data/india_all_cities_aqi.json';
        if (file_exists($aqiJsonPath) && wxHaversineKm($lat, $lon, 22.5, 82.0) < 2400) {
            $master = @json_decode(@file_get_contents($aqiJsonPath), true);
            if (!empty($master['cities'])) {
                $cityMatches = [];
                foreach ($master['cities'] as $c) {
                    $dist = wxHaversineKm($lat, $lon, floatval($c['lat']), floatval($c['lon']));
                    if ($dist <= 450) { $c['_dist'] = round($dist, 1); $cityMatches[] = $c; }
                }
                usort($cityMatches, fn($a, $b) => $a['_dist'] <=> $b['_dist']);
                foreach (array_slice($cityMatches, 0, 4) as $cm) {
                    $p25 = round(floatval($cm['base_pm25'] ?? 35)); $p10 = round(floatval($cm['base_pm10'] ?? 60));
                    $aqi = min(500, max(10, round(($p25 <= 30) ? ($p25 / 30) * 50 : 50 + (($p25 - 30) / 30) * 50)));
                    $stations[] = [
                        'id' => 'CPCB_' . ($cm['id'] ?? $cm['name']), 'name' => ($cm['name'] ?? 'City') . ', ' . ($cm['state'] ?? ''),
                        'type' => 'AIR QUALITY', 'station_kind' => 'aqi', 'priority' => 3,
                        'lat' => floatval($cm['lat']), 'lon' => floatval($cm['lon']), 'distance' => $cm['_dist'],
                        'age_min' => 15, 'aqi' => $aqi, 'pm25' => $p25, 'pm10' => $p10
                    ];
                }
            }
        }
        if ($sortMode === 'distance') {
            usort($stations, fn($a, $b) => $a['distance'] <=> $b['distance']);
        } else {
            usort($stations, fn($a, $b) => ($a['priority'] !== $b['priority']) ? ($a['priority'] <=> $b['priority']) : ($a['distance'] <=> $b['distance']));
        }
        $stations = array_slice($stations, 0, 14);
        $stData = ['status' => 'success', 'mode' => $sortMode, 'count' => count($stations), 'stations' => $stations, 'updated_at' => date('c')];
        @file_put_contents($stCacheFile, json_encode($stData, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX);
    }

    echo json_encode([
        'status'           => 'success',
        'forecast'         => $fcstData,
        'location_meta'    => $locData,
        'nearest_stations' => $stData,
        'is_coastal'       => ($demElev === null || floatval($demElev) <= 25.0),
        'elapsed_ms'       => round((microtime(true) - $tStart) * 1000, 1)
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// ----------------------------------------------------------------------------
// 1. ACTION: FORECAST (Single Model up to 16 days + DEM Elevation + Warnings)
// ----------------------------------------------------------------------------
if ($action === 'forecast') {
    $res = wxBuildForecastPayload($lat, $lon, $model, $days, $refresh, $cacheDir, $gridKey, $MODEL_META);
    if ($res['hit']) header('X-Cache: HIT');
    echo $res['json'];
    exit();
}

// ----------------------------------------------------------------------------
// 2. ACTION: AIRGRAM & SOUNDING (Upper-Air Pressure Levels 1000 -> 150 hPa + Skew-T)
// ----------------------------------------------------------------------------
if ($action === 'airgram' || $action === 'sounding') {
    $airDays = min(7, $days, $MODEL_META[$model]['max_days']);
    $airModel = in_array($model, ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless', 'best_match']) ? $model : 'best_match';
    $cacheFile = "{$cacheDir}/airgram_v2_{$gridKey}_{$airModel}_{$airDays}d.json";

    if (!$refresh && ($cached = wxReadCache($cacheFile, 1200))) {
        header('X-Cache: HIT');
        echo $cached;
        exit();
    }

    $levels = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150];
    $vars = [
        'temperature_2m', 'dew_point_2m', 'pressure_msl', 'precipitation', 'rain', 'showers', 'snowfall',
        'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'freezing_level_height', 'cape'
    ];
    foreach ($levels as $lvl) {
        $vars[] = "temperature_{$lvl}hPa";
        $vars[] = "wind_speed_{$lvl}hPa";
        $vars[] = "wind_direction_{$lvl}hPa";
        $vars[] = "relative_humidity_{$lvl}hPa";
        $vars[] = "geopotential_height_{$lvl}hPa";
    }

    $url = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}"
         . "&hourly=" . implode(',', $vars)
         . "&models={$airModel}&wind_speed_unit=kn&timezone=auto&forecast_days={$airDays}";

    $raw = wxCurlGet($url, 18);
    $parsed = $raw ? @json_decode($raw, true) : null;

    if (!$parsed || empty($parsed['hourly']['time'])) {
        $fbUrl = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}"
               . "&hourly=" . implode(',', $vars)
               . "&models=gfs_seamless&wind_speed_unit=kn&timezone=auto&forecast_days={$airDays}";
        $rawFb = wxCurlGet($fbUrl, 18);
        $parsed = $rawFb ? @json_decode($rawFb, true) : null;
        $airModel = 'gfs_seamless';
    }

    if (!$parsed || empty($parsed['hourly']['time'])) {
        echo json_encode(['status' => 'error', 'message' => 'Upper-air profile unavailable']);
        exit();
    }

    // Add dew_point_{lvl}hPa and cloud_base_m
    $h = &$parsed['hourly'];
    $n = count($h['time']);
    foreach ($levels as $lvl) {
        $tdArr = [];
        for ($i = 0; $i < $n; $i++) {
            $tVal = $h["temperature_{$lvl}hPa"][$i] ?? null;
            $rhVal = $h["relative_humidity_{$lvl}hPa"][$i] ?? null;
            $tdArr[] = wxComputeDewPoint($tVal, $rhVal);
        }
        $h["dew_point_{$lvl}hPa"] = $tdArr;
    }

    $cloudBase = [];
    for ($i = 0; $i < $n; $i++) {
        $t = $h['temperature_2m'][$i] ?? null;
        $td = $h['dew_point_2m'][$i] ?? null;
        $cl = $h['cloud_cover_low'][$i] ?? 0;
        if ($t !== null && $td !== null && $cl > 15) {
            $cloudBase[] = max(0, round((($t - $td) * 125) / 50) * 50);
        } else {
            $cloudBase[] = null;
        }
    }
    $h['cloud_base_m'] = $cloudBase;

    // Nearest radiosonde stations with synoptic FM35/FM94 release age
    $nowUtc = time();
    $utcHr  = intval(gmdate('H', $nowUtc));
    $lastSynTs = ($utcHr >= 14) ? gmmktime(12, 0, 0) : (($utcHr >= 2) ? gmmktime(0, 0, 0) : gmmktime(12, 0, 0) - 86400);
    $ageHrs = max(1, intval(round(($nowUtc - $lastSynTs) / 3600)));

    $radiosondes = wxGetRadiosondeList();
    foreach ($radiosondes as &$rs) {
        $rs['distance_km'] = round(wxHaversineKm($lat, $lon, $rs['lat'], $rs['lon']), 1);
        $rs['code'] = $rs['code'] ?? 'fm35';
        $rs['age_hours'] = $ageHrs;
        $rs['launch_utc'] = gmdate('d M H:i\Z', $lastSynTs);
    }
    usort($radiosondes, fn($a, $b) => $a['distance_km'] <=> $b['distance_km']);
    $nearestRadiosondes = array_slice($radiosondes, 0, 6);

    $payload = json_encode([
        'status'              => 'success',
        'model'               => $airModel,
        'model_meta'          => $MODEL_META[$airModel] ?? ['label' => $airModel],
        'levels'              => $levels,
        'elevation'           => $parsed['elevation'] ?? null,
        'timezone'            => $parsed['timezone'] ?? 'Asia/Kolkata',
        'nearest_radiosondes' => $nearestRadiosondes,
        'hourly'              => $h,
        'updated_at'          => date('c')
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    @file_put_contents($cacheFile, $payload, LOCK_EX);
    echo $payload;
    exit();
}

// ----------------------------------------------------------------------------
// 3. ACTION: COMPARE (Parallel Multi-Model Comparison + Wind Matrix)
// ----------------------------------------------------------------------------
if ($action === 'compare') {
    $reqDays = min(16, max(5, $days));
    $cacheFile = "{$cacheDir}/compare_v2_{$gridKey}_{$reqDays}d.json";

    if (!$refresh && ($cached = wxReadCache($cacheFile, 1200))) {
        header('X-Cache: HIT');
        echo $cached;
        exit();
    }

    $compareVars = implode(',', [
        'temperature_2m', 'apparent_temperature', 'dew_point_2m', 'weather_code',
        'precipitation', 'rain', 'showers', 'snowfall', 'pressure_msl',
        'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high',
        'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m', 'freezing_level_height'
    ]);

    $compareModels = ['best_match', 'gfs_seamless', 'ecmwf_ifs025', 'icon_seamless', 'gem_seamless'];
    $urlsMap = [];
    foreach ($compareModels as $mKey) {
        $mDays = min($reqDays, $MODEL_META[$mKey]['max_days']);
        $urlsMap[$mKey] = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}"
                        . "&hourly={$compareVars}&models={$mKey}"
                        . "&wind_speed_unit=kn&timezone=auto&forecast_days={$mDays}";
    }

    $responses = wxCurlMultiGet($urlsMap, 18);
    $modelsOut = [];
    foreach ($compareModels as $mKey) {
        $raw = $responses[$mKey] ?? null;
        $parsed = $raw ? @json_decode($raw, true) : null;
        if ($parsed && !empty($parsed['hourly']['time'])) {
            $modelsOut[$mKey] = [
                'id'        => $mKey,
                'meta'      => $MODEL_META[$mKey],
                'elevation' => $parsed['elevation'] ?? null,
                'timezone'  => $parsed['timezone'] ?? 'Asia/Kolkata',
                'hourly'    => $parsed['hourly']
            ];
        }
    }

    if (empty($modelsOut)) {
        echo json_encode(['status' => 'error', 'message' => 'Multi-model compare fetch failed']);
        exit();
    }

    $payload = json_encode([
        'status'     => 'success',
        'latitude'   => $lat,
        'longitude'  => $lon,
        'models'     => $modelsOut,
        'updated_at' => date('c')
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    @file_put_contents($cacheFile, $payload, LOCK_EX);
    echo $payload;
    exit();
}

// ----------------------------------------------------------------------------
// 4. ACTION: NEAREST_STATIONS (Live Global METAR, WMO SYNOP, Buoys & CPCB/PWS)
// ----------------------------------------------------------------------------
if ($action === 'nearest_stations') {
    $cacheFile = "{$cacheDir}/stations_v3_{$gridKey}_{$sortMode}.json";
    if (!$refresh && ($cached = wxReadCache($cacheFile, 600))) {
        header('X-Cache: HIT');
        echo $cached;
        exit();
    }

    // 1. Live Aviation METARs + AWC stationinfo from shared 10x10 degree tile cache
    $awcTile = wxGetAwcTileData($lat, $lon, $cacheDir, $refresh);
    $metarList = $awcTile['metar'] ?? [];
    $stInfoList = $awcTile['stinfo'] ?? [];

    // Build ICAO -> wmoId lookup from master dataset + AWC stationinfo
    $wmoLookup = [];
    $masterApFile = $baseDir . '/data/indian_airports_master.json';
    if (file_exists($masterApFile)) {
        $mAp = @json_decode(@file_get_contents($masterApFile), true);
        foreach (($mAp['airports'] ?? []) as $ap) {
            if (!empty($ap['icao']) && !empty($ap['wmo'])) {
                $wmoLookup[strtoupper($ap['icao'])] = $ap['wmo'];
            }
        }
    }
    if (is_array($stInfoList)) {
        foreach ($stInfoList as $si) {
            $ic = strtoupper($si['icaoId'] ?? ($si['id'] ?? ''));
            if ($ic && !empty($si['wmoId'])) $wmoLookup[$ic] = $si['wmoId'];
        }
    }

    $stations = [];
    $seenIds = [];
    $nowTs = time();
    if (is_array($metarList)) {
        foreach ($metarList as $m) {
            $mLat = isset($m['lat']) ? floatval($m['lat']) : null;
            $mLon = isset($m['lon']) ? floatval($m['lon']) : null;
            if ($mLat === null || $mLon === null) continue;
            $id = strtoupper($m['icaoId'] ?? 'METAR');
            $seenIds[$id] = true;
            $dist = round(wxHaversineKm($lat, $lon, $mLat, $mLon), 1);
            $obsTs = !empty($m['reportTime']) ? strtotime($m['reportTime']) : (!empty($m['obsTime']) ? intval($m['obsTime']) : $nowTs);
            $ageMin = max(0, round(($nowTs - $obsTs) / 60));

            $stations[] = [
                'id'           => $id,
                'icao'         => $id,
                'wmo'          => $wmoLookup[$id] ?? '',
                'name'         => $m['name'] ?? ($id . ' Airport'),
                'type'         => 'METAR',
                'station_kind' => 'airport',
                'priority'     => 1,
                'lat'          => $mLat,
                'lon'          => $mLon,
                'distance'     => $dist,
                'age_min'      => $ageMin,
                'temp_c'       => isset($m['temp']) ? round(floatval($m['temp']), 1) : null,
                'dewp_c'       => isset($m['dewp']) ? round(floatval($m['dewp']), 1) : null,
                'wind_kt'      => isset($m['wspd']) ? intval($m['wspd']) : null,
                'wind_gust'    => isset($m['wgst']) ? intval($m['wgst']) : null,
                'wind_dir'     => (isset($m['wdir']) && is_numeric($m['wdir'])) ? intval($m['wdir']) : null,
                'pres_hpa'     => isset($m['altim']) ? round(floatval($m['altim']), 0) : null,
                'raw_ob'       => $m['rawOb'] ?? ''
            ];
        }
    }

    // 2. Add nearby WMO Synoptic Stations (India 411 coords + Global AWC WMO stations + Radiosondes)
    $wmoCandidates = [];
    $indiaWmoFile = $baseDir . '/data/cache/ogimet/india_wmo_coords.json';
    if (file_exists($indiaWmoFile) && wxHaversineKm($lat, $lon, 22.5, 82.0) < 2500) {
        $iw = @json_decode(@file_get_contents($indiaWmoFile), true) ?: [];
        foreach ($iw as $st) {
            if (!isset($st['lat'], $st['lon'])) continue;
            $d = wxHaversineKm($lat, $lon, floatval($st['lat']), floatval($st['lon']));
            if ($d <= 450) {
                $wKmh = is_numeric($st['wind_kmh'] ?? '') ? floatval($st['wind_kmh']) : null;
                $wmoCandidates[] = [
                    'id'           => $st['wmo'],
                    'wmo'          => $st['wmo'],
                    'name'         => ($st['name'] ?? 'WMO') . (!empty($st['state']) ? ', ' . $st['state'] : ''),
                    'type'         => 'WMO',
                    'station_kind' => 'wmo',
                    'priority'     => 1,
                    'lat'          => floatval($st['lat']),
                    'lon'          => floatval($st['lon']),
                    'distance'     => round($d, 1),
                    'age_min'      => 30,
                    'temp_c'       => is_numeric($st['temp_avg'] ?? '') ? round(floatval($st['temp_avg']), 1) : null,
                    'dewp_c'       => is_numeric($st['dewp'] ?? '') ? round(floatval($st['dewp']), 1) : null,
                    'wind_kt'      => ($wKmh !== null) ? round($wKmh * 0.539957) : null,
                    'wind_gust'    => null,
                    'wind_dir'     => null,
                    'pres_hpa'     => is_numeric($st['mslp_hpa'] ?? '') ? round(floatval($st['mslp_hpa']), 0) : null
                ];
            }
        }
    }
    if (is_array($stInfoList)) {
        foreach ($stInfoList as $si) {
            if (empty($si['wmoId']) || !isset($si['lat'], $si['lon'])) continue;
            $wid = $si['wmoId'];
            $d = wxHaversineKm($lat, $lon, floatval($si['lat']), floatval($si['lon']));
            if ($d <= 450 && !isset($seenIds[$wid])) {
                $wmoCandidates[] = [
                    'id' => $wid, 'wmo' => $wid, 'icao' => $si['icaoId'] ?? '',
                    'name' => ($si['site'] ?? $wid) . ' WMO', 'type' => 'WMO', 'station_kind' => 'wmo',
                    'priority' => 2, 'lat' => floatval($si['lat']), 'lon' => floatval($si['lon']),
                    'distance' => round($d, 1), 'age_min' => 30, 'temp_c' => null, 'dewp_c' => null, 'wind_kt' => null, 'pres_hpa' => null
                ];
            }
        }
    }
    usort($wmoCandidates, fn($a, $b) => $a['distance'] <=> $b['distance']);
    foreach (array_slice($wmoCandidates, 0, 5) as $wc) {
        if (!isset($seenIds[$wc['id']])) {
            $seenIds[$wc['id']] = true;
            $stations[] = $wc;
        }
    }

    // 3. Merge cached Marine Buoys (NDBC) within 500km for ocean/coastal clicks
    $ndbcCache = $baseDir . '/data/cache/ogimet/ndbc_latest_obs.txt';
    if (file_exists($ndbcCache)) {
        $bTxt = @file_get_contents($ndbcCache);
        $buoys = [];
        foreach (preg_split('/\r?\n/', (string)$bTxt) as $ln) {
            if (!$ln || $ln[0] === '#') continue;
            $c = preg_split('/\s+/', trim($ln));
            if (count($c) < 16) continue;
            $la = floatval($c[1]); $lo = floatval($c[2]);
            $d = wxHaversineKm($lat, $lon, $la, $lo);
            if ($d <= 500) {
                $buoys[] = [
                    'id' => $c[0], 'name' => "Marine Buoy {$c[0]}", 'type' => 'BUOY', 'station_kind' => 'buoy',
                    'priority' => 2, 'lat' => $la, 'lon' => $lo, 'distance' => round($d, 1), 'age_min' => 25,
                    'temp_c' => ($c[17] !== 'MM') ? round(floatval($c[17]), 1) : null,
                    'dewp_c' => ($c[19] !== 'MM') ? round(floatval($c[19]), 1) : null,
                    'wind_kt' => ($c[9] !== 'MM') ? round(floatval($c[9]) * 1.94384) : null,
                    'wind_dir' => ($c[8] !== 'MM') ? intval($c[8]) : null,
                    'pres_hpa' => ($c[15] !== 'MM') ? round(floatval($c[15]), 0) : null,
                    'wvht_m' => ($c[11] !== 'MM') ? round(floatval($c[11]), 1) : null
                ];
            }
        }
        usort($buoys, fn($a, $b) => $a['distance'] <=> $b['distance']);
        foreach (array_slice($buoys, 0, 2) as $b) $stations[] = $b;
    }

    // 4. Merge nearest Indian CPCB 717-City Air Quality & PWS Stations
    $aqiJsonPath = $baseDir . '/data/india_all_cities_aqi.json';
    if (file_exists($aqiJsonPath) && wxHaversineKm($lat, $lon, 22.5, 82.0) < 2400) {
        $master = @json_decode(@file_get_contents($aqiJsonPath), true);
        if (!empty($master['cities'])) {
            $cityMatches = [];
            foreach ($master['cities'] as $c) {
                $cLat = floatval($c['lat']);
                $cLon = floatval($c['lon']);
                $dist = wxHaversineKm($lat, $lon, $cLat, $cLon);
                if ($dist <= 450) {
                    $c['_dist'] = round($dist, 1);
                    $cityMatches[] = $c;
                }
            }
            usort($cityMatches, fn($a, $b) => $a['_dist'] <=> $b['_dist']);
            foreach (array_slice($cityMatches, 0, 4) as $cm) {
                $p25 = round(floatval($cm['base_pm25'] ?? 35));
                $p10 = round(floatval($cm['base_pm10'] ?? 60));
                $aqi = min(500, max(10, round(($p25 <= 30) ? ($p25 / 30) * 50 : 50 + (($p25 - 30) / 30) * 50)));
                $stations[] = [
                    'id'           => 'CPCB_' . ($cm['id'] ?? $cm['name']),
                    'name'         => ($cm['name'] ?? 'City') . ', ' . ($cm['state'] ?? ''),
                    'type'         => 'AIR QUALITY',
                    'station_kind' => 'aqi',
                    'priority'     => 3,
                    'lat'          => floatval($cm['lat']),
                    'lon'          => floatval($cm['lon']),
                    'distance'     => $cm['_dist'],
                    'age_min'      => 15,
                    'aqi'          => $aqi,
                    'pm25'         => $p25,
                    'pm10'         => $p10
                ];
            }
        }
    }

    // 5. Fallback top grid node if no METAR/WMO nearby
    if (count(array_filter($stations, fn($s) => in_array($s['type'], ['METAR', 'WMO', 'BUOY']))) === 0) {
        $curUrl = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}"
                . "&current=temperature_2m,apparent_temperature,dew_point_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl"
                . "&wind_speed_unit=kn&timezone=auto";
        $curRaw = wxCurlGet($curUrl, 8);
        $curData = $curRaw ? @json_decode($curRaw, true) : null;
        if (!empty($curData['current'])) {
            $cur = $curData['current'];
            array_unshift($stations, [
                'id'           => 'SYNOP',
                'name'         => 'Nearest Synoptic Grid',
                'type'         => 'SYNOP',
                'station_kind' => 'synop_grid',
                'priority'     => 1,
                'lat'          => $lat,
                'lon'          => $lon,
                'distance'     => 0,
                'age_min'      => 10,
                'temp_c'       => isset($cur['temperature_2m']) ? round($cur['temperature_2m'], 1) : null,
                'dewp_c'       => isset($cur['dew_point_2m']) ? round($cur['dew_point_2m'], 1) : null,
                'wind_kt'      => isset($cur['wind_speed_10m']) ? round($cur['wind_speed_10m']) : null,
                'wind_gust'    => isset($cur['wind_gusts_10m']) ? round($cur['wind_gusts_10m']) : null,
                'wind_dir'     => isset($cur['wind_direction_10m']) ? round($cur['wind_direction_10m']) : null,
                'pres_hpa'     => isset($cur['pressure_msl']) ? round($cur['pressure_msl']) : null
            ]);
        }
    }

    if ($sortMode === 'distance') {
        usort($stations, fn($a, $b) => $a['distance'] <=> $b['distance']);
    } else {
        usort($stations, function ($a, $b) {
            if ($a['priority'] !== $b['priority']) return $a['priority'] <=> $b['priority'];
            return $a['distance'] <=> $b['distance'];
        });
    }

    $stations = array_slice($stations, 0, 14);
    $payload = json_encode([
        'status'     => 'success',
        'mode'       => $sortMode,
        'count'      => count($stations),
        'stations'   => $stations,
        'updated_at' => date('c')
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    @file_put_contents($cacheFile, $payload, LOCK_EX);
    echo $payload;
    exit();
}

// ----------------------------------------------------------------------------
// 5. ACTION: AIR_QUALITY & POLLEN (5-Day Hourly CAMS)
// ----------------------------------------------------------------------------
if ($action === 'air_quality') {
    $cacheFile = "{$cacheDir}/aqi_{$gridKey}.json";
    if (!$refresh && ($cached = wxReadCache($cacheFile, 1800))) {
        header('X-Cache: HIT');
        echo $cached;
        exit();
    }

    $aqiVars = implode(',', [
        'pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide', 'sulphur_dioxide', 'carbon_monoxide',
        'dust', 'uv_index', 'alder_pollen', 'birch_pollen', 'grass_pollen',
        'mugwort_pollen', 'olive_pollen', 'ragweed_pollen'
    ]);
    $url = "https://air-quality-api.open-meteo.com/v1/air-quality?latitude={$lat}&longitude={$lon}"
         . "&hourly={$aqiVars}&timezone=auto&forecast_days=5";

    $raw = wxCurlGet($url, 14);
    $parsed = $raw ? @json_decode($raw, true) : null;

    if (!$parsed || empty($parsed['hourly']['time'])) {
        echo json_encode(['status' => 'error', 'message' => 'Air quality upstream unavailable']);
        exit();
    }

    $pm25Arr = $parsed['hourly']['pm2_5'] ?? [];
    $pm10Arr = $parsed['hourly']['pm10'] ?? [];
    $cpcbAqi = [];
    $count = count($parsed['hourly']['time']);
    for ($i = 0; $i < $count; $i++) {
        $p25 = $pm25Arr[$i] ?? null;
        $p10 = $pm10Arr[$i] ?? null;
        $a25 = 0; $a10 = 0;
        if ($p25 !== null) {
            if ($p25 <= 30) $a25 = ($p25 / 30) * 50;
            elseif ($p25 <= 60) $a25 = 50 + (($p25 - 30) / 30) * 50;
            elseif ($p25 <= 90) $a25 = 100 + (($p25 - 60) / 30) * 100;
            elseif ($p25 <= 120) $a25 = 200 + (($p25 - 90) / 30) * 100;
            elseif ($p25 <= 250) $a25 = 300 + (($p25 - 120) / 130) * 100;
            else $a25 = 400 + (($p25 - 250) / 130) * 100;
        }
        if ($p10 !== null) {
            if ($p10 <= 50) $a10 = ($p10 / 50) * 50;
            elseif ($p10 <= 100) $a10 = 50 + (($p10 - 50) / 50) * 50;
            elseif ($p10 <= 250) $a10 = 100 + (($p10 - 100) / 150) * 100;
            elseif ($p10 <= 350) $a10 = 200 + (($p10 - 250) / 100) * 100;
            elseif ($p10 <= 430) $a10 = 300 + (($p10 - 350) / 80) * 100;
            else $a10 = 400 + (($p10 - 430) / 80) * 100;
        }
        $cpcbAqi[] = ($p25 === null && $p10 === null) ? null : min(500, max(1, round(max($a25, $a10))));
    }
    $parsed['hourly']['cpcb_aqi'] = $cpcbAqi;

    $payload = json_encode([
        'status'     => 'success',
        'timezone'   => $parsed['timezone'] ?? 'Asia/Kolkata',
        'hourly'     => $parsed['hourly'],
        'updated_at' => date('c')
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    @file_put_contents($cacheFile, $payload, LOCK_EX);
    echo $payload;
    exit();
}

// ----------------------------------------------------------------------------
// 6. ACTION: MARINE / WAVES & TIDES
// ----------------------------------------------------------------------------
if ($action === 'marine') {
    $cacheFile = "{$cacheDir}/marine_{$coordKey}.json";
    if (!$refresh && ($cached = wxReadCache($cacheFile, 1800))) {
        header('X-Cache: HIT');
        echo $cached;
        exit();
    }

    $url = "https://marine-api.open-meteo.com/v1/marine?latitude={$lat}&longitude={$lon}"
         . "&hourly=wave_height,wave_direction,wave_period,wind_wave_height,swell_wave_height,swell_wave_direction,swell_wave_period"
         . "&timezone=auto&forecast_days=7";

    $raw = wxCurlGet($url, 12);
    $parsed = $raw ? @json_decode($raw, true) : null;

    if (!$parsed || empty($parsed['hourly']['time'])) {
        echo json_encode(['status' => 'unavailable', 'message' => 'Inland coordinate']);
        exit();
    }

    $payload = json_encode([
        'status'     => 'success',
        'hourly'     => $parsed['hourly'],
        'updated_at' => date('c')
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    @file_put_contents($cacheFile, $payload, LOCK_EX);
    echo $payload;
    exit();
}

// ----------------------------------------------------------------------------
// 7. ACTION: LOCATION_META (Reverse Geocode + DEM Elevation)
// ----------------------------------------------------------------------------
if ($action === 'location_meta') {
    $cacheFile = "{$cacheDir}/loc_v3_{$coordKey}.json";
    if (!$refresh && ($cached = wxReadCache($cacheFile, 604800))) {
        header('X-Cache: HIT');
        echo $cached;
        exit();
    }

    $localPlace = wxResolveLocalPlace($lat, $lon, $baseDir, 12.0);
    $urlsLoc = ['elev' => "https://api.open-meteo.com/v1/elevation?latitude={$lat}&longitude={$lon}"];
    if (!$localPlace) {
        $urlsLoc['nom'] = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat={$lat}&lon={$lon}&zoom=12&accept-language=en";
    }
    $multiLoc = wxCurlMultiGet($urlsLoc, 4);

    $parsed = !empty($multiLoc['nom']) ? @json_decode($multiLoc['nom'], true) : null;
    $elevParsed = !empty($multiLoc['elev']) ? @json_decode($multiLoc['elev'], true) : null;
    $elevM = (is_array($elevParsed['elevation'] ?? null) && isset($elevParsed['elevation'][0]))
        ? round(floatval($elevParsed['elevation'][0]))
        : null;

    $addr = $parsed['address'] ?? [];
    if ($localPlace) {
        $name = $localPlace['name'];
        $state = $localPlace['state'];
        $district = $localPlace['district'];
        $country = $localPlace['country'];
    } else {
        $name = $addr['village'] ?? $addr['town'] ?? $addr['city'] ?? $addr['suburb'] ?? $addr['county'] ?? $addr['state_district'] ?? $parsed['name'] ?? null;
        $state = $addr['state'] ?? $addr['country'] ?? '';
        $district = $addr['state_district'] ?? $addr['county'] ?? '';
        $country = $addr['country'] ?? '';
        if (!$name) {
            $fb = wxResolveLocalPlace($lat, $lon, $baseDir, 80.0);
            if ($fb) { $name = $fb['name']; $state = $fb['state']; $district = $fb['district']; $country = $fb['country']; }
        }
    }

    $display = $name ? ($state ? "{$name}, {$state}" : $name) : sprintf('%.3f°, %.3f°', $lat, $lon);

    $payload = json_encode([
        'status'       => 'success',
        'name'         => $name ?: $display,
        'display_name' => $display,
        'state'        => $state,
        'district'     => $district,
        'country'      => $country,
        'elevation_m'  => $elevM
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    @file_put_contents($cacheFile, $payload, LOCK_EX);
    echo $payload;
    exit();
}

// ----------------------------------------------------------------------------
// 8. ACTION: ELEVATION (DEM Height Lookup)
// ----------------------------------------------------------------------------
if ($action === 'elevation') {
    $raw = wxCurlGet("https://api.open-meteo.com/v1/elevation?latitude={$lat}&longitude={$lon}", 8);
    $d = $raw ? @json_decode($raw, true) : null;
    $elev = (is_array($d['elevation'] ?? null) && isset($d['elevation'][0])) ? round(floatval($d['elevation'][0])) : 0;
    echo json_encode(['status' => 'success', 'lat' => $lat, 'lon' => $lon, 'elevation_m' => $elev]);
    exit();
}

// Spherical Great-Circle Helpers for Route Planner & Wind Trajectories
function wxGcBearing($lat1, $lon1, $lat2, $lon2) {
    $p1 = deg2rad($lat1); $p2 = deg2rad($lat2);
    $dl = deg2rad($lon2 - $lon1);
    $y = sin($dl) * cos($p2);
    $x = cos($p1) * sin($p2) - sin($p1) * cos($p2) * cos($dl);
    return fmod(rad2deg(atan2($y, $x)) + 360.0, 360.0);
}

function wxSlerpCoord($lat1, $lon1, $lat2, $lon2, $f) {
    $p1 = deg2rad($lat1); $l1 = deg2rad($lon1);
    $p2 = deg2rad($lat2); $l2 = deg2rad($lon2);
    $d = 2 * asin(sqrt(pow(sin(($p2 - $p1) / 2), 2) + cos($p1) * cos($p2) * pow(sin(($l2 - $l1) / 2), 2)));
    if ($d < 1e-6) return [$lat1, $lon1];
    $A = sin((1 - $f) * $d) / sin($d);
    $B = sin($f * $d) / sin($d);
    $x = $A * cos($p1) * cos($l1) + $B * cos($p2) * cos($l2);
    $y = $A * cos($p1) * sin($l1) + $B * cos($p2) * sin($l2);
    $z = $A * sin($p1) + $B * sin($p2);
    return [round(rad2deg(atan2($z, sqrt($x * $x + $y * $y))), 4), round(rad2deg(atan2($y, $x)), 4)];
}

// ----------------------------------------------------------------------------
// 9. ACTION: ROUTE_PROFILE (Great-Circle DEM + Weather/VFR/IFR/Airgram/Boat)
// ----------------------------------------------------------------------------
if ($action === 'route_profile') {
    $ptsRaw = trim($_GET['pts'] ?? '');
    $routeMode = strtolower(trim($_GET['mode'] ?? 'car'));
    $speedKt = max(1.0, min(900.0, floatval($_GET['speed_kt'] ?? 43.2)));
    $speedKmh = $speedKt * 1.852;
    $startTs = isset($_GET['start_ts']) ? intval($_GET['start_ts']) : time();

    $wps = [];
    foreach (explode(';', $ptsRaw) as $idx => $pair) {
        $ab = array_map('floatval', explode(',', $pair));
        if (count($ab) === 2) $wps[] = ['idx' => count($wps) + 1, 'lat' => $ab[0], 'lon' => $ab[1]];
    }
    if (count($wps) < 2) {
        echo json_encode(['status' => 'error', 'message' => 'At least 2 waypoints required']);
        exit();
    }

    // Build leg metrics
    $cumDist = 0.0;
    $legs = [];
    $wps[0]['dist_km'] = 0.0;
    $wps[0]['dist_nm'] = 0.0;
    for ($i = 0; $i < count($wps) - 1; $i++) {
        $dKm = wxHaversineKm($wps[$i]['lat'], $wps[$i]['lon'], $wps[$i + 1]['lat'], $wps[$i + 1]['lon']);
        $brg = round(wxGcBearing($wps[$i]['lat'], $wps[$i]['lon'], $wps[$i + 1]['lat'], $wps[$i + 1]['lon']), 1);
        $legs[] = ['from' => $wps[$i], 'to' => $wps[$i + 1], 'start_km' => $cumDist, 'len_km' => max(0.05, $dKm), 'bearing' => $brg];
        $cumDist += max(0.05, $dKm);
        $wps[$i + 1]['dist_km'] = round($cumDist, 2);
        $wps[$i + 1]['dist_nm'] = round($cumDist / 1.852, 2);
    }

    $sampleAtDist = function ($dTarget) use ($legs) {
        foreach ($legs as $lg) {
            if ($dTarget <= ($lg['start_km'] + $lg['len_km'] + 0.01)) {
                $f = max(0.0, min(1.0, ($dTarget - $lg['start_km']) / $lg['len_km']));
                [$lt, $ln] = wxSlerpCoord($lg['from']['lat'], $lg['from']['lon'], $lg['to']['lat'], $lg['to']['lon'], $f);
                return ['lat' => $lt, 'lon' => $ln, 'bearing' => $lg['bearing']];
            }
        }
        $last = end($legs);
        return ['lat' => $last['to']['lat'], 'lon' => $last['to']['lon'], 'bearing' => $last['bearing']];
    };

    // Adaptive sampling counts scaled by route distance to keep Open-Meteo payloads fast
    $nElev = ($cumDist < 200) ? 32 : (($cumDist < 1200) ? 48 : 64);
    $nMet  = ($cumDist < 300) ? 12 : (($cumDist < 1500) ? 18 : 24);

    $elevPts = [];
    for ($i = 0; $i < $nElev; $i++) {
        $dk = ($i / ($nElev - 1)) * $cumDist;
        $pt = $sampleAtDist($dk);
        $elevPts[] = ['dist_km' => round($dk, 2), 'dist_nm' => round($dk / 1.852, 2), 'lat' => round($pt['lat'], 4), 'lon' => round($pt['lon'], 4)];
    }

    $metBasePts = [];
    for ($j = 0; $j < $nMet; $j++) {
        $dk = ($j / ($nMet - 1)) * $cumDist;
        $pt = $sampleAtDist($dk);
        $metBasePts[] = ['dist_km' => round($dk, 2), 'dist_nm' => round($dk / 1.852, 2), 'lat' => round($pt['lat'], 4), 'lon' => round($pt['lon'], 4), 'bearing' => $pt['bearing']];
    }

    $totalHours = ($cumDist / $speedKmh);
    $fcstDays = max(1, min(16, intval(ceil($totalHours / 24)) + 1));
    $needUpper = in_array($routeMode, ['vfr', 'ifr', 'airgram']);
    $modeGroup = ($routeMode === 'boat') ? 'boat' : ($needUpper ? 'upper' : 'surface');

    // Speed-independent route geometry cache (15 min TTL)
    $qPts = implode(';', array_map(fn($w) => sprintf('%.2f,%.2f', $w['lat'], $w['lon']), $wps));
    $geomKey = substr(md5($qPts), 0, 16);
    $routeCacheFile = "{$cacheDir}/route_v2_{$geomKey}_{$modeGroup}_{$fcstDays}d.json";

    $rawRoute = null;
    if (!$refresh && ($cached = wxReadCache($routeCacheFile, 900))) {
        $rawRoute = @json_decode($cached, true);
        header('X-Cache: HIT');
    }

    $upperLvls = [1000, 850, 700, 500, 300, 250];
    if (!$rawRoute || empty($rawRoute['fc_list'])) {
        $vars = ['temperature_2m', 'dew_point_2m', 'precipitation', 'weather_code', 'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m', 'pressure_msl', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'freezing_level_height'];
        if ($needUpper) {
            foreach ($upperLvls as $lv) {
                $vars[] = "temperature_{$lv}hPa";
                $vars[] = "relative_humidity_{$lv}hPa";
                $vars[] = "wind_speed_{$lv}hPa";
                $vars[] = "wind_direction_{$lv}hPa";
            }
        }

        $metLats = implode(',', array_column($metBasePts, 'lat'));
        $metLons = implode(',', array_column($metBasePts, 'lon'));
        $elevUrl = 'https://api.open-meteo.com/v1/elevation?latitude=' . implode(',', array_column($elevPts, 'lat')) . '&longitude=' . implode(',', array_column($elevPts, 'lon'));
        $fcUrl   = "https://api.open-meteo.com/v1/forecast?latitude={$metLats}&longitude={$metLons}&hourly=" . implode(',', $vars) . "&wind_speed_unit=kn&timezone=UTC&forecast_days={$fcstDays}";

        $reqUrls = ['elev' => $elevUrl, 'fc' => $fcUrl];
        if ($routeMode === 'boat') {
            $reqUrls['mar'] = "https://marine-api.open-meteo.com/v1/marine?latitude={$metLats}&longitude={$metLons}&hourly=wave_height,wave_period,swell_wave_height,wind_wave_height&timezone=UTC&forecast_days={$fcstDays}";
        }

        $mRes = wxCurlMultiGet($reqUrls, 14);
        $elevJson = !empty($mRes['elev']) ? @json_decode($mRes['elev'], true) : null;
        $fcList   = !empty($mRes['fc']) ? @json_decode($mRes['fc'], true) : [];
        if (isset($fcList['hourly'])) $fcList = [$fcList];
        $marList  = !empty($mRes['mar']) ? @json_decode($mRes['mar'], true) : [];
        if (isset($marList['hourly'])) $marList = [$marList];

        $rawRoute = [
            'elev_vals' => $elevJson['elevation'] ?? [],
            'fc_list'   => $fcList,
            'mar_list'  => $marList
        ];
        if (!empty($fcList)) {
            @file_put_contents($routeCacheFile, json_encode($rawRoute, JSON_UNESCAPED_SLASHES), LOCK_EX);
        } elseif (file_exists($routeCacheFile)) {
            $staleRoute = @json_decode(@file_get_contents($routeCacheFile), true);
            if (is_array($staleRoute) && !empty($staleRoute['fc_list'])) {
                $rawRoute = $staleRoute;
            }
        }
    }

    $elevVals = $rawRoute['elev_vals'] ?? [];
    $fcList   = $rawRoute['fc_list'] ?? [];
    $marList  = $rawRoute['mar_list'] ?? [];

    $ascent = 0.0; $descent = 0.0; $hiElev = -9999; $loElev = 99999;
    foreach ($elevPts as $idx => &$ep) {
        $eVal = isset($elevVals[$idx]) ? round(floatval($elevVals[$idx])) : 0;
        $ep['elev_m'] = $eVal;
        if ($eVal > $hiElev) $hiElev = $eVal;
        if ($eVal < $loElev) $loElev = $eVal;
        if ($idx > 0) {
            $diff = $eVal - $elevPts[$idx - 1]['elev_m'];
            if ($diff > 0) $ascent += $diff; else $descent += abs($diff);
        }
    }
    unset($ep);

    $metPts = $metBasePts;
    foreach ($metPts as $idx => &$mp) {
        $mp['eta_ts'] = $startTs + intval(round(($mp['dist_km'] / $speedKmh) * 3600));
        $node = $fcList[$idx] ?? [];
        $h = $node['hourly'] ?? [];
        $times = $h['time'] ?? [];
        $mp['elev_m'] = isset($node['elevation']) ? round(floatval($node['elevation'])) : 0;

        $bestTi = 0; $bestDiff = 999999999;
        foreach ($times as $ti => $tIso) {
            $tTs = strtotime($tIso . ' UTC');
            $df = abs($mp['eta_ts'] - $tTs);
            if ($df < $bestDiff) { $bestDiff = $df; $bestTi = $ti; }
        }
        $mp['eta_iso'] = $times[$bestTi] ?? gmdate('Y-m-d\TH:00', $mp['eta_ts']);
        $mp['temp_c']  = isset($h['temperature_2m'][$bestTi]) ? round($h['temperature_2m'][$bestTi], 1) : null;
        $mp['dewp_c']  = isset($h['dew_point_2m'][$bestTi]) ? round($h['dew_point_2m'][$bestTi], 1) : null;
        $mp['rain_mm'] = isset($h['precipitation'][$bestTi]) ? round($h['precipitation'][$bestTi], 1) : 0.0;
        $mp['wcode']   = $h['weather_code'][$bestTi] ?? 0;
        $mp['wind_kt'] = isset($h['wind_speed_10m'][$bestTi]) ? round($h['wind_speed_10m'][$bestTi]) : null;
        $mp['gust_kt'] = isset($h['wind_gusts_10m'][$bestTi]) ? round($h['wind_gusts_10m'][$bestTi]) : null;
        $mp['wdir']    = isset($h['wind_direction_10m'][$bestTi]) ? intval($h['wind_direction_10m'][$bestTi]) : null;
        $mp['mslp']    = isset($h['pressure_msl'][$bestTi]) ? round($h['pressure_msl'][$bestTi]) : null;
        $mp['cl']      = intval($h['cloud_cover_low'][$bestTi] ?? 0);
        $mp['cm']      = intval($h['cloud_cover_mid'][$bestTi] ?? 0);
        $mp['ch']      = intval($h['cloud_cover_high'][$bestTi] ?? 0);
        $mp['freeze_m']= isset($h['freezing_level_height'][$bestTi]) ? round($h['freezing_level_height'][$bestTi]) : null;

        if ($mp['temp_c'] !== null && $mp['dewp_c'] !== null && $mp['cl'] > 15) {
            $mp['cloud_base_m'] = max(50, round((($mp['temp_c'] - $mp['dewp_c']) * 125)));
        } else {
            $mp['cloud_base_m'] = null;
        }

        if ($needUpper) {
            $upper = [];
            foreach ($upperLvls as $lv) {
                $upper[$lv] = [
                    't'  => isset($h["temperature_{$lv}hPa"][$bestTi]) ? round($h["temperature_{$lv}hPa"][$bestTi], 1) : null,
                    'rh' => isset($h["relative_humidity_{$lv}hPa"][$bestTi]) ? intval($h["relative_humidity_{$lv}hPa"][$bestTi]) : null,
                    'ws' => isset($h["wind_speed_{$lv}hPa"][$bestTi]) ? round($h["wind_speed_{$lv}hPa"][$bestTi]) : null,
                    'wd' => isset($h["wind_direction_{$lv}hPa"][$bestTi]) ? intval($h["wind_direction_{$lv}hPa"][$bestTi]) : null
                ];
            }
            $mp['upper'] = $upper;
        }

        if ($routeMode === 'boat' && isset($marList[$idx]['hourly'])) {
            $mh = $marList[$idx]['hourly'];
            $mp['wave_m'] = $mh['wave_height'][$bestTi] ?? null;
            $mp['wave_p'] = $mh['wave_period'][$bestTi] ?? null;
            $mp['swell_m']= $mh['swell_wave_height'][$bestTi] ?? null;
        }

        // Compact hourly slice for instant client-side speed/ETA recomputation without re-fetching
        $mp['_hourly'] = [
            'time' => $times,
            't'    => $h['temperature_2m'] ?? [],
            'td'   => $h['dew_point_2m'] ?? [],
            'p'    => $h['precipitation'] ?? [],
            'wc'   => $h['weather_code'] ?? [],
            'ws'   => $h['wind_speed_10m'] ?? [],
            'wg'   => $h['wind_gusts_10m'] ?? [],
            'wd'   => $h['wind_direction_10m'] ?? [],
            'mslp' => $h['pressure_msl'] ?? [],
            'cl'   => $h['cloud_cover_low'] ?? [],
            'cm'   => $h['cloud_cover_mid'] ?? [],
            'ch'   => $h['cloud_cover_high'] ?? [],
            'fz'   => $h['freezing_level_height'] ?? []
        ];
        if ($routeMode === 'boat' && isset($marList[$idx]['hourly'])) {
            $mh = $marList[$idx]['hourly'];
            $mp['_hourly']['wv'] = $mh['wave_height'] ?? [];
            $mp['_hourly']['wp'] = $mh['wave_period'] ?? [];
            $mp['_hourly']['sw'] = $mh['swell_wave_height'] ?? [];
        }
        if ($needUpper) {
            $uArr = [];
            foreach ($upperLvls as $lv) {
                $uArr[$lv] = [
                    't'  => $h["temperature_{$lv}hPa"] ?? [],
                    'rh' => $h["relative_humidity_{$lv}hPa"] ?? [],
                    'ws' => $h["wind_speed_{$lv}hPa"] ?? [],
                    'wd' => $h["wind_direction_{$lv}hPa"] ?? []
                ];
            }
            $mp['_hourly']['upper'] = $uArr;
        }
    }
    unset($mp);

    echo json_encode([
        'status'   => 'success',
        'mode'     => $routeMode,
        'speed_kt' => $speedKt,
        'start_ts' => $startTs,
        'stats'    => [
            'total_km'  => round($cumDist, 1),
            'total_nm'  => round($cumDist / 1.852, 1),
            'total_hr'  => round($totalHours, 1),
            'ascent_m'  => round($ascent),
            'descent_m' => round($descent),
            'highest_m' => $hiElev === -9999 ? 0 : $hiElev,
            'lowest_m'  => $loElev === 99999 ? 0 : $loElev
        ],
        'waypoints'         => $wps,
        'elevation_profile' => $elevPts,
        'samples'           => $metPts
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// ----------------------------------------------------------------------------
// 10. ACTION: WIND_TRAJECTORY (48h Parcel Advection Plume from Lat/Lon)
// ----------------------------------------------------------------------------
if ($action === 'wind_trajectory') {
    $lvl = trim($_GET['level'] ?? '850hPa');
    $wSpdVar = ($lvl === '10m') ? 'wind_speed_10m' : "wind_speed_{$lvl}";
    $wDirVar = ($lvl === '10m') ? 'wind_direction_10m' : "wind_direction_{$lvl}";
    $tVar = ($lvl === '10m') ? 'temperature_2m' : "temperature_{$lvl}";

    // 5x5 regional wind grid around origin (+-10 deg) for RK2 advection
    $gLats = []; $gLons = [];
    for ($dLt = -10; $dLt <= 10; $dLt += 5) {
        for ($dLn = -10; $dLn <= 10; $dLn += 5) {
            $gLats[] = max(-85, min(85, round($lat + $dLt, 2)));
            $gLons[] = max(-180, min(180, round($lon + $dLn, 2)));
        }
    }
    $u = "https://api.open-meteo.com/v1/forecast?latitude=" . implode(',', $gLats) . "&longitude=" . implode(',', $gLons)
       . "&hourly={$wSpdVar},{$wDirVar},{$tVar}&wind_speed_unit=ms&timezone=UTC&forecast_days=3";
    $raw = wxCurlGet($u, 14);
    $grid = $raw ? @json_decode($raw, true) : [];
    if (!is_array($grid) || empty($grid[0]['hourly']['time'])) {
        echo json_encode(['status' => 'error', 'message' => 'Wind grid unavailable']);
        exit();
    }

    $sampleUV = function ($qLat, $qLon, $hrIdx) use ($grid, $gLats, $gLons, $wSpdVar, $wDirVar, $tVar) {
        $uSum = 0; $vSum = 0; $tSum = 0; $wSum = 0;
        foreach ($grid as $i => $node) {
            $d2 = pow($qLat - $gLats[$i], 2) + pow($qLon - $gLons[$i], 2) + 0.1;
            $w = 1.0 / $d2;
            $ws = floatval($node['hourly'][$wSpdVar][$hrIdx] ?? 0);
            $wd = floatval($node['hourly'][$wDirVar][$hrIdx] ?? 0);
            $tv = floatval($node['hourly'][$tVar][$hrIdx] ?? 0);
            // Meteorological FROM dir -> blowing vector u,v (m/s)
            $rad = deg2rad($wd + 180);
            $uSum += $w * ($ws * sin($rad));
            $vSum += $w * ($ws * cos($rad));
            $tSum += $w * $tv;
            $wSum += $w;
        }
        return [$wSum > 0 ? $uSum / $wSum : 0, $wSum > 0 ? $vSum / $wSum : 0, $wSum > 0 ? $tSum / $wSum : 0];
    };

    $curLat = $lat; $curLon = $lon;
    $traj = [];
    $dtSec = 3 * 3600; // 3-hour integration step up to 48h
    for ($h = 0; $h <= 48; $h += 3) {
        $hIdx = min(count($grid[0]['hourly']['time']) - 1, $h);
        [$u1, $v1, $t1] = $sampleUV($curLat, $curLon, $hIdx);
        $spdKt = round(hypot($u1, $v1) * 1.94384, 1);
        $traj[] = ['hour' => $h, 'time_utc' => $grid[0]['hourly']['time'][$hIdx] ?? '', 'lat' => round($curLat, 3), 'lon' => round($curLon, 3), 'wind_kt' => $spdKt, 'temp_c' => round($t1, 1)];
        if ($h < 48) {
            $cosLat = max(0.2, cos(deg2rad($curLat)));
            $dLat = ($v1 * $dtSec) / 111320.0;
            $dLon = ($u1 * $dtSec) / (111320.0 * $cosLat);
            [$u2, $v2] = $sampleUV($curLat + $dLat, $curLon + $dLon, min(count($grid[0]['hourly']['time']) - 1, $h + 3));
            $curLat += (($v1 + $v2) * 0.5 * $dtSec) / 111320.0;
            $curLon += (($u1 + $u2) * 0.5 * $dtSec) / (111320.0 * $cosLat);
        }
    }

    echo json_encode(['status' => 'success', 'level' => $lvl, 'origin' => [$lat, $lon], 'points' => $traj]);
    exit();
}

// ----------------------------------------------------------------------------
// 10. ACTION: RADIOSONDE_OBS (Live UWYO Observed FM35 / FM94 Sounding Overlay)
// ----------------------------------------------------------------------------
if ($action === 'radiosonde_obs') {
    $wmo = preg_replace('/[^0-9]/', '', $_GET['wmo'] ?? '42492');
    $src = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $_GET['src'] ?? 'FM35'));
    if (!in_array($src, ['FM35', 'FM94', 'BUFR'])) $src = 'FM35';

    $cacheFile = "{$cacheDir}/raob_{$wmo}_{$src}.json";
    if (!$refresh && ($cached = wxReadCache($cacheFile, 3600))) {
        header('X-Cache: HIT');
        echo $cached;
        exit();
    }

    $nowUtc = time();
    $utcHr  = intval(gmdate('H', $nowUtc));
    $candTs = [
        ($utcHr >= 14) ? gmmktime(12, 0, 0) : (($utcHr >= 2) ? gmmktime(0, 0, 0) : gmmktime(12, 0, 0) - 86400),
        (($utcHr >= 14) ? gmmktime(0, 0, 0) : gmmktime(12, 0, 0) - 86400)
    ];

    $levelsOut = [];
    $usedLaunch = '';
    $usedSrc = $src;

    foreach ($candTs as $tsTry) {
        $dtStr = rawurlencode(gmdate('Y-m-d H:00:00', $tsTry));
        $trySources = ($src === 'FM94') ? ['BUFR', 'FM35'] : ['FM35', 'BUFR'];
        foreach ($trySources as $sTry) {
            $url = "https://weather.uwyo.edu/wsgi/sounding?datetime={$dtStr}&id={$wmo}&src={$sTry}&type=TEXT:LIST";
            $html = wxCurlGet($url, 8);
            if ($html && preg_match('/<pre>(.*?)<\/pre>/si', $html, $m)) {
                $lines = preg_split('/\r?\n/', trim($m[1]));
                foreach ($lines as $ln) {
                    if (preg_match('/^\s*(\d+\.?\d*)\s+(-?\d+)\s+(-?\d+\.?\d*)\s+(-?\d+\.?\d*)\s+(\d+)\s+\S+\s+(\d+)\s+(\d+\.?\d*)/', $ln, $col)) {
                        $pres = floatval($col[1]);
                        if ($pres < 100 || $pres > 1050) continue;
                        $levelsOut[] = [
                            'pres' => $pres,
                            'altM' => floatval($col[2]),
                            't'    => floatval($col[3]),
                            'td'   => floatval($col[4]),
                            'rh'   => intval($col[5]),
                            'wd'   => intval($col[6]),
                            'ws'   => round(floatval($col[7]) * 1.94384, 1) // m/s -> knots
                        ];
                    }
                }
                if (count($levelsOut) >= 5) {
                    $usedLaunch = gmdate('Y-m-d H:i\Z', $tsTry);
                    $usedSrc = $sTry;
                    break 2;
                }
            }
        }
    }

    $out = json_encode([
        'status'     => count($levelsOut) >= 5 ? 'success' : 'empty',
        'wmo'        => $wmo,
        'src'        => $usedSrc,
        'launch_utc' => $usedLaunch,
        'levels'     => $levelsOut
    ], JSON_UNESCAPED_SLASHES);

    if (count($levelsOut) >= 5) {
        @file_put_contents($cacheFile, $out, LOCK_EX);
    }
    echo $out;
    exit();
}

echo json_encode(['status' => 'error', 'message' => 'Unknown action']);
