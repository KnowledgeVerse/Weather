<?php
$_GET['action'] = 'image';
$_GET['type'] = '3d';
$_GET['station'] = 'kochi';

ob_start();
include __DIR__ . '/../api/get_radar_3d_isosurface.php';
$out = ob_get_clean();

echo "Output length: " . strlen($out) . " bytes\n";
echo "First 200 chars:\n" . substr($out, 0, 200) . "\n";
