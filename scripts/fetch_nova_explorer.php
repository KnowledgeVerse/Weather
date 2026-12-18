<?php
$sess = @json_decode(@file_get_contents(__DIR__ . '/../data/nova_session.json'), true);
$cookie = "Cookie: sessionid={$sess['sessionid']}; csrftoken={$sess['csrftoken']}";
$url = "https://nova.imd.gov.in/LTCFTN/staticfiles/dashboard-react/chunk-areaExplorer-1224a952.js";
$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER=>true, CURLOPT_SSL_VERIFYPEER=>false,
    CURLOPT_HTTPHEADER=>[$cookie, "Referer: https://nova.imd.gov.in/nova/tracking/"],
    CURLOPT_USERAGENT=>"Mozilla/5.0",
    CURLOPT_ENCODING=>""
]);
$res = curl_exec($ch);
echo "areaExplorer length: " . strlen($res) . "\n";
@file_put_contents(__DIR__ . "/../scratch/nova_areaExplorer.js", $res);
