<?php
/**
 * ============================================================================
 * api/ogimet_station_relay.php
 * WeatherX Aviation METAR/TAF, 10-Day OGIMET + IEM Station History, &
 * All-India 400+ WMO SYNOP Observatory Relay (Zero-DB, cURL IPv4 + Disk Cache)
 * Ported faithfully from _reference/Metar Analysis & _reference/MeteoDataX.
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
$cacheDir = $baseDir . '/data/cache/ogimet';
if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0755, true);
}

$action  = strtolower(trim($_GET['action'] ?? 'airports_catalog'));
$icao    = strtoupper(preg_replace('/[^a-zA-Z0-9_\-]/', '', $_GET['icao'] ?? 'VOMD'));
$wmo     = preg_replace('/[^0-9]/', '', $_GET['wmo'] ?? '42492');
$kind    = strtolower(trim($_GET['kind'] ?? 'auto')); // auto | airport | wmo | synop | buoy
$days    = max(1, min(30, intval($_GET['days'] ?? 10)));
$dateStr = preg_replace('/[^0-9\-]/', '', $_GET['date'] ?? gmdate('Y-m-d'));
$hora    = str_pad(preg_replace('/[^0-9]/', '', $_GET['hora'] ?? '03'), 2, '0', STR_PAD_LEFT);
$refresh = isset($_GET['refresh']) && ($_GET['refresh'] === '1' || $_GET['refresh'] === 'true');

function ogiCurl($url, $timeout = 18, $referer = 'https://www.ogimet.com/') {
    if (!function_exists('curl_init')) return null;
    $ch = curl_init($url);
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_CONNECTTIMEOUT => 12,
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
        CURLOPT_HTTPHEADER     => ["Referer: {$referer}", 'Accept: text/plain,text/html,application/json,*/*']
    ];
    if (defined('CURL_IPRESOLVE_V4')) {
        $opts[CURLOPT_IPRESOLVE] = CURL_IPRESOLVE_V4;
    }
    curl_setopt_array($ch, $opts);
    $raw  = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);
    return ($code >= 200 && $code < 400 && !empty($raw)) ? $raw : null;
}

function ogiReadCache($file, $ttl = 900) {
    if (file_exists($file) && filesize($file) > 40 && (time() - filemtime($file)) < $ttl) {
        return @file_get_contents($file);
    }
    return null;
}

function ogiDecodeMetarLine($line) {
    $line = trim(preg_replace('/\s+/', ' ', $line));
    if (empty($line) || strpos($line, '#') === 0 || stripos($line, 'station,valid') === 0) return null;
    if (stripos($line, 'NIL') !== false && strlen($line) < 42) return null;

    $tsUtc = null;
    $type = 'METAR';
    $station = '';
    $body = $line;

    // 1. OGIMET: YYYYMMDDHHMM METAR VOMD 080800Z ...
    if (preg_match('/^(\d{12})\s+(METAR|SPECI)\s+(?:COR\s+)?([A-Z0-9]{4})\s+(?:\d{6}Z\s+)?(.*)$/i', $line, $m)) {
        $dtStr = substr($m[1], 0, 4) . '-' . substr($m[1], 4, 2) . '-' . substr($m[1], 6, 2) . ' ' . substr($m[1], 8, 2) . ':' . substr($m[1], 10, 2) . ':00';
        $tsUtc = strtotime($dtStr . ' UTC');
        $type = strtoupper($m[2]);
        $station = strtoupper($m[3]);
        $body = $m[4];
    }
    // 2. IEM ASOS CSV: VOMD,2026-12-08 08:00,METAR VE...
    elseif (preg_match('/^([A-Z0-9]{4})\s*,\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\s*,\s*"?\s*(?:(METAR|SPECI)\s+)?(?:COR\s+)?([A-Z0-9]{4})\s+(?:\d{6}Z\s+)?(.*)$/i', $line, $m)) {
        $tsUtc = strtotime($m[2] . ':00 UTC');
        $type = !empty($m[3]) ? strtoupper($m[3]) : 'METAR';
        $station = strtoupper($m[4] ?: $m[1]);
        $body = $m[5];
    }
    // 3. AviationWeather / Pure METAR: METAR VOMD 080800Z ...
    elseif (preg_match('/^(?:(METAR|SPECI)\s+)?(?:COR\s+)?([A-Z0-9]{4})\s+(\d{2})(\d{2})(\d{2})Z\s+(.*)$/i', $line, $m)) {
        $type = !empty($m[1]) ? strtoupper($m[1]) : 'METAR';
        $station = strtoupper($m[2]);
        $day = intval($m[3]); $hr = intval($m[4]); $mn = intval($m[5]);
        $ym = gmdate('Y-m');
        if ($day > intval(gmdate('d')) + 1) {
            $ym = gmdate('Y-m', strtotime('-1 month'));
        }
        $tsUtc = strtotime("{$ym}-" . str_pad($day, 2, '0', STR_PAD_LEFT) . " " . str_pad($hr, 2, '0', STR_PAD_LEFT) . ":" . str_pad($mn, 2, '0', STR_PAD_LEFT) . ":00 UTC");
        $body = $m[6];
    } else {
        return null;
    }

    if (!$tsUtc || !$station) return null;

    // Wind: 28008G18KT or VRB03KT or 00000KT
    $windDir = null; $windKt = null; $windGust = null;
    if (preg_match('/\b(VRB|\d{3}|\/\/\/)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)\b/i', $body, $wm)) {
        $windDir = ($wm[1] === 'VRB' || $wm[1] === '///') ? null : intval($wm[1]);
        $spd = intval($wm[2]);
        $gst = !empty($wm[3]) ? intval($wm[3]) : null;
        if (strtoupper($wm[4]) === 'MPS') {
            $spd = round($spd * 1.94384);
            if ($gst !== null) $gst = round($gst * 1.94384);
        }
        $windKt = $spd;
        $windGust = $gst;
    }

    // Visibility
    $visM = null;
    if (preg_match('/\bCAVOK\b/i', $body)) {
        $visM = 10000;
    } elseif (preg_match('/\s(\d{4})\s/', ' ' . $body . ' ', $vm)) {
        $vRaw = intval($vm[1]);
        $visM = ($vRaw === 9999) ? 10000 : $vRaw;
    }

    // Temp / Dew Point: 33/21 or M02/M05
    $tempC = null; $dewpC = null;
    if (preg_match('/\b(M?\d{2})\/(M?\d{2})\b/', $body, $tm)) {
        $tempC = (strpos($tm[1], 'M') === 0) ? -intval(substr($tm[1], 1)) : intval($tm[1]);
        $dewpC = (strpos($tm[2], 'M') === 0) ? -intval(substr($tm[2], 1)) : intval($tm[2]);
    }

    // QNH / Altimeter: Q1011 or A2992
    $qnh = null;
    if (preg_match('/\bQ(\d{4})\b/', $body, $qm)) {
        $qnh = intval($qm[1]);
    } elseif (preg_match('/\bA(\d{4})\b/', $body, $am)) {
        $qnh = round(intval($am[1]) * 0.338639);
    }

    // Clouds & Ceiling
    $clouds = [];
    $ceilFt = null;
    if (preg_match_all('/\b(FEW|SCT|BKN|OVC|VV)(\d{3})(CB|TCU)?\b/', $body, $cm, PREG_SET_ORDER)) {
        foreach ($cm as $c) {
            $cov = strtoupper($c[1]);
            $hFt = intval($c[2]) * 100;
            $clouds[] = $cov . ' ' . $hFt . 'ft' . (!empty($c[3]) ? ' ' . $c[3] : '');
            if (in_array($cov, ['BKN', 'OVC', 'VV']) && ($ceilFt === null || $hFt < $ceilFt)) {
                $ceilFt = $hFt;
            }
        }
    } elseif (preg_match('/\b(NSC|SKC|NCD|CAVOK)\b/', $body, $nm)) {
        $clouds[] = strtoupper($nm[1]);
    }

    // Weather Phenomena (FG, BR, HZ, TS, RA, SHRA, DZ, SN, DU, SA, SQ)
    $wxTokens = [];
    $phenFlags = [];
    if (preg_match_all('/(?:^|\s)([-+]?(?:VC)?(?:MI|BC|PR|DR|BL|SH|TS|FZ)?(?:DZ|RA|SN|SG|PL|GR|GS|BR|FG|FU|VA|DU|SA|HZ|PO|SQ|FC|SS|DS)+)(?=\s|=|$)/', $body, $wxm)) {
        foreach ($wxm[1] as $wt) {
            $wxTokens[] = $wt;
            if (strpos($wt, 'TS') !== false) $phenFlags[] = 'TS';
            if (strpos($wt, 'FG') !== false) $phenFlags[] = 'FG';
            if (strpos($wt, 'BR') !== false) $phenFlags[] = 'BR';
            if (strpos($wt, 'HZ') !== false) $phenFlags[] = 'HZ';
            if (strpos($wt, 'RA') !== false) $phenFlags[] = 'RA';
            if (strpos($wt, 'DZ') !== false) $phenFlags[] = 'DZ';
            if (strpos($wt, 'SN') !== false) $phenFlags[] = 'SN';
            if (strpos($wt, 'SQ') !== false) $phenFlags[] = 'SQ';
            if (strpos($wt, 'DU') !== false || strpos($wt, 'SA') !== false) $phenFlags[] = 'DUST';
        }
    }
    $phenFlags = array_values(array_unique($phenFlags));
    if ($windGust !== null && $windGust >= 25) $phenFlags[] = 'GUST';

    // Flight Rules (ICAO/FAA criteria from _reference/Metar Analysis/js/parser.js)
    $cat = 'VFR';
    if (($visM !== null && $visM < 1000) || ($ceilFt !== null && $ceilFt < 500)) {
        $cat = 'LIFR';
    } elseif (($visM !== null && $visM < 5000) || ($ceilFt !== null && $ceilFt < 1000)) {
        $cat = 'IFR';
    } elseif (($visM !== null && $visM <= 8000) || ($ceilFt !== null && $ceilFt <= 3000)) {
        $cat = 'MVFR';
    }

    // Friendly narrative description
    $parts = [];
    if ($windKt !== null) {
        $dirStr = $windDir !== null ? str_pad($windDir, 3, '0', STR_PAD_LEFT) . '°' : 'VRB';
        $parts[] = "Wind {$dirStr} {$windKt}kt" . ($windGust ? " G{$windGust}kt" : '');
    }
    if ($visM !== null) $parts[] = "Visibility {$visM}m";
    if (!empty($wxTokens)) {
        $mapWx = ['HZ' => 'Haze', 'BR' => 'Mist', 'FG' => 'Fog', 'RA' => 'Rain', '-RA' => 'Light rain', '+RA' => 'Heavy rain', 'SHRA' => 'Showers', 'TS' => 'Thunderstorm', 'TSRA' => 'Thunderstorm + Rain', '-DZ' => 'Light drizzle', 'DZ' => 'Drizzle'];
        $wDesc = array_map(fn($w) => $mapWx[$w] ?? $w, $wxTokens);
        $parts[] = implode(', ', $wDesc);
    }
    if (!empty($clouds)) $parts[] = "Clouds " . implode(', ', $clouds);
    if ($tempC !== null) $parts[] = "Temp {$tempC}°C" . ($dewpC !== null ? ", dew point {$dewpC}°C" : '');
    if ($qnh !== null) $parts[] = "QNH {$qnh}hPa";

    return [
        'time_utc'    => gmdate('Y-m-d H:i', $tsUtc),
        'time_ist'    => date('Y-m-d H:i', $tsUtc + 19800),
        'ts'          => $tsUtc,
        'icao'        => $station,
        'type'        => $type,
        'temp_c'      => $tempC,
        'dewp_c'      => $dewpC,
        'wind_dir'    => $windDir,
        'wind_kt'     => $windKt,
        'wind_gust'   => $windGust,
        'vis_m'       => $visM,
        'qnh_hpa'     => $qnh,
        'ceiling_ft'  => $ceilFt,
        'clouds'      => $clouds,
        'wx'          => implode(' ', $wxTokens),
        'phenomena'   => $phenFlags,
        'flight_cat'  => $cat,
        'decoded_text'=> implode('. ', $parts),
        'raw'         => rtrim($line, '=')
    ];
}

