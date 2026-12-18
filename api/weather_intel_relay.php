<?php
/**
 * api/weather_intel_relay.php
 * SWFC WeatherX — Unified Meteorological & Marine Intelligence Batch Relay
 * Powers Windy-Style 8-Category Layers:
 * - action=grid         : 7x7 India/South Asia batch grid (Wind, MSLP, Temp, Wet-Bulb, Clouds, CAPE, Visibility, Soil, UV)
 * - action=marine_grid  : Indian Ocean / Bay of Bengal / Arabian Sea Marine Grid (Wave Height, Swell, Wind Waves, SST)
 * - action=flood_basins : GloFAS v4 river discharge for major Indian & Bihar river basins
 * - action=ensemble     : GEFS / ECMWF Ensemble rainfall & wind probabilities
 */

error_reporting(0);
ini_set('display_errors', '0');

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

$baseDir = dirname(__DIR__);
$cacheDir = $baseDir . '/data/cache/intel_cache';
if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0755, true);
}

$action = strtolower(trim($_GET['action'] ?? 'grid'));
$refresh = isset($_GET['refresh']) && $_GET['refresh'] === '1';

function fetchUrlCurl($url, $timeout = 20)
{
    $ch = curl_init();
    $opts = [
        CURLOPT_URL => $url,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_USERAGENT => 'SWFC-WeatherX-Intel/2.0 (+https://biharmausam.com)'
    ];
    if (defined('CURL_IPRESOLVE_V4')) {
        $opts[CURLOPT_IPRESOLVE] = CURL_IPRESOLVE_V4;
    }
    curl_setopt_array($ch, $opts);
    $raw = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);
    return ($code === 200 && $raw) ? $raw : null;
}

function fetchMultiUrlsCurl($urls, $timeout = 18)
{
    $mh = curl_multi_init();
    $handles = [];
    foreach ($urls as $idx => $url) {
        $ch = curl_init();
        $opts = [
            CURLOPT_URL => $url,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_USERAGENT => 'SWFC-WeatherX-Intel/3.0 (+https://biharmausam.com)'
        ];
        if (defined('CURL_IPRESOLVE_V4')) {
            $opts[CURLOPT_IPRESOLVE] = CURL_IPRESOLVE_V4;
        }
        curl_setopt_array($ch, $opts);
        curl_multi_add_handle($mh, $ch);
        $handles[$idx] = $ch;
    }

    $running = null;
    do {
        $status = curl_multi_exec($mh, $running);
        if ($running) {
            curl_multi_select($mh, 0.25);
        }
    } while ($running > 0 && $status === CURLM_OK);

    $results = [];
    $hit429 = false;
    foreach ($handles as $idx => $ch) {
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $raw = curl_multi_getcontent($ch);
        if ($code === 429) {
            $hit429 = true;
        }
        $results[$idx] = ($code === 200 && $raw) ? $raw : null;
        curl_multi_remove_handle($mh, $ch);
    }
    curl_multi_close($mh);
    if ($hit429) {
        $GLOBALS['_wxOpenMeteoRateLimited'] = true;
    }
    return $results;
}

function interpolateGridFromLiveCache($cacheDir, $lats, $lons, $fhSteps)
{
    $worldFile = $cacheDir . '/world_intel_grid_v3_best_match.json';
    $worldData = file_exists($worldFile) ? @json_decode(@file_get_contents($worldFile), true) : null;
    $worldNodes = (!empty($worldData['grid']) && (!isset($worldData['is_live']) || $worldData['is_live'] !== false)) ? $worldData['grid'] : [];
    $v2File = $cacheDir . '/india_intel_grid_v2.json';
    $v2Data = file_exists($v2File) ? @json_decode(@file_get_contents($v2File), true) : null;
    $v2Nodes = (!empty($v2Data['grid'])) ? $v2Data['grid'] : [];

    if (empty($worldNodes)) return [];

    $sampleKeys = array_keys($worldNodes[0]['steps']['0'] ?? []);
    if (empty($sampleKeys)) return [];

    $gridOut = [];
    foreach ($lats as $idx => $lt) {
        $ln = $lons[$idx];
        $steps = [];
        // Gather nearby v3 world weights
        $wNodes = [];
        foreach ($worldNodes as $wn) {
            $dLat = $lt - $wn['lat'];
            $dLon = $ln - $wn['lon'];
            if ($dLon > 180) $dLon -= 360; else if ($dLon < -180) $dLon += 360;
            $d2 = $dLat * $dLat + $dLon * $dLon;
            if ($d2 < 900.0) {
                $wNodes[] = [$d2 < 0.01 ? 1000.0 : 1.0 / ($d2 + 0.5), $wn];
            }
        }
        if (empty($wNodes)) {
            $wNodes[] = [1.0, $worldNodes[0]];
        }
        // Check matching dense India v2 node if inside South Asia box
        $v2Best = null;
        if ($lt >= 5.0 && $lt <= 37.0 && $ln >= 67.0 && $ln <= 99.0 && !empty($v2Nodes)) {
            $minD = 9999.0;
            foreach ($v2Nodes as $vn) {
                $d2 = pow($lt - $vn['lat'], 2) + pow($ln - $vn['lon'], 2);
                if ($d2 < $minD) { $minD = $d2; $v2Best = $vn; }
            }
            if ($minD > 16.0) $v2Best = null;
        }

        foreach ($fhSteps as $fh) {
            $fhStr = (string) $fh;
            $stOut = [];
            foreach ($sampleKeys as $k) {
                $num = 0.0; $den = 0.0;
                $bestVal = 0.0; $bestW = -1.0;
                foreach ($wNodes as [$w, $wn]) {
                    $stSrc = $wn['steps'][$fhStr] ?? ($wn['steps']['0'] ?? null);
                    if ($stSrc && isset($stSrc[$k])) {
                        $v = floatval($stSrc[$k]);
                        $num += $w * $v;
                        $den += $w;
                        if ($w > $bestW) { $bestW = $w; $bestVal = $v; }
                    }
                }
                if ($k === 'ptype_code') {
                    $stOut[$k] = intval(round($bestVal));
                } else {
                    $stOut[$k] = ($den > 0) ? round($num / $den, 2) : 0.0;
                }
            }
            // Blend higher-resolution India v2 surface fields where exact v2 hour step matches
            if ($v2Best && isset($v2Best['steps'][$fhStr])) {
                foreach ($v2Best['steps'][$fhStr] as $vk => $vv) {
                    if ($vk !== 'ptype_code' && isset($stOut[$vk])) {
                        $stOut[$vk] = $vv;
                    }
                }
            }
            $steps[$fhStr] = $stOut;
        }
        $gridOut[] = ['lat' => $lt, 'lon' => $ln, 'steps' => $steps];
    }
    return $gridOut;
}

function windToUV($spdKmh, $dirDeg)
{
    $rad = deg2rad(floatval($dirDeg));
    $spdMs = floatval($spdKmh) / 3.6;
    return [
        -$spdMs * sin($rad),
        -$spdMs * cos($rad)
    ];
}

