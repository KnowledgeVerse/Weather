<?php
/**
 * ============================================================================
 * api/get_district_warnings.php — Real-Time IMD NOVA Official District Warnings
 * ============================================================================
 * Fetches live 3-hour Nowcast District Warnings directly from IMD NOVA
 * (https://nova.imd.gov.in/api/warnings/district-map/), matching
 * https://nova.imd.gov.in/nova/tracking/ 1:1.
 * Falls back to IMD Mausam (districtWiseWarning.php) if NOVA is unreachable.
 *
 * Levels:
 *   - green:  No Warning       (#22c55e)
 *   - yellow: Watch            (#eab308) — Be Updated
 *   - orange: Alert            (#f97316) — Be Prepared
 *   - red:    Warning          (#ef4444) — Take Action
 * ============================================================================
 */

if (!ob_start('ob_gzhandler')) {
    ob_start();
}
error_reporting(0);
ini_set('display_errors', '0');

header('Content-Type: application/json; charset=UTF-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: Sat, 26 Jul 1997 05:00:00 GMT');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(200);
    exit();
}

$baseDir   = dirname(__DIR__);
$dataDir   = $baseDir . '/data';
$cacheDir  = $dataDir . '/cache';
if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0755, true);
}
$cacheFile   = $cacheDir . '/district_warnings_cache.json';
$sessionFile = $dataDir . '/nova_session.json';

$novaUser = 'IMDNowcast';
$novaPass = 'IMdN)wCAst@!@#';

// Return fresh cache only if updated in last 5 minutes (300 seconds) and already from imd_nova_live
$forceRefresh = isset($_GET['refresh']) && $_GET['refresh'] === '1';
if (!$forceRefresh && file_exists($cacheFile) && (time() - filemtime($cacheFile) < 300)) {
    $cachedData = @file_get_contents($cacheFile);
    if ($cachedData && strlen($cachedData) > 500 && strpos($cachedData, 'imd_nova_live') !== false) {
        header('X-Cache-Status: HIT');
        echo $cachedData;
        exit();
    }
}

function getNovaSessionForWarnings(string $sessionFile, string $novaUser, string $novaPass, bool $force = false): ?array {
    if (!$force && file_exists($sessionFile)) {
        $sess = @json_decode(@file_get_contents($sessionFile), true);
        if ($sess && !empty($sess['sessionid']) && !empty($sess['csrftoken']) && (time() - ($sess['time'] ?? 0)) < 43200) {
            return $sess;
        }
    }

    $ch = curl_init('https://nova.imd.gov.in/login/');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER         => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_TIMEOUT        => 10,
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    ]);
    $res = curl_exec($ch);
    $hSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    $header = substr((string)$res, 0, $hSize);
    $body   = substr((string)$res, $hSize);
    unset($ch);

    if (empty($res)) return null;

    preg_match('/Set-Cookie:\s*csrftoken=([^;]+)/', $header, $cm);
    $csrfCookie = $cm[1] ?? '';
    preg_match('/name=["\']csrfmiddlewaretoken["\']\s+value=["\']([^"\']+)["\']/', $body, $bm);
    $csrfForm = $bm[1] ?? $csrfCookie;
    if (empty($csrfCookie) && empty($csrfForm)) return null;

    $ch2 = curl_init('https://nova.imd.gov.in/login/');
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
            'Referer: https://nova.imd.gov.in/login/',
            'Origin: https://nova.imd.gov.in',
            'X-CSRFToken: ' . $csrfCookie,
            'Cookie: csrftoken=' . $csrfCookie,
            'Content-Type: application/x-www-form-urlencoded'
        ],
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_TIMEOUT        => 10,
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    ]);
    $res2 = curl_exec($ch2);
    $h2Size = curl_getinfo($ch2, CURLINFO_HEADER_SIZE);
    $h2 = substr((string)$res2, 0, $h2Size);
    unset($ch2);

    preg_match('/Set-Cookie:\s*sessionid=([^;]+)/', $h2, $sm);
    $sessionid = $sm[1] ?? '';
    preg_match('/Set-Cookie:\s*csrftoken=([^;]+)/', $h2, $cm2);
    if (!empty($cm2[1])) {
        $csrfCookie = $cm2[1];
    }

    if ($sessionid) {
        $data = ['sessionid' => $sessionid, 'csrftoken' => $csrfCookie, 'time' => time()];
        @file_put_contents($sessionFile, json_encode($data, JSON_PRETTY_PRINT));
        return $data;
    }
    return null;
}

function fetchNovaDistrictWarnings(string $sessionFile, string $novaUser, string $novaPass, bool $retry = true): ?array {
    $sess = getNovaSessionForWarnings($sessionFile, $novaUser, $novaPass);
    $headers = [
        'Referer: https://nova.imd.gov.in/nova/tracking/',
        'Accept: application/json, text/plain, */*',
        'X-Requested-With: XMLHttpRequest',
        'Cache-Control: no-cache'
    ];
    if ($sess) {
        $headers[] = 'Cookie: sessionid=' . $sess['sessionid'] . '; csrftoken=' . $sess['csrftoken'];
    }

    $ch = curl_init('https://nova.imd.gov.in/api/warnings/district-map/');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_HTTPHEADER     => $headers,
        CURLOPT_ENCODING       => '',
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT        => 20,
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    ]);
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);

    if (($code === 401 || $code === 403 || $code === 302 || empty($res) || strpos((string)$res, '<!DOCTYPE html>') !== false) && $retry) {
        getNovaSessionForWarnings($sessionFile, $novaUser, $novaPass, true);
        return fetchNovaDistrictWarnings($sessionFile, $novaUser, $novaPass, false);
    }

    if ($code === 200 && !empty($res)) {
        $parsed = @json_decode($res, true);
        if ($parsed && !empty($parsed['features'])) {
            return $parsed;
        }
    }
    return null;
}

