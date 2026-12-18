<?php
// ============================================================
// fetch_lightning.php — IMD Lightning Data Relay
// Uses phpseclib (pure PHP SFTP) — no server extensions needed
// Bulletproofed: ob_start + try-catch — always returns valid JSON
// ============================================================

ob_start();
error_reporting(0);
ini_set('display_errors', '0');

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Cache-Control: no-store');

$sftp_host  = "sftp.nwp.imd.gov.in";
$sftp_user  = "imd_lightning";
$sftp_pass  = "Thund#r@2025";
$sftp_dir   = "/Pool_A/SFTP/UserHome/imd_lightning";
$cache_file = "data/live_lightning.json";
$cache_ttl  = 60; // serve cache if younger than 60s

// ── Helper: Demo fallback (shown only when ALL methods fail) ──
function makeDemoFallback($reason) {
    $now  = time();
    $demo = [];
    // Balanced distribution: 15 Red (<30m), 15 Yellow (30-60m), 15 Green (60-90m)
    for ($i = 0; $i < 45; $i++) {
        if ($i < 15) {
            $age_s = mt_rand(60, 1740); // 1-29 min (Red)
        } elseif ($i < 30) {
            $age_s = mt_rand(1800, 3540); // 30-59 min (Yellow)
        } else {
            $age_s = mt_rand(3600, 5340); // 60-89 min (Green)
        }
        $isBihar = ($i % 3 !== 0);
        $demo[] = [
            "timestamp" => date('c', $now - $age_s),
            "lat"       => $isBihar ? (24.5 + (mt_rand() / mt_getrandmax()) * 3.0) : (18.0 + (mt_rand() / mt_getrandmax()) * 12.0),
            "lng"       => $isBihar ? (83.5 + (mt_rand() / mt_getrandmax()) * 4.5) : (74.0 + (mt_rand() / mt_getrandmax()) * 15.0),
            "is_mock"   => true
        ];
    }
    usort($demo, fn($a, $b) => strcmp($b['timestamp'], $a['timestamp']));
    return [
        "updated_at" => date('c'),
        "status"     => "demo_fallback",
        "error"      => $reason,
        "strokes"    => $demo
    ];
}

// ── Helper: Parse a single IMD .txt line ─────────────────────
function parseImdLine($line) {
    $parts = explode(",", trim($line));
    if (count($parts) < 4) return null;

    $ts_raw = trim($parts[1]);
    $ts_str = substr($ts_raw, 0, 15); // "20260723T100847"
    $dt = DateTime::createFromFormat("Ymd\\THis", $ts_str, new DateTimeZone('UTC'));
    if (!$dt) return null;

    $dt->modify('+5 hours 30 minutes'); // UTC → IST

    $lat = floatval($parts[2]);
    $lng = floatval($parts[3]);

    // Filter: wider India region (Bihar + all India)
    if ($lat < 6.0 || $lat > 38.0 || $lng < 68.0 || $lng > 98.0) return null;

    return [
        "timestamp" => $dt->format('c'),
        "lat"       => $lat,
        "lng"       => $lng
    ];
}

// ── Dummy ssh2 stubs for IDE compat ──────────────────────────
if (!function_exists('ssh2_connect')) {
    function ssh2_connect($h, $p) { return false; }
    function ssh2_auth_password($s, $u, $pw) { return false; }
    function ssh2_sftp($s) { return false; }
    function ssh2_sftp_stat($sf, $path) { return []; }
}