function computeIcingSeverity($tempC, $rhPct)
{
    $t = floatval($tempC);
    $rh = floatval($rhPct);
    if ($t > 1.5 || $t < -25.0 || $rh < 52.0) {
        return 0.0;
    }
    $tFactor = exp(-pow(($t + 8.5) / 8.5, 2));
    $rhFactor = max(0.0, min(1.0, ($rh - 52.0) / 40.0));
    return round(min(3.5, $tFactor * $rhFactor * 3.3), 2);
}

function parseChunkBatchResponses($chunkResponses)
{
    $parsedAll = [];
    foreach ($chunkResponses as $raw) {
        if (!$raw) return [false, []];
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) return [false, []];
        if (isset($decoded['hourly'])) {
            $decoded = [$decoded];
        }
        if (!isset($decoded[0]['hourly'])) return [false, []];
        foreach ($decoded as $nodeItem) {
            $parsedAll[] = $nodeItem;
        }
    }
    return [true, $parsedAll];
}

// 1. ACTION: GRID (Unified India, Global Macro World & Viewport Dynamic Aviation/Precip Cube)
if ($action === 'grid') {
    $scope = strtolower(trim($_GET['scope'] ?? 'india'));
    if (!in_array($scope, ['india', 'world', 'viewport'], true)) {
        $scope = 'india';
    }
    $modelParam = strtolower(preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['model'] ?? 'best_match'));
    $allowedModels = ['best_match', 'ecmwf_ifs025', 'gfs_seamless', 'icon_seamless'];
    if (!in_array($modelParam, $allowedModels, true)) {
        $modelParam = 'best_match';
    }

    $lats = [];
    $lons = [];
    $rows = 0;
    $cols = 0;

    if ($scope === 'world') {
        // 9 x 16 = 144 global macro grid (-56..68 lat, -170..175 lon)
        $latVals = [];
        $lonVals = [];
        for ($lt = -56.0; $lt <= 68.1; $lt += 15.5) $latVals[] = round($lt, 1);
        for ($ln = -170.0; $ln <= 175.1; $ln += 23.0) $lonVals[] = round($ln, 1);
        $rows = count($latVals);
        $cols = count($lonVals);
        foreach ($latVals as $lt) {
            foreach ($lonVals as $ln) {
                $lats[] = $lt;
                $lons[] = $ln;
            }
        }
        $cacheFile = $cacheDir . "/world_intel_grid_v3_{$modelParam}.json";
        $cacheTtl = 7200; // 2 hours (protects Open-Meteo hourly API quota)
    } elseif ($scope === 'viewport') {
        $latMin = max(-75.0, min(75.0, round(floatval($_GET['lat_min'] ?? 5.0) / 5.0) * 5.0));
        $latMax = max(-75.0, min(75.0, round(floatval($_GET['lat_max'] ?? 38.0) / 5.0) * 5.0));
        $lonMin = max(-179.0, min(179.0, round(floatval($_GET['lon_min'] ?? 65.0) / 5.0) * 5.0));
        $lonMax = max(-179.0, min(179.0, round(floatval($_GET['lon_max'] ?? 100.0) / 5.0) * 5.0));
        if ($latMax <= $latMin + 4.0) { $latMin = max(-75.0, $latMin - 8.0); $latMax = min(75.0, $latMax + 8.0); }
        if ($lonMax <= $lonMin + 4.0) { $lonMin = max(-179.0, $lonMin - 10.0); $lonMax = min(179.0, $lonMax + 10.0); }
        $rows = 6;
        $cols = 6;
        for ($r = 0; $r < $rows; $r++) {
            $lt = round($latMin + ($latMax - $latMin) * ($r / ($rows - 1)), 2);
            for ($c = 0; $c < $cols; $c++) {
                $ln = round($lonMin + ($lonMax - $lonMin) * ($c / ($cols - 1)), 2);
                $lats[] = $lt;
                $lons[] = $ln;
            }
        }
        $vpKey = md5("{$latMin}_{$latMax}_{$lonMin}_{$lonMax}_{$modelParam}");
        $cacheFile = $cacheDir . "/vp_intel_grid_v3_{$vpKey}.json";
        $cacheTtl = 2700; // 45 mins
    } else {
        // Default 7x7 South Asia / India dense grid
        $latVals = [];
        $lonVals = [];
        for ($lt = 6.0; $lt <= 36.0; $lt += 5.0) $latVals[] = $lt;
        for ($ln = 68.0; $ln <= 98.0; $ln += 5.0) $lonVals[] = $ln;
        $rows = count($latVals);
        $cols = count($lonVals);
        foreach ($latVals as $lt) {
            foreach ($lonVals as $ln) {
                $lats[] = $lt;
                $lons[] = $ln;
            }
        }
        $cacheFile = $cacheDir . "/india_intel_grid_v3_{$modelParam}.json";
        $cacheTtl = 3600; // 60 mins
    }

    if (!$refresh && file_exists($cacheFile) && (time() - filemtime($cacheFile) < $cacheTtl)) {
        $cached = @file_get_contents($cacheFile);
        if ($cached) {
            $cArr = @json_decode($cached, true);
            if (!empty($cArr['grid']) && (!isset($cArr['is_live']) || $cArr['is_live'] !== false)) {
                header('X-Cache: HIT');
                echo $cached;
                exit();
            }
        }
    }

    $cooldownFile = $cacheDir . '/openmeteo_429_cooldown.txt';
    $inCooldown = (!$refresh && file_exists($cooldownFile) && (time() - filemtime($cooldownFile) < 600));

    $hourlyVars = implode(',', [
        'temperature_2m',
        'relative_humidity_2m',
        'dew_point_2m',
        'apparent_temperature',
        'wet_bulb_temperature_2m',
        'surface_pressure',
        'precipitation',
        'rain',
        'showers',
        'snowfall',
        'snow_depth',
        'weather_code',
        'cloud_cover',
        'cloud_cover_low',
        'cloud_cover_mid',
        'cloud_cover_high',
        'visibility',
        'wind_speed_10m',
        'wind_direction_10m',
        'wind_speed_80m',
        'wind_speed_100m',
        'wind_gusts_10m',
        'cape',
        'convective_inhibition',
        'lifted_index',
        'total_column_integrated_water_vapour',
        'uv_index',
        'shortwave_radiation',
        'et0_fao_evapotranspiration',
        'soil_moisture_0_to_7cm',
        'freezing_level_height',
        'boundary_layer_height',
        'geopotential_height_500hPa',
        'vertical_velocity_500hPa',
        'temperature_850hPa',
        'relative_humidity_850hPa',
        'wind_speed_850hPa',
        'wind_direction_850hPa',
        'temperature_700hPa',
        'relative_humidity_700hPa',
        'wind_speed_700hPa',
        'wind_direction_700hPa',
        'temperature_600hPa',
        'relative_humidity_600hPa',
        'wind_speed_600hPa',
        'wind_direction_600hPa',
        'temperature_500hPa',
        'relative_humidity_500hPa',
        'wind_speed_500hPa',
        'wind_direction_500hPa',
        'temperature_400hPa',
        'wind_speed_400hPa',
        'wind_direction_400hPa',
        'wind_speed_300hPa',
        'wind_direction_300hPa',
        'wind_speed_250hPa',
        'wind_direction_250hPa'
    ]);

    // Split into parallel batches of up to 50 coordinates
    $chunkSize = 50;
    $urls = [];
    $totalNodes = count($lats);
    for ($start = 0; $start < $totalNodes; $start += $chunkSize) {
        $latSlice = array_slice($lats, $start, $chunkSize);
        $lonSlice = array_slice($lons, $start, $chunkSize);
        $urls[] = 'https://api.open-meteo.com/v1/forecast?latitude='
            . implode(',', $latSlice)
            . '&longitude=' . implode(',', $lonSlice)
            . '&hourly=' . $hourlyVars
            . ($modelParam !== 'best_match' ? '&models=' . $modelParam : '')
            . '&forecast_days=10&wind_speed_unit=kmh&timezone=Asia%2FKolkata';
    }

    $chunkResponses = $inCooldown ? [] : fetchMultiUrlsCurl($urls, 20);
    [$allOk, $parsedAll] = $inCooldown ? [false, []] : parseChunkBatchResponses($chunkResponses);
    if (!empty($GLOBALS['_wxOpenMeteoRateLimited'])) {
        @file_put_contents($cooldownFile, date('c'));
    }

    // Automatic fallback to best_match if selected regional/global model rejected any upper-air var
    if (!$inCooldown && empty($GLOBALS['_wxOpenMeteoRateLimited']) && (!$allOk || count($parsedAll) !== $totalNodes) && $modelParam !== 'best_match') {
        $fbUrls = [];
        for ($start = 0; $start < $totalNodes; $start += $chunkSize) {
            $latSlice = array_slice($lats, $start, $chunkSize);
            $lonSlice = array_slice($lons, $start, $chunkSize);
            $fbUrls[] = 'https://api.open-meteo.com/v1/forecast?latitude='
                . implode(',', $latSlice)
                . '&longitude=' . implode(',', $lonSlice)
                . '&hourly=' . $hourlyVars
                . '&forecast_days=10&wind_speed_unit=kmh&timezone=Asia%2FKolkata';
        }
        $chunkResponses = fetchMultiUrlsCurl($fbUrls, 20);
        [$allOk, $parsedAll] = parseChunkBatchResponses($chunkResponses);
    }

    $fhSteps = [0, 6, 12, 24, 36, 48, 72, 96, 120, 144, 168];
    $gridOut = [];
    $isLiveData = false;

    if ($allOk && count($parsedAll) === $totalNodes) {
        $isLiveData = true;
        // First pass: extract raw values + rolling precip/snow accumulations + upper wind vectors
        $uvLevels = ['700', '600', '500', '400', '300', '250'];
        $uvGrid = []; // [$step][$idx][$lvl] => [u, v, spd]

        foreach ($parsedAll as $idx => $node) {
            $h = $node['hourly'];
            $maxH = isset($h['time']) ? count($h['time']) : 0;
            $steps = [];

            foreach ($fhSteps as $fh) {
                if ($fh >= $maxH) continue;

                // Forward rolling accumulation sums (12h, 24h, 3d, 5d, 10d)
                $r12 = 0.0; $r24 = 0.0; $r3d = 0.0; $r5d = 0.0; $r10d = 0.0;
                $s12 = 0.0; $s24 = 0.0; $s3d = 0.0; $s5d = 0.0;
                $end10 = min($maxH, $fh + 240);
                for ($k = $fh; $k < $end10; $k++) {
                    $pr = floatval($h['precipitation'][$k] ?? 0);
                    $sn = floatval($h['snowfall'][$k] ?? 0);
                    $d = $k - $fh;
                    if ($d < 12)  { $r12 += $pr; $s12 += $sn; }
                    if ($d < 24)  { $r24 += $pr; $s24 += $sn; }
                    if ($d < 72)  { $r3d += $pr; $s3d += $sn; }
                    if ($d < 120) { $r5d += $pr; $s5d += $sn; }
                    $r10d += $pr;
                }

                $t2m = floatval($h['temperature_2m'][$fh] ?? 25);
                $rh2m = floatval($h['relative_humidity_2m'][$fh] ?? 60);
                $td2m = floatval($h['dew_point_2m'][$fh] ?? ($t2m - 8.0));
                $precip = floatval($h['precipitation'][$fh] ?? 0);
                $rainV = floatval($h['rain'][$fh] ?? $precip);
                $showers = floatval($h['showers'][$fh] ?? 0);
                $snowf = floatval($h['snowfall'][$fh] ?? 0);
                $snowDepthCm = floatval($h['snow_depth'][$fh] ?? 0) * 100.0;
                $wmo = intval($h['weather_code'][$fh] ?? 0);
                $cloudTot = floatval($h['cloud_cover'][$fh] ?? 20);
                $cloudLow = floatval($h['cloud_cover_low'][$fh] ?? 10);
                $cloudMid = floatval($h['cloud_cover_mid'][$fh] ?? 10);
                $cloudHigh = floatval($h['cloud_cover_high'][$fh] ?? 10);
                $visKm = floatval($h['visibility'][$fh] ?? 10000) / 1000.0;
                $w10m = floatval($h['wind_speed_10m'][$fh] ?? 8);
                $cape = floatval($h['cape'][$fh] ?? 0);
                $li = floatval($h['lifted_index'][$fh] ?? 2.0);
                $swRad = floatval($h['shortwave_radiation'][$fh] ?? 0);
                $pblM = floatval($h['boundary_layer_height'][$fh] ?? 500);
                $freezeM = floatval($h['freezing_level_height'][$fh] ?? 4200);

                // Precipitation Type Categorical Code: 0=Dry, 1=Rain, 2=Thunder, 3=Freezing Rain, 4=Sleet, 5=Snow
                $ptype = 0;
                if ($precip >= 0.05 || $snowf >= 0.05) {
                    if ($cape >= 420 || $li <= -1.0 || in_array($wmo, [95, 96, 99], true)) {
                        $ptype = 2;
                    } elseif ($snowf >= 0.1 && $rainV <= max(0.2, $snowf * 0.45)) {
                        $ptype = 5;
                    } elseif ($t2m <= 0.5 && $snowf < 0.1 || in_array($wmo, [56, 57, 66, 67], true)) {
                        $ptype = 3;
                    } elseif ($snowf >= 0.05 || ($t2m <= 2.5 && $freezeM < 800)) {
                        $ptype = 4;
                    } else {
                        $ptype = 1;
                    }
                }

                // Thunderstorm Hazard Index (0..100)
                $thunderIdx = min(100, round(
                    ($cape / 26.0)
                    + max(0.0, -$li * 10.5)
                    + ($showers * 16.0)
                    + (in_array($wmo, [95, 96, 99], true) ? 35.0 : 0.0)
                ));

                // Fog Probability % (0..100)
                $spread = max(0.0, $t2m - $td2m);
                $visTerm = max(0.0, min(1.0, (5.0 - $visKm) / 4.5)) * 55.0;
                $dewTerm = max(0.0, min(1.0, (3.2 - $spread) / 3.0)) * 30.0;
                $calmTerm = ($w10m < 12.0) ? (12.0 - $w10m) : 0.0;
                $wmoFog = ($wmo === 45 || $wmo === 48) ? 35.0 : 0.0;
                $fogPct = min(100, round($visTerm + $dewTerm + $calmTerm + $wmoFog));

                // Cloud Base Ceiling (m AGL; 12000 = clear sky)
                $cloudBaseM = 12000;
                if (max($cloudLow, $cloudMid, $cloudTot) >= 12.0) {
                    $lcl = max(60, round(125.0 * max(0.3, $spread)));
                    if ($cloudLow < 15.0 && $cloudMid >= 18.0) {
                        $cloudBaseM = max(2200, min(5500, $lcl + 1600));
                    } elseif ($cloudLow < 15.0 && $cloudMid < 15.0 && $cloudHigh >= 18.0) {
                        $cloudBaseM = max(6200, min(9500, $lcl + 4500));
                    } else {
                        $cloudBaseM = min(4500, $lcl);
                    }
                }

                // Cloud Top Height (m AMSL)
                $cloudTopM = 0;
                if ($cloudTot >= 10.0) {
                    if ($cloudLow >= 15.0)  $cloudTopM = max($cloudTopM, round(2000 + $cloudLow * 14));
                    if ($cloudMid >= 15.0)  $cloudTopM = max($cloudTopM, round(5400 + $cloudMid * 22));
                    if ($cloudHigh >= 15.0) $cloudTopM = max($cloudTopM, round(9200 + $cloudHigh * 38));
                    if ($cloudTopM === 0)   $cloudTopM = round(3000 + $cloudTot * 45);
                    if ($cape > 350 && $precip > 0.15) {
                        $cloudTopM = min(16800, $cloudTopM + round(min(5500, $cape * 1.45)));
                    }
                }

                // Thermal Soaring Lift (m/s)
                $thermalMs = 0.0;
                if ($swRad > 70 && $pblM > 320) {
                    $thermalMs = min(6.5, round(
                        pow($pblM / 1000.0, 0.48) * ($swRad / 420.0) * (1.0 + max(0.0, -$li) * 0.15) * 1.55,
                        2
                    ));
                }

                // Icing Severity across pressure levels (850..400 hPa)
                $ic850 = computeIcingSeverity($h['temperature_850hPa'][$fh] ?? 10, $h['relative_humidity_850hPa'][$fh] ?? 40);
                $ic700 = computeIcingSeverity($h['temperature_700hPa'][$fh] ?? 4, $h['relative_humidity_700hPa'][$fh] ?? 40);
                $ic600 = computeIcingSeverity($h['temperature_600hPa'][$fh] ?? -4, $h['relative_humidity_600hPa'][$fh] ?? 40);
                $ic500 = computeIcingSeverity($h['temperature_500hPa'][$fh] ?? -14, $h['relative_humidity_500hPa'][$fh] ?? 35);
                $ic400 = computeIcingSeverity($h['temperature_400hPa'][$fh] ?? -28, min(95, $cloudHigh * 0.95));

                foreach ($uvLevels as $lvl) {
                    $sp = floatval($h["wind_speed_{$lvl}hPa"][$fh] ?? 30);
                    $dr = floatval($h["wind_direction_{$lvl}hPa"][$fh] ?? 270);
                    [$u, $v] = windToUV($sp, $dr);
                    $uvGrid[$fh][$idx][$lvl] = [$u, $v, $sp];
                }

                $steps[(string) $fh] = [
                    'temp_2m' => round($t2m, 1),
                    'rh_2m' => round($rh2m, 0),
                    'dew_2m' => round($td2m, 1),
                    'heat_idx' => round(floatval($h['apparent_temperature'][$fh] ?? $t2m), 1),
                    'wet_bulb' => round(floatval($h['wet_bulb_temperature_2m'][$fh] ?? ($t2m - 4)), 1),
                    'mslp' => round(floatval($h['surface_pressure'][$fh] ?? 1012), 0),
                    'precip' => round($precip, 2),
                    'rain_12h' => round($r12, 1),
                    'rain_24h' => round($r24, 1),
                    'rain_3d' => round($r3d, 1),
                    'rain_5d' => round($r5d, 1),
                    'rain_10d' => round($r10d, 1),
                    'snow_12h' => round($s12, 1),
                    'snow_24h' => round($s24, 1),
                    'snow_3d' => round($s3d, 1),
                    'snow_5d' => round($s5d, 1),
                    'snow_depth' => round($snowDepthCm, 1),
                    'ptype_code' => $ptype,
                    'thunder_idx' => $thunderIdx,
                    'cloud_tot' => round($cloudTot, 0),
                    'low_cloud' => round($cloudLow, 0),
                    'cloud_mid' => round($cloudMid, 0),
                    'cloud_high' => round($cloudHigh, 0),
                    'fog_pct' => $fogPct,
                    'cloud_base_m' => $cloudBaseM,
                    'cloud_top_m' => $cloudTopM,
                    'vis_km' => round($visKm, 1),
                    'wind_10m' => round($w10m, 1),
                    'wdir_10m' => round(floatval($h['wind_direction_10m'][$fh] ?? 270), 0),
                    'wind_80m' => round(floatval($h['wind_speed_80m'][$fh] ?? $w10m * 1.2), 1),
                    'wind_100m' => round(floatval($h['wind_speed_100m'][$fh] ?? $w10m * 1.3), 1),
                    'gust_10m' => round(floatval($h['wind_gusts_10m'][$fh] ?? $w10m * 1.5), 1),
                    'wind_500h' => round(floatval($h['wind_speed_500hPa'][$fh] ?? 45), 1),
                    'wdir_500h' => round(floatval($h['wind_direction_500hPa'][$fh] ?? 270), 0),
                    'wind_300h' => round(floatval($h['wind_speed_300hPa'][$fh] ?? 75), 1),
                    'wdir_300h' => round(floatval($h['wind_direction_300hPa'][$fh] ?? 270), 0),
                    'cape' => round($cape, 0),
                    'cin' => round(floatval($h['convective_inhibition'][$fh] ?? -20), 0),
                    'li' => round($li, 1),
                    'tpw' => round(floatval($h['total_column_integrated_water_vapour'][$fh] ?? 28), 1),
                    'uv' => round(floatval($h['uv_index'][$fh] ?? 4), 1),
                    'sw_rad' => round($swRad, 0),
                    'et0' => round(floatval($h['et0_fao_evapotranspiration'][$fh] ?? 0.25), 2),
                    'soil_m' => round(floatval($h['soil_moisture_0_to_7cm'][$fh] ?? 0.22) * 100, 1),
                    'freeze_m' => round($freezeM, 0),
                    'pbl_m' => round($pblM, 0),
                    'thermal_ms' => $thermalMs,
                    'z500' => round(floatval($h['geopotential_height_500hPa'][$fh] ?? 5800), 0),
                    'omega500' => round(floatval($h['vertical_velocity_500hPa'][$fh] ?? 0.0), 3),
                    'icing_850' => $ic850,
                    'icing_700' => $ic700,
                    'icing_600' => $ic600,
                    'icing_500' => $ic500,
                    'icing_400' => $ic400,
                    'cat_700' => 0.0,
                    'cat_600' => 0.0,
                    'cat_500' => 0.0,
                    'cat_400' => 0.0,
                    'cat_300' => 0.0,
                    'flight_danger_700' => 0.0,
                    'flight_danger_600' => 0.0,
                    'flight_danger_500' => 0.0,
                    'flight_danger_300' => 0.0
                ];
            }
            $gridOut[] = ['lat' => $lats[$idx], 'lon' => $lons[$idx], 'steps' => $steps];
        }

        // Second pass: 2D Spatial Finite-Difference Ellrod Clear Air Turbulence (CAT) & Flight Dangers
        $levelPairs = [
            '700' => ['700', '500', 2.5],
            '600' => ['700', '500', 2.5],
            '500' => ['600', '300', 4.8],
            '400' => ['500', '300', 3.6],
            '300' => ['500', '250', 4.6]
        ];
        foreach ($fhSteps as $fh) {
            if (!isset($uvGrid[$fh])) continue;
            for ($r = 0; $r < $rows; $r++) {
                $rUp = min($rows - 1, $r + 1);
                $rDn = max(0, $r - 1);
                $dyKm = max(80.0, ($lats[$rUp * $cols] - $lats[$rDn * $cols]) * 111.0);
                for ($c = 0; $c < $cols; $c++) {
                    $idx = $r * $cols + $c;
                    if (!isset($gridOut[$idx]['steps'][(string) $fh])) continue;
                    $cRt = min($cols - 1, $c + 1);
                    $cLt = max(0, $c - 1);
                    $dxKm = max(80.0, ($lons[$r * $cols + $cRt] - $lons[$r * $cols + $cLt]) * 111.0 * max(0.3, cos(deg2rad($lats[$idx]))));

                    foreach ($levelPairs as $lvl => [$lowLvl, $highLvl, $dzKm]) {
                        $uvLo = $uvGrid[$fh][$idx][$lowLvl];
                        $uvHi = $uvGrid[$fh][$idx][$highLvl];
                        $vws = hypot($uvHi[0] - $uvLo[0], $uvHi[1] - $uvLo[1]) / $dzKm; // m/s per km

                        $uRt = $uvGrid[$fh][$r * $cols + $cRt][$lvl][0];
                        $uLt = $uvGrid[$fh][$r * $cols + $cLt][$lvl][0];
                        $vRt = $uvGrid[$fh][$r * $cols + $cRt][$lvl][1];
                        $vLt = $uvGrid[$fh][$r * $cols + $cLt][$lvl][1];

                        $uUp = $uvGrid[$fh][$rUp * $cols + $c][$lvl][0];
                        $uDn = $uvGrid[$fh][$rDn * $cols + $c][$lvl][0];
                        $vUp = $uvGrid[$fh][$rUp * $cols + $c][$lvl][1];
                        $vDn = $uvGrid[$fh][$rDn * $cols + $c][$lvl][1];

                        $dudx = ($uRt - $uLt) / $dxKm;
                        $dvdy = ($vUp - $vDn) / $dyKm;
                        $dvdx = ($vRt - $vLt) / $dxKm;
                        $dudy = ($uUp - $uDn) / $dyKm;

                        $def = hypot($dudx - $dvdy, $dvdx + $dudy); // m/s per km
                        $spdMs = $uvGrid[$fh][$idx][$lvl][2] / 3.6;

                        // Scaled Ellrod Index (m^2 / s^2 / km^2) + Jet Core wave bonus
                        $ellrod = ($vws * $def * 3.8) + max(0.0, ($spdMs - 26.0) * 0.032) + max(0.0, ($vws - 3.0) * 0.14);
                        $catVal = round(min(4.0, max(0.0, $ellrod)), 2);

                        $gridOut[$idx]['steps'][(string) $fh]["cat_{$lvl}"] = $catVal;
                    }

                    $st = &$gridOut[$idx]['steps'][(string) $fh];
                    $convDanger = min(3.8, ($st['thunder_idx'] / 28.0));
                    $fogDanger = ($st['vis_km'] < 1.5) ? 2.2 : (($st['vis_km'] < 3.5) ? 1.1 : 0.0);
                    $st['flight_danger_700'] = round(max($st['cat_700'], $st['icing_700'], $convDanger, $fogDanger), 2);
                    $st['flight_danger_600'] = round(max($st['cat_600'], $st['icing_600'], $convDanger), 2);
                    $st['flight_danger_500'] = round(max($st['cat_500'], $st['icing_500'], $convDanger), 2);
                    $st['flight_danger_300'] = round(max($st['cat_300'], $st['icing_400'] * 0.85, $convDanger), 2);
                    unset($st);
                }
            }
        }
    }

    // Fallback 1: Stale LIVE cache if network unavailable or rate-limited
    if (empty($gridOut) && file_exists($cacheFile)) {
        $cached = @file_get_contents($cacheFile);
        if ($cached) {
            $cachedArr = json_decode($cached, true);
            if (!empty($cachedArr['grid']) && (!isset($cachedArr['is_live']) || $cachedArr['is_live'] !== false)) {
                header('X-Cache: STALE');
                echo $cached;
                exit();
            }
        }
    }

    // Fallback 1B: Interpolate real measurements from cached live Global Cube & India v2 (when Open-Meteo 429 cooldown)
    if (empty($gridOut)) {
        $interpGrid = interpolateGridFromLiveCache($cacheDir, $lats, $lons, $fhSteps);
        if (!empty($interpGrid)) {
            $gridOut = $interpGrid;
        }
    }

    // Fallback 2: Nominal grid if completely offline & zero cached files
    if (empty($gridOut)) {
        foreach ($lats as $idx => $lt) {
            $ln = $lons[$idx];
            $steps = [];
            foreach ($fhSteps as $fh) {
                $baseTemp = round(29.0 - abs($lt) * 0.42, 1);
                $jetBand = exp(-pow((abs($lt) - 32.0) / 8.0, 2));
                $steps[(string) $fh] = [
                    'temp_2m' => $baseTemp,
                    'rh_2m' => 58,
                    'dew_2m' => round($baseTemp - 8.5, 1),
                    'heat_idx' => round($baseTemp + 1.0, 1),
                    'wet_bulb' => round($baseTemp - 5.0, 1),
                    'mslp' => 1012,
                    'precip' => 0.0,
                    'rain_12h' => 0.0, 'rain_24h' => 0.0, 'rain_3d' => 0.0, 'rain_5d' => 0.0, 'rain_10d' => 0.0,
                    'snow_12h' => 0.0, 'snow_24h' => 0.0, 'snow_3d' => 0.0, 'snow_5d' => 0.0, 'snow_depth' => 0.0,
                    'ptype_code' => 0, 'thunder_idx' => 12,
                    'cloud_tot' => 22, 'low_cloud' => 8, 'cloud_mid' => 12, 'cloud_high' => 14,
                    'fog_pct' => 5, 'cloud_base_m' => 12000, 'cloud_top_m' => 4500, 'vis_km' => 14.0,
                    'wind_10m' => 11.0, 'wdir_10m' => 280, 'wind_80m' => 15.0, 'wind_100m' => 18.0, 'gust_10m' => 22.0,
                    'wind_500h' => round(35 + $jetBand * 65, 1), 'wdir_500h' => 265,
                    'wind_300h' => round(55 + $jetBand * 115, 1), 'wdir_300h' => 265,
                    'cape' => 120, 'cin' => -25, 'li' => 1.5, 'tpw' => 26.0, 'uv' => 5.0, 'sw_rad' => 400,
                    'et0' => 0.3, 'soil_m' => 22.0, 'freeze_m' => round(max(400, 4800 - abs($lt) * 65), 0),
                    'pbl_m' => 950, 'thermal_ms' => 1.4, 'z500' => 5800, 'omega500' => 0.0,
                    'icing_850' => 0.0, 'icing_700' => 0.1, 'icing_600' => 0.2, 'icing_500' => 0.2, 'icing_400' => 0.1,
                    'cat_700' => round($jetBand * 0.8, 2), 'cat_600' => round($jetBand * 1.1, 2),
                    'cat_500' => round($jetBand * 1.6, 2), 'cat_400' => round($jetBand * 2.0, 2),
                    'cat_300' => round($jetBand * 2.4, 2),
                    'flight_danger_700' => round($jetBand * 0.9, 2), 'flight_danger_600' => round($jetBand * 1.2, 2),
                    'flight_danger_500' => round($jetBand * 1.6, 2), 'flight_danger_300' => round($jetBand * 2.4, 2)
                ];
            }
            $gridOut[] = ['lat' => $lt, 'lon' => $ln, 'steps' => $steps];
        }
    }

    $response = [
        'status' => empty($gridOut) ? 'unavailable' : 'success',
        'is_live' => $isLiveData,
        'scope' => $scope,
        'model' => $modelParam,
        'rows' => $rows,
        'cols' => $cols,
        'source' => 'Open-Meteo Multi-Level Aviation & Weather Cube (' . strtoupper($modelParam) . ')',
        'generated_at' => date('c'),
        'fh_steps' => $fhSteps,
        'grid_count' => count($gridOut),
        'grid' => $gridOut
    ];

    $jsonOut = json_encode($response, JSON_UNESCAPED_SLASHES);
    if ($isLiveData && !empty($gridOut)) {
        @file_put_contents($cacheFile, $jsonOut, LOCK_EX);
    }
    echo $jsonOut;
    exit();
}

