<?php
$_GET['action'] = 'image';
$_GET['type'] = '3d';
$_GET['station'] = 'kochi';
require __DIR__ . '/../api/get_radar_3d_isosurface.php';