try {
    // Ensure data dir exists
    if (!is_dir('data')) @mkdir('data', 0755, true);

    // ── STEP 1: Serve fresh cache ─────────────────────────────
    if (file_exists($cache_file) && (time() - filemtime($cache_file) < $cache_ttl)) {
        $raw = file_get_contents($cache_file);
        if ($raw && @json_decode($raw, true)) {
            ob_end_clean();
            echo $raw;
            exit;
        }
    }

    $strokes = [];
    $method  = 'none';

    // ── STEP 2: phpseclib SFTP (PRIMARY — Pure PHP, no ext needed) ──
    $vendor = __DIR__ . '/vendor/autoload.php';
    if (file_exists($vendor)) {
        require_once $vendor;
        if (class_exists('phpseclib3\Net\SFTP')) {
            $sftp_obj = new \phpseclib3\Net\SFTP($sftp_host, 22, 15);
            if ($sftp_obj->login($sftp_user, $sftp_pass)) {
                $files = $sftp_obj->rawlist($sftp_dir);
                if ($files && is_array($files)) {
                    // Sort by mtime descending, keep last 180 files
                    $txt_files = [];
                    foreach ($files as $name => $attr) {
                        if (substr($name, -4) === '.txt') {
                            $txt_files[] = ['name' => $name, 'mtime' => $attr['mtime'] ?? 0];
                        }
                    }
                    usort($txt_files, fn($a, $b) => $b['mtime'] - $a['mtime']);
                    foreach (array_slice($txt_files, 0, 180) as $fd) {
                        $content = $sftp_obj->get("{$sftp_dir}/{$fd['name']}");
                        if (!$content) continue;
                        foreach (explode("\n", $content) as $line) {
                            $s = parseImdLine($line);
                            if ($s) $strokes[] = $s;
                        }
                    }
                    $method = 'phpseclib_sftp';
                }
            }
        }
    }

    // ── STEP 3: PHP ssh2 extension (if installed) ─────────────
    if (empty($strokes) && $method === 'none' && extension_loaded('ssh2')) {
        $conn = @ssh2_connect($sftp_host, 22);
        if ($conn && @ssh2_auth_password($conn, $sftp_user, $sftp_pass)) {
            $sftp_res = @ssh2_sftp($conn);
            if ($sftp_res) {
                $dir_uri   = "ssh2.sftp://" . intval($sftp_res) . $sftp_dir;
                $txt_files = [];
                if ($dh = @opendir($dir_uri)) {
                    while (($file = readdir($dh)) !== false) {
                        if (substr($file, -4) === '.txt') {
                            $stat = @ssh2_sftp_stat($sftp_res, "$sftp_dir/$file");
                            $txt_files[] = ['name' => $file, 'mtime' => $stat['mtime'] ?? 0];
                        }
                    }
                    @closedir($dh);
                }
                usort($txt_files, fn($a, $b) => $b['mtime'] - $a['mtime']);
                foreach (array_slice($txt_files, 0, 180) as $fd) {
                    $content = @file_get_contents("$dir_uri/{$fd['name']}");
                    if (!$content) continue;
                    foreach (explode("\n", $content) as $line) {
                        $s = parseImdLine($line);
                        if ($s) $strokes[] = $s;
                    }
                }
                $method = 'ssh2';
            }
        }
    }

    // ── STEP 4: cURL SFTP (fallback) ──────────────────────────
    if (empty($strokes) && $method === 'none' && function_exists('curl_init')) {
        $ch = @curl_init();
        if ($ch) {
            curl_setopt_array($ch, [
                CURLOPT_URL            => "sftp://{$sftp_host}:22{$sftp_dir}/",
                CURLOPT_USERPWD        => "{$sftp_user}:{$sftp_pass}",
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_DIRLISTONLY    => true,
                CURLOPT_TIMEOUT        => 15,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_SSL_VERIFYPEER => false,
                CURLOPT_SSL_VERIFYHOST => false,
            ]);
            $dir_list = @curl_exec($ch);
            if ($dir_list && !curl_errno($ch)) {
                $txt_files = array_filter(
                    array_map('trim', explode("\n", trim($dir_list))),
                    fn($f) => substr($f, -4) === '.txt'
                );
                rsort($txt_files);
                foreach (array_slice(array_values($txt_files), 0, 50) as $file) {
                    curl_setopt($ch, CURLOPT_URL, "sftp://{$sftp_host}:22{$sftp_dir}/{$file}");
                    curl_setopt($ch, CURLOPT_DIRLISTONLY, false);
                    $content = @curl_exec($ch);
                    if ($content && !curl_errno($ch)) {
                        foreach (explode("\n", $content) as $line) {
                            $s = parseImdLine($line);
                            if ($s) $strokes[] = $s;
                        }
                    }
                }
                if (!empty($strokes)) $method = 'curl_sftp';
            }
            unset($ch);
        }
    }

    // ── STEP 5: Sort and check freshness ──────────────────────
    if (!empty($strokes)) {
        usort($strokes, fn($a, $b) => strcmp($b['timestamp'], $a['timestamp']));
        $newest_age = time() - strtotime($strokes[0]['timestamp']);
        if ($newest_age > 7200) {
            // IMD server itself has stale data (>2 hours old)
            $strokes = [];
            $method  = 'stale';
        }
    }

    // ── STEP 6: Build final output ────────────────────────────
    if (!empty($strokes)) {
        $output = [
            "updated_at" => date('c'),
            "status"     => "real_data",
            "source"     => $method,
            "strokes"    => $strokes
        ];
    } else {
        // Try fresh ILDN cache or live_lightning.json (< 15 min)
        if (file_exists('data/live_lightning_ildn.json')) {
            $raw_ildn = @file_get_contents('data/live_lightning_ildn.json');
            $cached_ildn = @json_decode($raw_ildn, true);
            if ($cached_ildn && !empty($cached_ildn['strokes'])) {
                ob_end_clean();
                echo $raw_ildn;
                exit;
            }
        }
        if (file_exists($cache_file) && (time() - filemtime($cache_file) < 900)) {
            $raw = file_get_contents($cache_file);
            $cached = @json_decode($raw, true);
            if ($cached && isset($cached['strokes']) && count($cached['strokes']) > 0
                && ($cached['status'] ?? '') === 'real_data') {
                ob_end_clean();
                echo $raw;
                exit;
            }
        }

        $phpseclib_exists = file_exists(__DIR__ . '/vendor/autoload.php');
        if (!$phpseclib_exists) {
            $reason = "SETUP REQUIRED: Please run 'composer install' via SSH. See README.";
        } elseif ($method === 'stale') {
            $reason = "IMD server data is older than 2 hours. No live strokes available right now.";
        } else {
            $reason = "SFTP login failed. Check credentials or IMD server status.";
        }

        $output = makeDemoFallback($reason);
    }

    // ── STEP 7: Save cache + output ───────────────────────────
    $json = json_encode($output);
    @file_put_contents($cache_file, $json);

    ob_end_clean();
    echo $json;

} catch (Throwable $e) {
    ob_end_clean();
    echo json_encode(makeDemoFallback("PHP Error: " . $e->getMessage()));
}
?>