// 1. Primary Source: IMD NOVA Live Nowcast District Warnings (/api/warnings/district-map/)
$novaData = fetchNovaDistrictWarnings($sessionFile, $novaUser, $novaPass);
if ($novaData && !empty($novaData['features'])) {
    $summary = ['green' => 0, 'yellow' => 0, 'orange' => 0, 'red' => 0];
    $districts = [];

    foreach ($novaData['features'] as $idx => $feat) {
        $p = $feat['properties'] ?? [];
        $name = strtoupper(trim((string)($p['district'] ?? '')));
        if ($name === '') continue;

        $sevRaw = strtolower(trim((string)($p['severity'] ?? 'green')));
        $level = in_array($sevRaw, ['green', 'yellow', 'orange', 'red'], true) ? $sevRaw : 'green';
        $summary[$level]++;

        $msg    = trim((string)($p['message'] ?? 'No weather warning indicated.'));
        $impact = trim((string)($p['impact'] ?? ''));
        $action = trim((string)($p['action'] ?? ''));
        $issue  = trim((string)($p['issue_time'] ?? ''));
        $valid  = trim((string)($p['valid_until'] ?? ''));
        $state  = trim((string)($p['state'] ?? ''));

        $descLines = ["{$name}" . ($state !== '' ? " ({$state})" : '')];
        if ($msg !== '') $descLines[] = $msg;
        if ($impact !== '') $descLines[] = "Impact: {$impact}";
        if ($action !== '') $descLines[] = "Action: {$action}";
        if ($issue !== '' || $valid !== '') {
            $descLines[] = "Valid: {$issue} to {$valid}";
        }

        $districts[$name] = [
            'id'          => (string)($idx + 1),
            'state'       => $state,
            'level'       => $level,
            'raw_color'   => (string)($p['fill_colour'] ?? '#008000'),
            'issue_time'  => $issue,
            'valid_until' => $valid,
            'status'      => (string)($p['status'] ?? ''),
            'description' => implode("\n", $descLines)
        ];
    }

    if (!empty($districts)) {
        $payload = [
            'status'          => 'success',
            'source'          => 'imd_nova_live',
            'fetched_at'      => $novaData['fetched_at'] ?? gmdate('Y-m-d\TH:i:s\Z'),
            'total_districts' => count($districts),
            'summary'         => $summary,
            'districts'       => $districts
        ];
        $jsonStr = json_encode($payload);
        @file_put_contents($cacheFile, $jsonStr);
        header('X-Cache-Status: NOVA-LIVE');
        echo $jsonStr;
        exit();
    }
}

// 2. Secondary Fallback: IMD Mausam District-Wise Warning Bulletin
$url = 'https://mausam.imd.gov.in/responsive/districtWiseWarning.php';
$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_SSL_VERIFYPEER => false,
    CURLOPT_SSL_VERIFYHOST => false,
    CURLOPT_IPRESOLVE      => CURL_IPRESOLVE_V4,
    CURLOPT_CONNECTTIMEOUT => 8,
    CURLOPT_TIMEOUT        => 20,
    CURLOPT_HTTPHEADER     => ['Cache-Control: no-cache', 'Pragma: no-cache'],
    CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
]);

$html = curl_exec($ch);
$code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
unset($ch);

if ($code === 200 && !empty($html) && strlen($html) > 5000) {
    $pattern = '/\{\s*"title"\s*:\s*"([^"]+)"\s*,\s*"id"\s*:\s*"([^"]+)"\s*,\s*"color"\s*:\s*"([^"]+)"\s*,\s*"balloonText"\s*:\s*"([^"]+)"\s*\}/';
    preg_match_all($pattern, $html, $matches, PREG_SET_ORDER);

    if (!empty($matches)) {
        $colorMap = [
            '#7CFC00' => 'green',
            '#FFFF00' => 'yellow',
            '#FFA500' => 'orange',
            '#FF0000' => 'red'
        ];

        $summary = ['green' => 0, 'yellow' => 0, 'orange' => 0, 'red' => 0];
        $districts = [];

        foreach ($matches as $m) {
            $name = strtoupper(trim($m[1]));
            $did  = trim($m[2]);
            $rawCol = strtoupper(trim($m[3]));
            $rawText = trim($m[4]);

            $level = $colorMap[$rawCol] ?? 'green';
            if (isset($summary[$level])) {
                $summary[$level]++;
            }

            $cleanText = strip_tags(str_replace(['<BR>', '<br>', '</br>', '<p>', '</p>'], "\n", $rawText));
            $cleanText = trim(preg_replace('/[ \t]+/', ' ', $cleanText));

            $districts[$name] = [
                'id'          => $did,
                'level'       => $level,
                'raw_color'   => $rawCol,
                'description' => $cleanText
            ];
        }

        $payload = [
            'status'          => 'success',
            'source'          => 'imd_mausam_live',
            'fetched_at'      => gmdate('Y-m-d\TH:i:s\Z'),
            'total_districts' => count($districts),
            'summary'         => $summary,
            'districts'       => $districts
        ];

        $jsonStr = json_encode($payload);
        @file_put_contents($cacheFile, $jsonStr);
        header('X-Cache-Status: MAUSAM-FALLBACK');
        echo $jsonStr;
        exit();
    }
}

// 3. Last-resort cache fallback
if (file_exists($cacheFile)) {
    header('X-Cache-Status: STALE-FALLBACK');
    echo file_get_contents($cacheFile);
    exit();
}

http_response_code(502);
echo json_encode([
    'status'  => 'error',
    'message' => 'Failed to retrieve live district warnings from IMD NOVA & Mausam portals'
]);
exit();
