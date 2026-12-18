<?php
$_GET['action'] = 'image';
$_GET['type'] = '3d';
$_GET['station'] = 'kochi';

// Mock function to check if output is valid SVG or image
ob_start();
include __DIR__ . '/../api/get_radar_3d_isosurface.php';
$output = ob_get_clean();

echo "Length: " . strlen($output) . " bytes\n";
echo "First 100 bytes:\n" . substr($output, 0, 100) . "\n";
echo "Last 100 bytes:\n" . substr($output, -100) . "\n";