function ogiDmsTokenToDec($tok) {
    if (!preg_match('/^(\d{2,3})-(\d{2})-(\d{2})([NSEW])$/i', trim($tok), $m)) return null;
    $dec = intval($m[1]) + (intval($m[2]) / 60.0) + (intval($m[3]) / 3600.0);
    $hemi = strtoupper($m[4]);
    if ($hemi === 'S' || $hemi === 'W') $dec = -$dec;
    return round($dec, 4);
}

function ogiParseSynopVisibility($vvStr) {
    if ($vvStr === '//' || strlen($vvStr) < 2) return null;
    $vv = intval($vvStr);
    if ($vv < 50) return $vv * 100;
    if ($vv === 50) return 5000;
    if ($vv >= 56 && $vv <= 80) return ($vv - 50) * 1000;
    if ($vv >= 81 && $vv <= 88) return ($vv - 80) * 5000 + 30000;
    if ($vv === 89) return 70000;
    $map = [90=>50, 91=>50, 92=>200, 93=>500, 94=>1000, 95=>2000, 96=>4000, 97=>10000, 98=>20000, 99=>50000];
    return $map[$vv] ?? null;
}

function ogiDecodeSynopLine($line, $fallbackWmo = '') {
    $line = trim($line);
    if (!$line || $line[0] === '#') return null;

    $tsUtc = null;
    $wmoId = $fallbackWmo;
    $msg = $line;

    // 1. OGIMET getsynop CSV: 42492,2026,11,28,00,00,AAXX 28004 42492 ...=
    if (preg_match('/^(\d{5}),(\d{4}),(\d{2}),(\d{2}),(\d{2}),(\d{2}),(.*)$/', $line, $m)) {
        $wmoId = $m[1];
        $tsUtc = strtotime("{$m[2]}-{$m[3]}-{$m[4]} {$m[5]}:{$m[6]}:00 UTC");
        $msg = trim($m[7]);
    } elseif (preg_match('/^(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})Z?\s+(.*)$/', $line, $m)) {
        $tsUtc = strtotime($m[1] . ':00 UTC');
        $msg = trim($m[2]);
    } elseif (preg_match('/^(\d{12})\s+(?:AAXX\s+)?(.*)$/', $line, $m)) {
        $t = $m[1];
        $tsUtc = strtotime(substr($t,0,4).'-'.substr($t,4,2).'-'.substr($t,6,2).' '.substr($t,8,2).':'.substr($t,10,2).':00 UTC');
        $msg = trim($m[2]);
    }
    if (!$tsUtc || stripos($msg, 'NIL') !== false) return null;

    $cleanMsg = rtrim($msg, '=');
    $tokens = preg_split('/\s+/', $cleanMsg);
    $idx = 0;
    if ($idx < count($tokens) && preg_match('/^0-[\w-]+$/', $tokens[$idx])) $idx++;
    if ($idx < count($tokens) && preg_match('/^\d{5}$/', $tokens[$idx]) && ($idx + 1 < count($tokens) && $tokens[$idx + 1] === 'AAXX')) $idx++;
    if ($idx < count($tokens) && strtoupper($tokens[$idx]) === 'AAXX') $idx++;

    $windInd = 4; // default knots if unknown
    if ($idx < count($tokens) && preg_match('/^\d{5}$/', $tokens[$idx])) {
        $windInd = intval(substr($tokens[$idx], 4, 1));
        $idx++;
    }
    if ($idx < count($tokens) && preg_match('/^\d{5}$/', $tokens[$idx])) {
        $wmoId = $tokens[$idx];
        $idx++;
    }

    $visM = null; $oktas = null; $windDir = null; $windKt = null;
    $tempC = null; $dewpC = null; $mslp = null; $stnP = null;
    $rainMm = null; $wwCode = null;
    $clouds = [];
    $inSec3 = false; $inSec5 = false;

    for (; $idx < count($tokens); $idx++) {
        $tok = $tokens[$idx];
        if ($tok === '333') { $inSec3 = true; $inSec5 = false; continue; }
        if ($tok === '555') { $inSec5 = true; $inSec3 = false; continue; }
        if ($inSec5) continue;

        if ($inSec3) {
            if (preg_match('/^6(\d{3})(\d|\/)$/', $tok, $rm) && $rainMm === null) {
                $rv = intval($rm[1]);
                $rainMm = ($rv === 990) ? 0.1 : ($rv > 990 ? ($rv - 990) * 0.1 : floatval($rv));
            }
            continue;
        }

        // Section 1: iRixhVV
        if ($visM === null && preg_match('/^[0-4][0-7][0-9\/]([0-9\/]{2})$/', $tok, $vm)) {
            $visM = ogiParseSynopVisibility($vm[1]);
            continue;
        }
        // Nddff
        if ($oktas === null && preg_match('/^([0-9\/])([0-9\/]{2})([0-9\/]{2})$/', $tok, $wm)) {
            if ($wm[1] !== '/') {
                $oktas = intval($wm[1]);
                $clouds[] = $oktas === 0 ? 'SKC' : ($oktas <= 2 ? "FEW ({$oktas}/8)" : ($oktas <= 4 ? "SCT ({$oktas}/8)" : ($oktas <= 7 ? "BKN ({$oktas}/8)" : "OVC (8/8)")));
            }
            if ($wm[2] !== '//') {
                $dd = intval($wm[2]);
                $windDir = ($dd === 99 || $dd === 0) ? ($dd === 0 ? 0 : null) : ($dd * 10);
            }
            if ($wm[3] !== '//') {
                $ff = intval($wm[3]);
                $isKt = ($windInd === 3 || $windInd === 4);
                $windKt = $isKt ? $ff : round($ff * 1.94384);
            }
            continue;
        }
        // 1snTTT
        if ($tempC === null && preg_match('/^1([01])(\d{3})$/', $tok, $tm)) {
            $tempC = round((intval($tm[1]) === 1 ? -1 : 1) * (intval($tm[2]) / 10.0), 1);
            continue;
        }
        // 2snTdTdTd
        if ($dewpC === null && preg_match('/^2([01])(\d{3})$/', $tok, $dm)) {
            $dewpC = round((intval($dm[1]) === 1 ? -1 : 1) * (intval($dm[2]) / 10.0), 1);
            continue;
        }
        // 3P0P0P0P0
        if (preg_match('/^3(\d{4})$/', $tok, $pm)) {
            $p = intval($pm[1]) / 10.0;
            if ($p < 500) $p += 1000;
            $stnP = round($p, 1);
            continue;
        }
        // 4PPPP MSLP
        if (preg_match('/^4(\d{4})$/', $tok, $pm)) {
            $p = intval($pm[1]) / 10.0;
            if ($p < 500) $p += 1000;
            $mslp = round($p, 1);
            continue;
        }
        // 6RRRtR
        if (preg_match('/^6(\d{3})([0-9\/])$/', $tok, $rm)) {
            $rv = intval($rm[1]);
            $rainMm = ($rv === 990) ? 0.1 : ($rv > 990 ? ($rv - 990) * 0.1 : floatval($rv));
            continue;
        }
        // 7wwW1W2
        if ($wwCode === null && preg_match('/^7(\d{2})[0-9\/]{2}$/', $tok, $wm)) {
            $wwCode = intval($wm[1]);
            continue;
        }
    }

    $qnh = $mslp ?? $stnP;
    $wxTok = [];
    $phenFlags = [];
    if ($wwCode !== null) {
        if ($wwCode === 4) { $wxTok[] = 'FU'; $phenFlags[] = 'HZ'; }
        elseif ($wwCode === 5) { $wxTok[] = 'HZ'; $phenFlags[] = 'HZ'; }
        elseif ($wwCode >= 6 && $wwCode <= 9) { $wxTok[] = 'DU'; $phenFlags[] = 'DUST'; }
        elseif ($wwCode === 10) { $wxTok[] = 'BR'; $phenFlags[] = 'BR'; }
        elseif (in_array($wwCode, [11, 12, 28]) || ($wwCode >= 40 && $wwCode <= 49)) { $wxTok[] = 'FG'; $phenFlags[] = 'FG'; }
        elseif (in_array($wwCode, [17, 19, 29]) || $wwCode >= 91) { $wxTok[] = ($wwCode >= 95 ? 'TSRA' : 'TS'); $phenFlags[] = 'TS'; if ($wwCode >= 91) $phenFlags[] = 'RA'; }
        elseif ($wwCode === 18) { $wxTok[] = 'SQ'; $phenFlags[] = 'SQ'; }
        elseif ($wwCode >= 50 && $wwCode <= 59) { $wxTok[] = 'DZ'; $phenFlags[] = 'DZ'; }
        elseif (($wwCode >= 60 && $wwCode <= 69) || ($wwCode >= 80 && $wwCode <= 82) || $wwCode === 21 || $wwCode === 25) { $wxTok[] = 'RA'; $phenFlags[] = 'RA'; }
        elseif ($wwCode >= 70 && $wwCode <= 79) { $wxTok[] = 'SN'; $phenFlags[] = 'SN'; }
    }
    if ($rainMm !== null && $rainMm > 0 && !in_array('RA', $phenFlags) && !in_array('DZ', $phenFlags)) {
        $phenFlags[] = 'RA';
        if (empty($wxTok)) $wxTok[] = 'RA';
    }
    $phenFlags = array_values(array_unique($phenFlags));

    $cat = 'VFR';
    if ($visM !== null && $visM < 1000) $cat = 'LIFR';
    elseif ($visM !== null && $visM < 5000) $cat = 'IFR';
    elseif ($visM !== null && $visM <= 8000) $cat = 'MVFR';

    $parts = ["WMO {$wmoId}"];
    if ($windKt !== null) $parts[] = "Wind " . ($windDir !== null ? str_pad($windDir, 3, '0', STR_PAD_LEFT) . '° ' : '') . "{$windKt}kt";
    if ($visM !== null) $parts[] = "Vis {$visM}m";
    if (!empty($wxTok)) $parts[] = "Wx " . implode(' ', $wxTok);
    if (!empty($clouds)) $parts[] = implode(', ', $clouds);
    if ($tempC !== null) $parts[] = "Temp {$tempC}°C" . ($dewpC !== null ? ", Td {$dewpC}°C" : '');
    if ($rainMm !== null && $rainMm > 0) $parts[] = "Rain {$rainMm}mm";
    if ($qnh !== null) $parts[] = "MSLP {$qnh}hPa";

    return [
        'time_utc'    => gmdate('Y-m-d H:i', $tsUtc),
        'time_ist'    => date('Y-m-d H:i', $tsUtc + 19800),
        'ts'          => $tsUtc,
        'icao'        => $wmoId,
        'wmo'         => $wmoId,
        'type'        => 'SYNOP',
        'temp_c'      => $tempC,
        'dewp_c'      => $dewpC,
        'wind_dir'    => $windDir,
        'wind_kt'     => $windKt,
        'wind_gust'   => null,
        'vis_m'       => $visM,
        'qnh_hpa'     => $qnh,
        'precip_mm'   => $rainMm,
        'ceiling_ft'  => null,
        'clouds'      => $clouds,
        'wx'          => implode(' ', $wxTok),
        'phenomena'   => $phenFlags,
        'flight_cat'  => $cat,
        'decoded_text'=> implode('. ', $parts),
        'raw'         => $cleanMsg . '='
    ];
}

