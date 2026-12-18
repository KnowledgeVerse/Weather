<?php
$sess = @json_decode(@file_get_contents(__DIR__ . '/../data/nova_session.json'), true);
$cookie = "Cookie: sessionid={$sess['sessionid']}; csrftoken={$sess['csrftoken']}";
$url = "https://nova.imd.gov.in/LTCFTN/staticfiles/dashboard-react/dashboard-v20261123-performance-v142-657fa61d.js";
$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER=>true, CURLOPT_SSL_VERIFYPEER=>false,
    CURLOPT_HTTPHEADER=>[$cookie, "Referer: https://nova.imd.gov.in/nova/tracking/"],
    CURLOPT_USERAGENT=>"Mozilla/5.0",
    CURLOPT_ENCODING=>""
]);
$js = curl_exec($ch);
echo "JS length: " . strlen($js) . "\n";
preg_match_all('/[\"\'](\/api\/[a-zA-Z0-9_\-\/]+)[\"\']/', $js, $m);
$apis = array_unique($m[1]);
sort($apis);
echo "API endpoints:\n";
foreach ($apis as $a) echo "  $a\n";

// Also search for warning-related URLs or strings
preg_match_all('/[\"\'](https?:\/\/[^\"\']*warning[^\"\']*|\/[^\"\']*warning[^\"\']*)[\"\']/i', $js, $wm);
echo "\nWarning URLs:\n";
foreach (array_unique($wm[1]) as $w) echo "  $w\n";

// Save to scratch for analysis
@file_put_contents(__DIR__ . '/../scratch/nova_bundle.js', $js);