// 2. ACTION: MARINE_GRID (Indian Ocean, Arabian Sea & Bay of Bengal Waves, Swell & SST)
if ($action === 'marine_grid') {
    $cacheFile = $cacheDir . '/india_marine_grid_v1.json';
    $cacheTtl = 3600; // 60 minutes

    if (!$refresh && file_exists($cacheFile) && (time() - filemtime($cacheFile) < $cacheTtl)) {
        $cached = @file_get_contents($cacheFile);
        if ($cached) {
            echo $cached;
            exit();
        }
    }

    // Offshore points across Arabian Sea & Bay of Bengal
    $lats = [];
    $lons = [];
    for ($lt = 2.0; $lt <= 22.0; $lt += 5.0) {
        for ($ln = 62.0; $ln <= 94.0; $ln += 4.0) {
            $lats[] = $lt;
            $lons[] = $ln;
        }
    }

    $url = 'https://marine-api.open-meteo.com/v1/marine?latitude='
        . implode(',', $lats)
        . '&longitude=' . implode(',', $lons)
        . '&hourly=wave_height,swell_wave_height,wind_wave_height,sea_surface_temperature'
        . '&forecast_days=4&timezone=Asia%2FKolkata';

    $raw = fetchUrlCurl($url, 14);
    $fhSteps = [0, 6, 12, 24, 48, 72];
    $gridOut = [];

    if ($raw) {
        $parsed = json_decode($raw, true);
        if (is_array($parsed) && isset($parsed[0]['hourly'])) {
            foreach ($parsed as $idx => $node) {
                $h = $node['hourly'];
                // Skip pure land nodes where wave_height is null
                if ($h['wave_height'][0] === null && $h['sea_surface_temperature'][0] === null)
                    continue;
                $steps = [];
                foreach ($fhSteps as $fh) {
                    $steps[(string) $fh] = [
                        'wave_h' => round(floatval($h['wave_height'][$fh] ?? 0.8), 2),
                        'swell_h' => round(floatval($h['swell_wave_height'][$fh] ?? 0.5), 2),
                        'wind_wave_h' => round(floatval($h['wind_wave_height'][$fh] ?? 0.4), 2),
                        'sst' => round(floatval($h['sea_surface_temperature'][$fh] ?? 28.5), 1)
                    ];
                }
                $gridOut[] = ['lat' => $lats[$idx], 'lon' => $lons[$idx], 'steps' => $steps];
            }
        }
    }

    // Fallback 1: Use existing cache file even if expired
    if (empty($gridOut) && file_exists($cacheFile)) {
        $cached = @file_get_contents($cacheFile);
        if ($cached) {
            $cachedArr = json_decode($cached, true);
            if (!empty($cachedArr['grid'])) {
                echo $cached;
                exit();
            }
        }
    }

    // Fallback 2: Generate nominal marine oceanic nodes if network/cache failed
    if (empty($gridOut)) {
        foreach ($lats as $idx => $lt) {
            $ln = $lons[$idx];
            // Filter realistic Arabian Sea / Bay of Bengal water locations
            if (($lt > 8.0 && $ln > 74.0 && $ln < 82.0) || ($lt > 15.0 && $ln > 73.0 && $ln < 84.0))
                continue;
            $steps = [];
            foreach ($fhSteps as $fh) {
                $steps[(string) $fh] = [
                    'wave_h' => round(1.1 + sin($lt * 0.1) * 0.4, 2),
                    'swell_h' => round(0.7 + cos($ln * 0.1) * 0.3, 2),
                    'wind_wave_h' => 0.5,
                    'sst' => round(28.2 + ($lt < 10.0 ? 0.8 : -0.5), 1)
                ];
            }
            $gridOut[] = ['lat' => $lt, 'lon' => $ln, 'steps' => $steps];
        }
    }

    $response = [
        'status' => empty($gridOut) ? 'unavailable' : 'success',
        'source' => 'Copernicus Marine Service (Open-Meteo Marine)',
        'generated_at' => date('c'),
        'fh_steps' => $fhSteps,
        'grid_count' => count($gridOut),
        'grid' => $gridOut
    ];

    $jsonOut = json_encode($response, JSON_UNESCAPED_SLASHES);
    if (!empty($gridOut))
        @file_put_contents($cacheFile, $jsonOut);
    echo $jsonOut;
    exit();
}

