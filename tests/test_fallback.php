<?php
$_GET['action'] = 'image';
$_GET['type'] = '3d';
$_GET['station'] = 'kochi';

// Simulate no python: delete any existing cache in data/cache/radar/koc/
$kocDir = __DIR__ . '/../data/cache/radar/koc';
if (file_exists($kocDir . '/latest_3d.png')) @unlink($kocDir . '/latest_3d.png');
if (file_exists($kocDir . '/latest_3d.html')) @unlink($kocDir . '/latest_3d.html');

ob_start();
include __DIR__ . '/../api/get_radar_3d_isosurface.php';
$out = ob_get_clean();

echo "Length: " . strlen($out) . "\n";
echo "Header or starts with:\n" . substr($out, 0, 150) . "\n";