// ----------------------------------------------------------------------------
// 1. ACTION: AIRPORTS_CATALOG (138+ Geolocated Indian Airports + Live Status)
// ----------------------------------------------------------------------------
if ($action === 'airports_catalog') {
    $masterFile = $baseDir . '/data/indian_airports_master.json';
    $master = file_exists($masterFile) ? @json_decode(@file_get_contents($masterFile), true) : ['airports' => []];
    $airports = $master['airports'] ?? [];

    // Attach cached or quick live METAR flight categories for India (bbox 6,67 -> 37,98)
    $liveCache = $cacheDir . '/india_metar_live.json';
    $liveMap = [];
    if (!$refresh && ($cached = ogiReadCache($liveCache, 600))) {
        $liveMap = @json_decode($cached, true) ?: [];
    } else {
        $raw = ogiCurl('https://aviationweather.gov/api/data/metar?bbox=6,67,37,98&format=json', 10, 'https://aviationweather.gov/');
        $arr = $raw ? @json_decode($raw, true) : [];
        if (is_array($arr)) {
            foreach ($arr as $m) {
                $id = strtoupper($m['icaoId'] ?? '');
                if (!$id) continue;
                $dec = ogiDecodeMetarLine($m['rawOb'] ?? '');
                if ($dec) $liveMap[$id] = $dec;
            }
            if (!empty($liveMap)) @file_put_contents($liveCache, json_encode($liveMap), LOCK_EX);
        }
    }

    foreach ($airports as &$ap) {
        $ic = $ap['icao'];
        if (isset($liveMap[$ic])) {
            $ap['live_metar'] = $liveMap[$ic];
            $ap['flight_cat'] = $liveMap[$ic]['flight_cat'];
            $ap['temp_c']     = $liveMap[$ic]['temp_c'];
            $ap['wind_kt']    = $liveMap[$ic]['wind_kt'];
        }
    }

    echo json_encode([
        'status'   => 'success',
        'count'    => count($airports),
        'airports' => $airports
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// ----------------------------------------------------------------------------
// 2. ACTION: AIRPORT_BRIEF (Right-Side VOMD-IXM Style Brief + Past 6h METAR + TAF)
// ----------------------------------------------------------------------------
if ($action === 'airport_brief') {
    $cacheFile = "{$cacheDir}/brief_{$icao}.json";
    if (!$refresh && ($cached = ogiReadCache($cacheFile, 300))) {
        header('X-Cache: HIT');
        echo $cached;
        exit();
    }

    $masterFile = $baseDir . '/data/indian_airports_master.json';
    $master = file_exists($masterFile) ? @json_decode(@file_get_contents($masterFile), true) : [];
    $info = null;
    foreach (($master['airports'] ?? []) as $ap) {
        if ($ap['icao'] === $icao) { $info = $ap; break; }
    }

    // Fetch live + 12h METARs & TAF from AviationWeather (with OGIMET fallback)
    $rawMetarJson = ogiCurl("https://aviationweather.gov/api/data/metar?ids={$icao}&hours=12&format=json", 10, 'https://aviationweather.gov/');
    $rawTafJson   = ogiCurl("https://aviationweather.gov/api/data/taf?ids={$icao}&format=json", 10, 'https://aviationweather.gov/');

    $metarArr = $rawMetarJson ? @json_decode($rawMetarJson, true) : [];
    $tafArr   = $rawTafJson ? @json_decode($rawTafJson, true) : [];

    $decodedMetars = [];
    if (is_array($metarArr)) {
        foreach ($metarArr as $m) {
            if (!$info && isset($m['lat'], $m['lon'])) {
                $info = [
                    'icao' => $icao, 'iata' => '', 'name' => $m['name'] ?? $icao,
                    'city' => '', 'state' => '', 'type' => 'Airport',
                    'lat' => round(floatval($m['lat']), 4), 'lon' => round(floatval($m['lon']), 4),
                    'elevation_m' => isset($m['elev']) ? round(floatval($m['elev'])) : 50,
                    'runways' => []
                ];
            }
            $dec = ogiDecodeMetarLine($m['rawOb'] ?? '');
            if ($dec) $decodedMetars[] = $dec;
        }
    }

    // Fallback to OGIMET display_metars2.php if AviationWeather returned empty
    if (empty($decodedMetars)) {
        $y2 = gmdate('Y'); $m2 = gmdate('m'); $d2 = gmdate('d'); $h2 = gmdate('H');
        $y1 = gmdate('Y', time() - 43200); $m1 = gmdate('m', time() - 43200); $d1 = gmdate('d', time() - 43200);
        $ogiUrl = "https://www.ogimet.com/display_metars2.php?lang=en&lugar={$icao}&tipo=ALL&ord=REV&nil=SI&fmt=txt&ano={$y1}&mes={$m1}&day={$d1}&hora=00&anof={$y2}&mesf={$m2}&dayf={$d2}&horaf={$h2}&minf=59&send=send";
        $rawTxt = ogiCurl($ogiUrl, 12);
        if ($rawTxt) {
            if (preg_match('/<pre[^>]*>([\s\S]*?)<\/pre>/i', $rawTxt, $pm)) $rawTxt = $pm[1];
            foreach (preg_split('/\r?\n/', $rawTxt) as $ln) {
                $dec = ogiDecodeMetarLine($ln);
                if ($dec) $decodedMetars[] = $dec;
            }
        }
    }

    // Global station metadata enrichment via AWC stationinfo if missing locally
    if (!$info || empty($info['wmo'])) {
        $stJson = ogiCurl("https://aviationweather.gov/api/data/stationinfo?ids={$icao}&format=json", 8, 'https://aviationweather.gov/');
        $stArr = $stJson ? @json_decode($stJson, true) : [];
        if (is_array($stArr) && !empty($stArr[0])) {
            $s0 = $stArr[0];
            if (!$info) {
                $info = [
                    'icao' => $icao,
                    'iata' => $s0['iataId'] ?? '',
                    'wmo'  => $s0['wmoId'] ?? '',
                    'name' => $s0['site'] ?? $icao,
                    'city' => $s0['state'] ?? '',
                    'state'=> $s0['country'] ?? '',
                    'type' => implode('/', $s0['siteType'] ?? ['Airport']),
                    'lat'  => isset($s0['lat']) ? round(floatval($s0['lat']), 4) : 25.5913,
                    'lon'  => isset($s0['lon']) ? round(floatval($s0['lon']), 4) : 85.0880,
                    'elevation_m' => isset($s0['elev']) ? round(floatval($s0['elev'])) : 50,
                    'runways' => []
                ];
            } elseif (!empty($s0['wmoId'])) {
                $info['wmo'] = $s0['wmoId'];
            }
        }
    }

    usort($decodedMetars, fn($a, $b) => $b['ts'] <=> $a['ts']);

    $rawTaf = is_array($tafArr) && !empty($tafArr[0]['rawTAF']) ? $tafArr[0]['rawTAF'] : '';
    $lat = $info['lat'] ?? 25.5913;
    $lon = $info['lon'] ?? 85.0880;
    $elevM = $info['elevation_m'] ?? 50;

    // Fetch today's Sunrise/Sunset/Dusk quickly
    $sunInfo = ['sunrise' => '06:15 AM', 'sunset' => '05:30 PM', 'dusk' => '05:56 PM', 'tz' => 'Asia/Kolkata (+05:30)'];
    $fcRaw = ogiCurl("https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}&daily=sunrise,sunset&timezone=auto&forecast_days=1", 6);
    $fc = $fcRaw ? @json_decode($fcRaw, true) : null;
    if (!empty($fc['daily']['sunrise'][0])) {
        $srTs = strtotime($fc['daily']['sunrise'][0]);
        $ssTs = strtotime($fc['daily']['sunset'][0]);
        $dkTs = $ssTs + round((23 + abs($lat) * 0.30) * 60);
        $sunInfo['sunrise'] = date('g:i A', $srTs);
        $sunInfo['sunset']  = date('g:i A', $ssTs);
        $sunInfo['dusk']    = date('g:i A', $dkTs);
        $sunInfo['tz']      = $fc['timezone'] ?? 'Asia/Kolkata';
    }

    $payload = json_encode([
        'status'      => 'success',
        'icao'        => $icao,
        'airport'     => $info ?: ['icao' => $icao, 'name' => "{$icao} Airport", 'lat' => $lat, 'lon' => $lon, 'elevation_m' => $elevM, 'runways' => []],
        'mag_decl'    => ($lon > 84) ? '0°W' : '2°W',
        'sun_info'    => $sunInfo,
        'latest_metar'=> $decodedMetars[0] ?? null,
        'recent_metars'=> array_slice($decodedMetars, 0, 12),
        'raw_taf'     => $rawTaf,
        'updated_at'  => date('c')
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    @file_put_contents($cacheFile, $payload, LOCK_EX);
    echo $payload;
    exit();
}

// ----------------------------------------------------------------------------
// 3. ACTION: STATION_METAR_HISTORY / STATION_HISTORY (METAR + WMO SYNOP + BUOY)
// ----------------------------------------------------------------------------
if ($action === 'station_metar_history' || $action === 'station_history') {
    $effKind = $kind;
    if ($effKind === 'auto') {
        $effKind = preg_match('/^\d{5}$/', $icao) ? 'wmo' : 'airport';
    }
    if ($effKind === 'synop') $effKind = 'wmo';

    $cacheFile = "{$cacheDir}/hist_v2_{$effKind}_{$icao}_{$days}d.json";
    if (!$refresh && ($cached = ogiReadCache($cacheFile, 900))) {
        header('X-Cache: HIT');
        echo $cached;
        exit();
    }

    $nowTs = time();
    $startTs = $nowTs - ($days * 86400);
    $y1 = gmdate('Y', $startTs); $m1 = gmdate('m', $startTs); $d1 = gmdate('d', $startTs);
    $y2 = gmdate('Y', $nowTs);   $m2 = gmdate('m', $nowTs);   $d2 = gmdate('d', $nowTs);   $h2 = gmdate('H', $nowTs);

    $obsMap = [];
    $rawText = '';
    $sourceName = 'OGIMET Archive';
    $reportKind = ($effKind === 'buoy') ? 'BUOY' : ($effKind === 'wmo' ? 'SYNOP' : 'METAR');

    if ($effKind === 'buoy') {
        $sourceName = 'NOAA NDBC Buoy Archive';
        $bRaw = ogiCurl("https://www.ndbc.noaa.gov/data/realtime2/{$icao}.txt", 16, 'https://www.ndbc.noaa.gov/');
        if ($bRaw) {
            $rawText = $bRaw;
            foreach (preg_split('/\r?\n/', trim($bRaw)) as $ln) {
                $ln = trim($ln);
                if (!$ln || $ln[0] === '#') continue;
                $c = preg_split('/\s+/', $ln);
                if (count($c) < 15) continue;
                $tsU = strtotime("{$c[0]}-{$c[1]}-{$c[2]} {$c[3]}:{$c[4]}:00 UTC");
                if (!$tsU || $tsU < $startTs) continue;
                $wdir = ($c[5] === 'MM') ? null : intval($c[5]);
                $wspdKt = ($c[6] === 'MM') ? null : round(floatval($c[6]) * 1.94384);
                $wgstKt = ($c[7] === 'MM') ? null : round(floatval($c[7]) * 1.94384);
                $wvht = ($c[8] === 'MM') ? null : round(floatval($c[8]), 1);
                $pres = ($c[12] === 'MM') ? null : round(floatval($c[12]), 1);
                $atmp = ($c[13] === 'MM') ? null : round(floatval($c[13]), 1);
                $wtmp = ($c[14] === 'MM') ? null : round(floatval($c[14]), 1);
                $dewp = (isset($c[15]) && $c[15] !== 'MM') ? round(floatval($c[15]), 1) : null;
                $obsMap[gmdate('Y-m-d H:i', $tsU)] = [
                    'time_utc' => gmdate('Y-m-d H:i', $tsU), 'time_ist' => date('Y-m-d H:i', $tsU + 19800), 'ts' => $tsU,
                    'icao' => $icao, 'type' => 'BUOY', 'temp_c' => $atmp ?? $wtmp, 'dewp_c' => $dewp, 'sst_c' => $wtmp,
                    'wvht_m' => $wvht, 'wind_dir' => $wdir, 'wind_kt' => $wspdKt, 'wind_gust' => $wgstKt,
                    'vis_m' => 10000, 'qnh_hpa' => $pres, 'ceiling_ft' => null, 'clouds' => [],
                    'wx' => $wvht ? "Wave {$wvht}m" : '', 'phenomena' => ($wgstKt >= 25 ? ['GUST'] : []),
                    'flight_cat' => 'VFR',
                    'decoded_text' => "Buoy {$icao}: Air {$atmp}°C, Sea {$wtmp}°C, Wave {$wvht}m, Wind {$wdir}° {$wspdKt}kt, Pres {$pres}hPa",
                    'raw' => $ln
                ];
            }
        }
    } elseif ($effKind === 'wmo') {
        $sourceName = 'OGIMET WMO SYNOP Archive';
        $begin = gmdate('Ymd0000', $startTs);
        $end   = gmdate('YmdHi', $nowTs);
        $rawText = ogiCurl("https://www.ogimet.com/cgi-bin/getsynop?block={$icao}&begin={$begin}&end={$end}", 22);
        if ($rawText && stripos($rawText, 'AAXX') !== false) {
            foreach (preg_split('/\r?\n/', trim($rawText)) as $ln) {
                $dec = ogiDecodeSynopLine($ln, $icao);
                if ($dec) $obsMap[$dec['time_utc'] . '_' . $icao] = $dec;
            }
        }
    } else {
        // 1. Primary: OGIMET display_metars2.php
        $ogimetUrl = "https://www.ogimet.com/display_metars2.php?lang=en&lugar={$icao}&tipo=ALL&ord=REV&nil=NO&fmt=txt"
                   . "&ano={$y1}&mes={$m1}&day={$d1}&hora=00&anof={$y2}&mesf={$m2}&dayf={$d2}&horaf={$h2}&minf=59&send=send";
        $rawText = ogiCurl($ogimetUrl, 20);
        if ($rawText && preg_match('/<pre[^>]*>([\s\S]*?)<\/pre>/i', $rawText, $pm)) {
            $rawText = $pm[1];
        }
        foreach (($rawText ? preg_split('/\r?\n/', trim($rawText)) : []) as $ln) {
            $dec = ogiDecodeMetarLine($ln);
            if ($dec) $obsMap[$dec['time_utc'] . '_' . $dec['icao']] = $dec;
        }

        // 2. Fallback: Iowa State University IEM ASOS if OGIMET returned < 5 observations
        if (count($obsMap) < 5) {
            $exclEndTs = $nowTs + 86400;
            $ey2 = gmdate('Y', $exclEndTs); $em2 = gmdate('m', $exclEndTs); $ed2 = gmdate('d', $exclEndTs);
            $iemUrl = "https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station={$icao}&data=metar"
                    . "&year1={$y1}&month1=" . intval($m1) . "&day1=" . intval($d1)
                    . "&year2={$ey2}&month2=" . intval($em2) . "&day2=" . intval($ed2)
                    . "&tz=Etc%2FUTC&format=onlyraw";
            $iemRaw = ogiCurl($iemUrl, 20, 'https://mesonet.agron.iastate.edu/');
            if ($iemRaw && strlen($iemRaw) > 60) {
                $sourceName = count($obsMap) > 0 ? 'OGIMET + IEM ASOS' : 'IEM ASOS Global Archive';
                $rawText = $iemRaw;
                foreach (preg_split('/\r?\n/', trim($iemRaw)) as $ln) {
                    $dec = ogiDecodeMetarLine($ln);
                    if ($dec) $obsMap[$dec['time_utc'] . '_' . $dec['icao']] = $dec;
                }
            }
        }

        // 3. Fallback: Mapped WMO SYNOP if ICAO has zero METARs
        if (count($obsMap) < 2) {
            $altWmo = preg_match('/^\d{5}$/', $_GET['wmo'] ?? '') ? $_GET['wmo'] : '';
            if (!$altWmo) {
                $master = @json_decode(@file_get_contents($baseDir . '/data/indian_airports_master.json'), true);
                foreach (($master['airports'] ?? []) as $ap) {
                    if ($ap['icao'] === $icao && !empty($ap['wmo'])) { $altWmo = $ap['wmo']; break; }
                }
            }
            if ($altWmo) {
                $synRaw = ogiCurl("https://www.ogimet.com/cgi-bin/getsynop?block={$altWmo}&begin=" . gmdate('Ymd0000', $startTs) . "&end=" . gmdate('YmdHi', $nowTs), 18);
                if ($synRaw && stripos($synRaw, 'AAXX') !== false) {
                    $sourceName = "OGIMET WMO SYNOP ({$altWmo})";
                    $reportKind = 'SYNOP';
                    $rawText = $synRaw;
                    foreach (preg_split('/\r?\n/', trim($synRaw)) as $ln) {
                        $dec = ogiDecodeSynopLine($ln, $altWmo);
                        if ($dec) $obsMap[$dec['time_utc'] . '_' . $altWmo] = $dec;
                    }
                }
            }
        }
    }

    $observations = array_values($obsMap);
    usort($observations, fn($a, $b) => $a['ts'] <=> $b['ts']);

    $phenCounts = ['FG' => 0, 'BR' => 0, 'HZ' => 0, 'TS' => 0, 'RA' => 0, 'DZ' => 0, 'GUST' => 0, 'DUST' => 0];
    $catCounts  = ['VFR' => 0, 'MVFR' => 0, 'IFR' => 0, 'LIFR' => 0];
    foreach ($observations as $ob) {
        foreach (($ob['phenomena'] ?? []) as $pf) {
            $phenCounts[$pf] = ($phenCounts[$pf] ?? 0) + 1;
        }
        $cat = $ob['flight_cat'] ?? 'VFR';
        $catCounts[$cat] = ($catCounts[$cat] ?? 0) + 1;
    }

    $rawBulletins = array_map(fn($o) => $o['raw'], array_reverse($observations));

    $payload = json_encode([
        'status'           => 'success',
        'icao'             => $icao,
        'report_kind'      => $reportKind,
        'days'             => $days,
        'source'           => $sourceName,
        'count'            => count($observations),
        'phenomena_counts' => $phenCounts,
        'category_counts'  => $catCounts,
        'observations'     => $observations,
        'raw_text'         => implode("\n", array_slice($rawBulletins, 0, 500)),
        'updated_at'       => date('c')
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    if (!empty($observations)) {
        @file_put_contents($cacheFile, $payload, LOCK_EX);
    }
    echo $payload;
    exit();
}

// ----------------------------------------------------------------------------
// 4. ACTION: INDIA_SYNOP_SUMMARY (All-India 400+ WMO SYNOP Matrix from OGIMET)
// ----------------------------------------------------------------------------
if ($action === 'india_synop_summary') {
    $cacheFile = "{$cacheDir}/india_synop_{$dateStr}_{$hora}.json";
    if (!$refresh && ($cached = ogiReadCache($cacheFile, 900))) {
        header('X-Cache: HIT');
        echo $cached;
        exit();
    }

    $ts = strtotime(($dateStr ?: gmdate('Y-m-d')) . ' 12:00:00 UTC');
    $ano = gmdate('Y', $ts); $mes = gmdate('m', $ts); $day = gmdate('d', $ts);

    $wmoToStateFile = $baseDir . '/data/wmo_to_state.json';
    $wmoToState = file_exists($wmoToStateFile) ? (@json_decode(@file_get_contents($wmoToStateFile), true) ?: []) : [];

    $url = "https://www.ogimet.com/cgi-bin/gsynres?lang=en&state=India&osum=no&fmt=html&ord=REV&ano={$ano}&mes={$mes}&day={$day}&hora={$hora}&ndays=1&Send=send";
    $rawHtml = ogiCurl($url, 28);
    $stations = [];
    $sourceUsed = 'OGIMET Live GTS Synop';

    if ($rawHtml && stripos($rawHtml, 'ind=') !== false) {
        $rows = preg_split('/<tr[^>]*>/i', $rawHtml);
        foreach ($rows as $r) {
            if (strpos($r, 'ind=') === false || stripos($r, '<TH') !== false) continue;
            preg_match_all('/<td[^>]*>[\s\S]*?<\/td>/i', $r, $tdMatches);
            $tds = $tdMatches[0] ?? [];
            if (count($tds) < 10) continue;

            if (!preg_match('/ind=(\d+)/i', $tds[0], $wm) || !preg_match('/>([^<>]+)<\/a>/i', $tds[0], $nm)) continue;
            $wmoId = $wm[1];
            $stName = trim($nm[1]);
            $stLat = null; $stLon = null; $stElev = null;
            if (preg_match('/Lat=([0-9\-]+[NS])\s+Lon=([0-9\-]+[EW])/i', $tds[0], $cm)) {
                $stLat = ogiDmsTokenToDec($cm[1]);
                $stLon = ogiDmsTokenToDec($cm[2]);
            }
            if (preg_match('/Alt=(\d+)\s*m/i', $tds[0], $am)) {
                $stElev = intval($am[1]);
            }

            $clean = array_map(fn($td) => trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags($td)))), $tds);

            // Extract 8 daily 3h weather symbols
            $slots = [];
            for ($sIdx = 0; $sIdx < 8; $sIdx++) {
                $td = $tds[14 + $sIdx] ?? '';
                $alt = ''; $src = '';
                if (preg_match('/overlib\([\'"]([^\'"]+)[\'"]\)/i', $td, $om)) $alt = trim($om[1]);
                elseif (preg_match('/title=["\']([^"\']+)["\']/i', $td, $am)) $alt = trim($am[1]);
                elseif (preg_match('/alt=["\']([^"\']+)["\']/i', $td, $am)) $alt = trim($am[1]);
                if (preg_match('/src=["\']([^"\']+)["\']/i', $td, $sm)) {
                    $src = $sm[1];
                    if (strpos($src, 'http') !== 0) $src = 'https://www.ogimet.com/' . ltrim($src, '/');
                }
                $slots[] = ['alt' => $alt, 'src' => $src];
            }

            $stations[] = [
                'wmo'        => $wmoId,
                'name'       => $stName,
                'state'      => $wmoToState[$wmoId] ?? 'India',
                'lat'        => $stLat,
                'lon'        => $stLon,
                'elev_m'     => $stElev,
                'temp_max'   => $clean[1] ?? '--',
                'temp_min'   => $clean[2] ?? '--',
                'temp_avg'   => $clean[3] ?? '--',
                'dewp'       => $clean[4] ?? '--',
                'rh'         => $clean[5] ?? '--',
                'app_temp'   => $clean[6] ?? '--',
                'wind_dir'   => $clean[7] ?? '--',
                'wind_kmh'   => $clean[8] ?? '--',
                'mslp_hpa'   => $clean[9] ?? '--',
                'rain_mm'    => $clean[10] ?? '--',
                'tot_cloud'  => $clean[11] ?? '--',
                'low_cloud'  => $clean[12] ?? '--',
                'vis_km'     => $clean[13] ?? '--',
                'slots_3h'   => $slots
            ];
        }
    }

    // Fallback to last good cached payload if OGIMET temporarily throttles
    $lastGoodFile = $cacheDir . '/last_india_synop.json';
    if (empty($stations) && file_exists($lastGoodFile)) {
        $prev = @json_decode(@file_get_contents($lastGoodFile), true);
        if (!empty($prev['stations'])) {
            $stations = $prev['stations'];
            $sourceUsed = 'OGIMET Cached Snapshot';
        }
    } elseif (!empty($stations)) {
        @file_put_contents($lastGoodFile, json_encode(['stations' => $stations], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        // Also persist lightweight coordinate registry for nearest_stations & map WMO pins
        $coords = [];
        foreach ($stations as $s) {
            if ($s['lat'] !== null && $s['lon'] !== null) {
                $coords[$s['wmo']] = ['wmo' => $s['wmo'], 'name' => $s['name'], 'state' => $s['state'], 'lat' => $s['lat'], 'lon' => $s['lon'], 'elev_m' => $s['elev_m'], 'temp_avg' => $s['temp_avg'], 'dewp' => $s['dewp'], 'wind_dir' => $s['wind_dir'], 'wind_kmh' => $s['wind_kmh'], 'rain_mm' => $s['rain_mm'], 'mslp_hpa' => $s['mslp_hpa'], 'vis_km' => $s['vis_km']];
            }
        }
        if (!empty($coords)) {
            @file_put_contents($cacheDir . '/india_wmo_coords.json', json_encode(array_values($coords), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        }
    }

    $payload = json_encode([
        'status'        => 'success',
        'date_utc'      => "{$mes}/{$day}/{$ano} {$hora}:00 UTC",
        'source'        => $sourceUsed,
        'station_count' => count($stations),
        'stations'      => $stations,
        'updated_at'    => date('c')
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    if (!empty($stations)) {
        @file_put_contents($cacheFile, $payload, LOCK_EX);
    }
    echo $payload;
    exit();
}

// ----------------------------------------------------------------------------
// 5. ACTION: SYNOP_HISTORY (10-Day Raw WMO FM-12 SYNOP Bulletins from OGIMET)
// ----------------------------------------------------------------------------
if ($action === 'synop_history') {
    $cacheFile = "{$cacheDir}/synop_raw_v2_{$wmo}_{$days}d.json";
    if (!$refresh && ($cached = ogiReadCache($cacheFile, 900))) {
        echo $cached;
        exit();
    }

    $nowTs = time();
    $startTs = $nowTs - ($days * 86400);
    $begin = gmdate('Ymd0000', $startTs);
    $end   = gmdate('YmdHi', $nowTs);

    // Primary: Pure Plain-Text CSV WMO AAXX Endpoint (getsynop)
    $url = "https://www.ogimet.com/cgi-bin/getsynop?block={$wmo}&begin={$begin}&end={$end}";
    $rawTxt = ogiCurl($url, 20);

    $bulletins = [];
    if ($rawTxt && stripos($rawTxt, 'AAXX') !== false) {
        foreach (preg_split('/\r?\n/', trim($rawTxt)) as $ln) {
            $t = trim($ln);
            if (!$t || $t[0] === '#' || stripos($t, 'error') === 0) continue;
            // Format: 42492,2026,11,28,00,00,AAXX 28004 42492 ...=
            if (preg_match('/^\d{5},(\d{4}),(\d{2}),(\d{2}),(\d{2}),(\d{2}),(.*)$/', $t, $m)) {
                $bulletins[] = "{$m[1]}-{$m[2]}-{$m[3]} {$m[4]}:{$m[5]}Z  " . trim($m[6]);
            } elseif (stripos($t, 'AAXX') !== false) {
                $bulletins[] = $t;
            }
        }
        $bulletins = array_reverse($bulletins); // newest first
    }

    // Fallback: display_synops2.php if getsynop unavailable
    if (empty($bulletins)) {
        $y1 = gmdate('Y', $startTs); $m1 = gmdate('m', $startTs); $d1 = gmdate('d', $startTs);
        $y2 = gmdate('Y', $nowTs);   $m2 = gmdate('m', $nowTs);   $d2 = gmdate('d', $nowTs);   $h2 = gmdate('H', $nowTs);
        $fbUrl = "https://www.ogimet.com/display_synops2.php?lang=en&lugar={$wmo}&tipo=ALL&ord=REV&nil=NO&fmt=txt"
               . "&ano={$y1}&mes={$m1}&day={$d1}&hora=00&anof={$y2}&mesf={$m2}&dayf={$d2}&horaf={$h2}&minf=59&send=send";
        $fbRaw = ogiCurl($fbUrl, 18);
        if ($fbRaw && preg_match('/<pre[^>]*>([\s\S]*?)<\/pre>/i', $fbRaw, $pm)) {
            $cleanPre = strip_tags($pm[1]);
            foreach (preg_split('/\r?\n/', trim($cleanPre)) as $ln) {
                $t = trim($ln);
                if ($t && $t[0] !== '#' && preg_match('/AAXX|^\d{12}\s/i', $t)) {
                    $bulletins[] = $t;
                }
            }
        }
    }

    $payload = json_encode([
        'status'    => 'success',
        'wmo'       => $wmo,
        'days'      => $days,
        'count'     => count($bulletins),
        'bulletins' => $bulletins,
        'raw_text'  => implode("\n", $bulletins)
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    if (!empty($bulletins)) {
        @file_put_contents($cacheFile, $payload, LOCK_EX);
    }
    echo $payload;
    exit();
}

// ----------------------------------------------------------------------------
// 6. ACTION: INDIA_WMO_MAP (411 Geolocated India WMO SYNOP Telemetry Pins)
// ----------------------------------------------------------------------------
if ($action === 'india_wmo_map') {
    $coordsFile = $cacheDir . '/india_wmo_coords.json';
    if (!$refresh && ($cached = ogiReadCache($coordsFile, 1200))) {
        echo '{"status":"success","stations":' . $cached . '}';
        exit();
    }
    // Trigger fresh scrape using today/latest synoptic hour
    $hUtc = intval(gmdate('H'));
    $hSlot = ($hUtc >= 13) ? '12' : (($hUtc >= 7) ? '06' : (($hUtc >= 4) ? '03' : '00'));
    $ano = gmdate('Y'); $mes = gmdate('m'); $day = gmdate('d');
    $url = "https://www.ogimet.com/cgi-bin/gsynres?lang=en&state=India&osum=no&fmt=html&ord=REV&ano={$ano}&mes={$mes}&day={$day}&hora={$hSlot}&ndays=1&Send=send";
    $rawHtml = ogiCurl($url, 26);
    $wmoToState = @json_decode(@file_get_contents($baseDir . '/data/wmo_to_state.json'), true) ?: [];
    $out = [];
    if ($rawHtml && stripos($rawHtml, 'ind=') !== false) {
        foreach (preg_split('/<tr[^>]*>/i', $rawHtml) as $r) {
            if (strpos($r, 'ind=') === false || stripos($r, '<TH') !== false) continue;
            preg_match_all('/<td[^>]*>[\s\S]*?<\/td>/i', $r, $tdM);
            $tds = $tdM[0] ?? [];
            if (count($tds) < 12) continue;
            if (!preg_match('/ind=(\d+)/i', $tds[0], $wm) || !preg_match('/>([^<>]+)<\/a>/i', $tds[0], $nm)) continue;
            if (!preg_match('/Lat=([0-9\-]+[NS])\s+Lon=([0-9\-]+[EW])/i', $tds[0], $cm)) continue;
            $la = ogiDmsTokenToDec($cm[1]); $lo = ogiDmsTokenToDec($cm[2]);
            if ($la === null || $lo === null) continue;
            $cl = array_map(fn($td) => trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags($td)))), $tds);
            $out[] = ['wmo' => $wm[1], 'name' => trim($nm[1]), 'state' => $wmoToState[$wm[1]] ?? 'India', 'lat' => $la, 'lon' => $lo, 'temp_avg' => $cl[3] ?? '--', 'dewp' => $cl[4] ?? '--', 'wind_dir' => $cl[7] ?? '--', 'wind_kmh' => $cl[8] ?? '--', 'mslp_hpa' => $cl[9] ?? '--', 'rain_mm' => $cl[10] ?? '--', 'vis_km' => $cl[13] ?? '--'];
        }
    }
    if (!empty($out)) @file_put_contents($coordsFile, json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    elseif (file_exists($coordsFile)) $out = @json_decode(@file_get_contents($coordsFile), true) ?: [];
    echo json_encode(['status' => 'success', 'count' => count($out), 'stations' => $out], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

// ----------------------------------------------------------------------------
// 7. ACTION: GLOBAL_SYNOP_NETWORKS (WMO, ShipBuoy NDBC, PWS/AQI, Fires, Radiosondes)
// ----------------------------------------------------------------------------
if ($action === 'global_synop_networks') {
    $types = array_filter(explode(',', strtolower($_GET['types'] ?? 'wmo,buoy')));
    $bboxStr = trim($_GET['bbox'] ?? '4,62,38,100');
    $bp = array_map('floatval', explode(',', $bboxStr));
    if (count($bp) !== 4) $bp = [4.0, 62.0, 38.0, 100.0];
    [$sLat, $wLon, $nLat, $eLon] = $bp;

    $resp = ['status' => 'success'];

    if (in_array('wmo', $types)) {
        $wmoList = [];
        $cFile = $cacheDir . '/india_wmo_coords.json';
        if (file_exists($cFile)) {
            $arr = @json_decode(@file_get_contents($cFile), true) ?: [];
            foreach ($arr as $st) {
                if ($st['lat'] >= $sLat && $st['lat'] <= $nLat && $st['lon'] >= $wLon && $st['lon'] <= $eLon) {
                    $st['kind'] = 'wmo';
                    $wmoList[] = $st;
                }
            }
        }
        // Supplement outside India (or missing regions) with AWC stationinfo WMO/Synop stations
        $sLatQ = max(-85, $sLat); $nLatQ = min(85, $nLat);
        $wLonQ = max(-180, $wLon); $eLonQ = min(180, $eLon);
        if (($nLatQ - $sLatQ) < 40 && ($eLonQ - $wLonQ) < 60) {
            $awcKey = md5("awc_{$sLatQ}_{$wLonQ}_{$nLatQ}_{$eLonQ}");
            $awcCache = "{$cacheDir}/{$awcKey}.json";
            $rawAwc = ogiReadCache($awcCache, 3600) ?: ogiCurl("https://aviationweather.gov/api/data/stationinfo?bbox={$sLatQ},{$wLonQ},{$nLatQ},{$eLonQ}&format=json", 10);
            if ($rawAwc) {
                if (!file_exists($awcCache)) @file_put_contents($awcCache, $rawAwc);
                foreach ((@json_decode($rawAwc, true) ?: []) as $a) {
                    if (!empty($a['wmoId']) && isset($a['lat'], $a['lon'])) {
                        $wmoList[] = ['wmo' => $a['wmoId'], 'icao' => $a['icaoId'] ?? '', 'name' => $a['site'] ?? $a['wmoId'], 'state' => $a['country'] ?? '', 'lat' => round(floatval($a['lat']), 4), 'lon' => round(floatval($a['lon']), 4), 'kind' => 'wmo'];
                    }
                }
            }
        }
        $resp['wmo'] = array_slice($wmoList, 0, 260);
    }

    if (in_array('buoy', $types)) {
        $buoyCache = $cacheDir . '/ndbc_latest_obs.txt';
        $bTxt = ogiReadCache($buoyCache, 900) ?: ogiCurl('https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt', 14, 'https://www.ndbc.noaa.gov/');
        $buoys = [];
        if ($bTxt) {
            if (!file_exists($buoyCache) || (time() - filemtime($buoyCache)) >= 900) @file_put_contents($buoyCache, $bTxt);
            foreach (preg_split('/\r?\n/', $bTxt) as $ln) {
                $ln = trim($ln);
                if (!$ln || $ln[0] === '#') continue;
                $c = preg_split('/\s+/', $ln);
                if (count($c) < 15) continue;
                $la = floatval($c[1]); $lo = floatval($c[2]);
                if ($la >= $sLat && $la <= $nLat && $lo >= $wLon && $lo <= $eLon) {
                    $buoys[] = [
                        'id' => $c[0], 'name' => "Buoy / Ship {$c[0]}", 'kind' => 'buoy',
                        'lat' => $la, 'lon' => $lo,
                        'time_utc' => "{$c[3]}-{$c[4]}-{$c[5]} {$c[6]}:{$c[7]}",
                        'wind_dir' => ($c[8] === 'MM') ? null : intval($c[8]),
                        'wind_kt'  => ($c[9] === 'MM') ? null : round(floatval($c[9]) * 1.94384),
                        'wvht_m'   => ($c[11] === 'MM') ? null : round(floatval($c[11]), 1),
                        'pres_hpa' => ($c[15] === 'MM') ? null : round(floatval($c[15]), 1),
                        'temp_c'   => ($c[17] === 'MM') ? null : round(floatval($c[17]), 1),
                        'sst_c'    => ($c[18] === 'MM') ? null : round(floatval($c[18]), 1)
                    ];
                }
            }
        }
        $resp['buoy'] = array_slice($buoys, 0, 120);
    }

    if (in_array('fires', $types)) {
        $fCache = $cacheDir . '/eonet_fires.json';
        $fRaw = ogiReadCache($fCache, 1800) ?: ogiCurl('https://eonet.gsfc.nasa.gov/api/v3/events?category=wildfires&status=open&limit=100', 12);
        $fires = [];
        if ($fRaw) {
            @file_put_contents($fCache, $fRaw);
            $fd = @json_decode($fRaw, true);
            foreach (($fd['events'] ?? []) as $ev) {
                $g = $ev['geometry'][0] ?? null;
                if ($g && isset($g['coordinates'][0], $g['coordinates'][1])) {
                    $fires[] = ['id' => $ev['id'], 'title' => $ev['title'], 'lat' => floatval($g['coordinates'][1]), 'lon' => floatval($g['coordinates'][0]), 'date' => $g['date'] ?? '', 'kind' => 'fire'];
                }
            }
        }
        $resp['fires'] = $fires;
    }

    if (in_array('pws', $types)) {
        $pws = [];
        $aqiFile = $baseDir . '/data/india_all_cities_aqi.json';
        if (file_exists($aqiFile)) {
            $ac = @json_decode(@file_get_contents($aqiFile), true);
            foreach (($ac['cities'] ?? []) as $ct) {
                $la = floatval($ct['lat']); $lo = floatval($ct['lon']);
                if ($la >= $sLat && $la <= $nLat && $lo >= $wLon && $lo <= $eLon) {
                    $pws[] = ['id' => 'PWS_' . ($ct['id'] ?? $ct['name']), 'name' => $ct['name'], 'state' => $ct['state'] ?? '', 'lat' => $la, 'lon' => $lo, 'pm25' => $ct['base_pm25'] ?? null, 'kind' => 'pws'];
                }
            }
        }
        $resp['pws'] = array_slice($pws, 0, 180);
    }

    echo json_encode($resp, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

echo json_encode(['status' => 'error', 'message' => 'Unknown action']);