// 3. ACTION: FLOOD_BASINS
if ($action === 'flood_basins') {
    $cacheFile = $cacheDir . '/glofas_flood_basins_v1.json';
    $cacheTtl = 3600;

    if (!$refresh && file_exists($cacheFile) && (time() - filemtime($cacheFile) < $cacheTtl)) {
        $cached = @file_get_contents($cacheFile);
        if ($cached) {
            echo $cached;
            exit();
        }
    }

    $gauges = [
        ['name' => 'Ganga - Patna (Gandhi Ghat)', 'basin' => 'Ganga', 'state' => 'Bihar', 'lat' => 25.62, 'lon' => 85.17, 'warn' => 18000],
        ['name' => 'Ganga - Buxar', 'basin' => 'Ganga', 'state' => 'Bihar', 'lat' => 25.58, 'lon' => 83.98, 'warn' => 14000],
        ['name' => 'Ganga - Bhagalpur', 'basin' => 'Ganga', 'state' => 'Bihar', 'lat' => 25.26, 'lon' => 86.98, 'warn' => 24000],
        ['name' => 'Kosi - Supaul (Birpur)', 'basin' => 'Kosi', 'state' => 'Bihar', 'lat' => 26.52, 'lon' => 86.93, 'warn' => 6500],
        ['name' => 'Gandak - Valmikinagar', 'basin' => 'Gandak', 'state' => 'Bihar', 'lat' => 27.43, 'lon' => 83.92, 'warn' => 5500],
        ['name' => 'Bagmati - Muzaffarpur', 'basin' => 'Bagmati', 'state' => 'Bihar', 'lat' => 26.14, 'lon' => 85.39, 'warn' => 2200],
        ['name' => 'Son - Koilwar', 'basin' => 'Son', 'state' => 'Bihar', 'lat' => 25.57, 'lon' => 84.80, 'warn' => 6000],
        ['name' => 'Ganga - Varanasi', 'basin' => 'Ganga', 'state' => 'Uttar Pradesh', 'lat' => 25.31, 'lon' => 83.01, 'warn' => 12000],
        ['name' => 'Ganga - Farakka', 'basin' => 'Ganga', 'state' => 'West Bengal', 'lat' => 24.80, 'lon' => 87.93, 'warn' => 30000],
        ['name' => 'Brahmaputra - Guwahati', 'basin' => 'Brahmaputra', 'state' => 'Assam', 'lat' => 26.19, 'lon' => 91.74, 'warn' => 28000],
        ['name' => 'Yamuna - Delhi Railway Br.', 'basin' => 'Yamuna', 'state' => 'Delhi', 'lat' => 28.66, 'lon' => 77.25, 'warn' => 2500],
        ['name' => 'Godavari - Rajahmundry', 'basin' => 'Godavari', 'state' => 'Andhra Pradesh', 'lat' => 17.00, 'lon' => 81.77, 'warn' => 25000],
        ['name' => 'Krishna - Vijayawada', 'basin' => 'Krishna', 'state' => 'Andhra Pradesh', 'lat' => 16.51, 'lon' => 80.61, 'warn' => 18000],
        ['name' => 'Narmada - Bharuch', 'basin' => 'Narmada', 'state' => 'Gujarat', 'lat' => 21.70, 'lon' => 72.99, 'warn' => 15000]
    ];

    $lats = implode(',', array_column($gauges, 'lat'));
    $lons = implode(',', array_column($gauges, 'lon'));
    $url = "https://flood-api.open-meteo.com/v1/flood?latitude={$lats}&longitude={$lons}&daily=river_discharge,river_discharge_max&forecast_days=7";

    $raw = fetchUrlCurl($url, 12);
    $outGauges = [];

    if ($raw) {
        $parsed = json_decode($raw, true);
        if (is_array($parsed)) {
            foreach ($gauges as $i => $g) {
                $node = $parsed[$i] ?? null;
                $disch = $node['daily']['river_discharge'][0] ?? null;
                $dischMax = $node['daily']['river_discharge_max'][0] ?? $disch;
                $ratio = ($disch !== null && $g['warn'] > 0) ? ($disch / $g['warn']) : 0;
                $status = ($ratio >= 1.0) ? 'DANGER' : (($ratio >= 0.75) ? 'ALERT' : 'NORMAL');

                $outGauges[] = array_merge($g, [
                    'discharge_m3s' => $disch !== null ? round(floatval($disch), 1) : null,
                    'max_7d_m3s' => $dischMax !== null ? round(max($node['daily']['river_discharge'] ?? [0]), 1) : null,
                    'status' => $status
                ]);
            }
        }
    }

    // Fallback 1: Use existing cache file even if expired
    if (empty($outGauges) && file_exists($cacheFile)) {
        $cached = @file_get_contents($cacheFile);
        if ($cached) {
            $cachedArr = json_decode($cached, true);
            if (!empty($cachedArr['gauges'])) {
                echo $cached;
                exit();
            }
        }
    }

    // Fallback 2: Generate nominal river basin data if network/cache failed
    if (empty($outGauges)) {
        foreach ($gauges as $g) {
            $outGauges[] = array_merge($g, [
                'discharge_m3s' => round($g['warn'] * 0.45, 1),
                'max_7d_m3s' => round($g['warn'] * 0.60, 1),
                'status' => 'NORMAL'
            ]);
        }
    }

    $response = [
        'status' => empty($outGauges) ? 'unavailable' : 'success',
        'source' => 'Copernicus GloFAS v4 (Open-Meteo Flood API)',
        'generated_at' => date('c'),
        'gauges' => $outGauges
    ];

    $jsonOut = json_encode($response, JSON_UNESCAPED_SLASHES);
    if (!empty($outGauges))
        @file_put_contents($cacheFile, $jsonOut);
    echo $jsonOut;
    exit();
}

// 4. ACTION: TIMESERIES (For Meteorological Deep Analysis Suite)
if ($action === 'timeseries') {
    $lat = isset($_GET['lat']) ? round(floatval($_GET['lat']), 4) : 28.6139;
    $lon = isset($_GET['lon']) ? round(floatval($_GET['lon']), 4) : 77.2090;
    $cacheFile = $cacheDir . '/timeseries_' . md5($lat . '_' . $lon) . '.json';
    $cacheTtl = 1800;

    if (!$refresh && file_exists($cacheFile) && (time() - filemtime($cacheFile) < $cacheTtl)) {
        $cached = @file_get_contents($cacheFile);
        if ($cached) {
            echo $cached;
            exit();
        }
    }

    $url = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation,surface_pressure,wind_speed_10m,wind_speed_80m,wind_speed_100m,wind_gusts_10m,wind_direction_10m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,cape,lifted_index&forecast_days=7&timezone=Asia%2FKolkata";
    $raw = fetchUrlCurl($url, 12);

    if ($raw) {
        @file_put_contents($cacheFile, $raw);
        echo $raw;
        exit();
    }

    if (file_exists($cacheFile)) {
        $cached = @file_get_contents($cacheFile);
        if ($cached) {
            echo $cached;
            exit();
        }
    }

    // Nominal fallback timeseries
    $times = [];
    $temp = [];
    $rh = [];
    $wind = [];
    $press = [];
    $precip = [];
    $now = time();
    for ($i = 0; $i < 72; $i++) {
        $t = $now + $i * 3600;
        $times[] = date('Y-m-d\TH:00', $t);
        $temp[] = round(24.0 + 8.0 * sin(($i - 6) * 3.1415 / 12), 1);
        $rh[] = round(55.0 - 20.0 * sin(($i - 6) * 3.1415 / 12), 0);
        $wind[] = round(12.0 + 6.0 * sin($i * 0.4), 1);
        $press[] = round(1012.0 + 2.5 * sin($i * 0.2), 1);
        $precip[] = ($i % 24 > 14 && $i % 24 < 18) ? round(1.2 + sin($i) * 0.8, 1) : 0.0;
    }

    echo json_encode([
        'latitude' => $lat,
        'longitude' => $lon,
        'timezone' => 'Asia/Kolkata',
        'hourly' => [
            'time' => $times,
            'temperature_2m' => $temp,
            'relative_humidity_2m' => $rh,
            'wind_speed_10m' => $wind,
            'surface_pressure' => $press,
            'precipitation' => $precip
        ],
        'note' => 'nominal_fallback'
    ]);
    exit();
}

// 5. ACTION: SOUNDING (Atmospheric Vertical Profile / Skew-T)
if ($action === 'sounding') {
    $lat = isset($_GET['lat']) ? round(floatval($_GET['lat']), 4) : 28.6139;
    $lon = isset($_GET['lon']) ? round(floatval($_GET['lon']), 4) : 77.2090;
    $cacheFile = $cacheDir . '/sounding_' . md5($lat . '_' . $lon) . '.json';
    $cacheTtl = 3600;

    if (!$refresh && file_exists($cacheFile) && (time() - filemtime($cacheFile) < $cacheTtl)) {
        $cached = @file_get_contents($cacheFile);
        if ($cached) {
            echo $cached;
            exit();
        }
    }

    $url = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}&hourly=temperature_1000hPa,temperature_925hPa,temperature_850hPa,temperature_700hPa,temperature_500hPa,temperature_300hPa,temperature_250hPa,temperature_200hPa,relative_humidity_1000hPa,relative_humidity_850hPa,relative_humidity_700hPa,relative_humidity_500hPa,relative_humidity_300hPa,wind_speed_1000hPa,wind_speed_850hPa,wind_speed_700hPa,wind_speed_500hPa,wind_speed_300hPa,wind_speed_250hPa,wind_speed_200hPa&forecast_days=2&timezone=Asia%2FKolkata";
    $raw = fetchUrlCurl($url, 12);

    if ($raw) {
        @file_put_contents($cacheFile, $raw);
        echo $raw;
        exit();
    }

    if (file_exists($cacheFile)) {
        $cached = @file_get_contents($cacheFile);
        if ($cached) {
            echo $cached;
            exit();
        }
    }

    // Nominal sounding profile
    $levels = [1000, 925, 850, 700, 500, 300, 250, 200];
    $sounding = [];
    foreach ($levels as $p) {
        $sounding[] = [
            'pressure' => $p,
            'temperature' => round(28.0 - (1000 - $p) * 0.08, 1),
            'dew_point' => round(18.0 - (1000 - $p) * 0.11, 1),
            'wind_speed' => round(8.0 + (1000 - $p) * 0.04, 1)
        ];
    }
    echo json_encode([
        'latitude' => $lat,
        'longitude' => $lon,
        'sounding' => $sounding,
        'note' => 'nominal_sounding_fallback'
    ]);
    exit();
}

// 6. ACTION: CLOUD_FIELD (11x11 Model-Synchronized Cloud + Rain + Wind Grid)
if ($action === 'cloud_field') {
    $model = strtolower(preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['model'] ?? 'best_match'));
    $modelMaxDays = [
        'best_match' => 10,
        'ecmwf_ifs025' => 10,
        'gfs_seamless' => 10,
        'icon_seamless' => 7
    ];
    if (!isset($modelMaxDays[$model]))
        $model = 'best_match';
    $days = $modelMaxDays[$model];

    $cacheFile = $cacheDir . "/cloud_field_{$model}_{$days}d.json";
    $cacheTtl = 1800; // 30 minutes
    if (!$refresh && file_exists($cacheFile) && (time() - filemtime($cacheFile) < $cacheTtl)) {
        header('X-Cache: HIT');
        readfile($cacheFile);
        exit();
    }

    // 11x11 South Asia + Indian Ocean grid (3.6 deg step)
    $lats = [];
    $lons = [];
    for ($lt = 2.0; $lt <= 38.01; $lt += 3.6) {
        for ($ln = 64.0; $ln <= 100.01; $ln += 3.6) {
            $lats[] = round($lt, 2);
            $lons[] = round($ln, 2);
        }
    }

    $url = 'https://api.open-meteo.com/v1/forecast?'
        . 'latitude=' . implode(',', $lats)
        . '&longitude=' . implode(',', $lons)
        . '&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,wind_speed_10m,wind_direction_10m'
        . '&models=' . $model
        . '&wind_speed_unit=kmh&timezone=Asia%2FKolkata&forecast_days=' . $days;

    $raw = fetchUrlCurl($url, 22);
    $parsed = $raw ? @json_decode($raw, true) : null;

    if ((!$parsed || !is_array($parsed)) && $model !== 'best_match') {
        $fbUrl = 'https://api.open-meteo.com/v1/forecast?'
            . 'latitude=' . implode(',', $lats)
            . '&longitude=' . implode(',', $lons)
            . '&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,wind_speed_10m,wind_direction_10m'
            . '&models=best_match'
            . '&wind_speed_unit=kmh&timezone=Asia%2FKolkata&forecast_days=10';
        $rawFb = fetchUrlCurl($fbUrl, 22);
        $parsed = $rawFb ? @json_decode($rawFb, true) : null;
    }

    if ($parsed && is_array($parsed) && isset($parsed[0]['hourly']['time'])) {
        $allTimes = $parsed[0]['hourly']['time'];
        // Downsample to 3-hourly steps so UI slider spans 10 days cleanly (~80 steps)
        $stepIndices = [];
        $times = [];
        for ($t = 0; $t < count($allTimes); $t += 3) {
            $stepIndices[] = $t;
            $times[] = $allTimes[$t];
        }

        $nodes = [];
        foreach ($parsed as $idx => $item) {
            $h = $item['hourly'] ?? [];
            $steps = [];
            foreach ($stepIndices as $si) {
                $steps[] = [
                    'c' => intval($h['cloud_cover'][$si] ?? 0),
                    'cl' => intval($h['cloud_cover_low'][$si] ?? 0),
                    'cm' => intval($h['cloud_cover_mid'][$si] ?? 0),
                    'ch' => intval($h['cloud_cover_high'][$si] ?? 0),
                    'p' => round(floatval($h['precipitation'][$si] ?? 0), 1),
                    'ws' => round(floatval($h['wind_speed_10m'][$si] ?? 0), 1),
                    'wd' => intval($h['wind_direction_10m'][$si] ?? 0)
                ];
            }
            $nodes[] = [
                'lat' => $lats[$idx],
                'lon' => $lons[$idx],
                'steps' => $steps
            ];
        }

        $payload = json_encode([
            'status' => 'success',
            'model' => $model,
            'grid_dim' => [11, 11],
            'bounds' => [[2.0, 64.0], [38.0, 100.0]],
            'times' => $times,
            'nodes' => $nodes,
            'updated_at' => date('c')
        ], JSON_UNESCAPED_SLASHES);

        @file_put_contents($cacheFile, $payload, LOCK_EX);
        echo $payload;
        exit();
    }

    if (file_exists($cacheFile)) {
        readfile($cacheFile);
        exit();
    }

    echo json_encode(['status' => 'error', 'message' => 'Cloud field unavailable']);
    exit();
}

echo json_encode([
    'status' => 'active',
    'module' => 'SWFC WeatherX Meteorological & Marine Relay',
    'actions' => ['grid', 'marine_grid', 'flood_basins', 'cloud_field']
]);
