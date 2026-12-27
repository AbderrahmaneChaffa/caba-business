<?php
$data = [
    'name' => 'Test User',
    'email' => 'test@example.com',
    'password' => 'password123',
    'password_confirmation' => 'password123'
];
$json = json_encode($data);
echo "JSON: $json\n";

$ch = curl_init('http://nginx/api/v1/debug/request');
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, $json);
curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json', 'Accept: application/json']);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_TIMEOUT, 5);
curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 3);
curl_setopt($ch, CURLOPT_VERBOSE, true);
curl_setopt($ch, CURLOPT_STDERR, fopen('php://stdout', 'w'));

echo "Executing curl...\n";
$result = curl_exec($ch);
$errno = curl_errno($ch);
$error = curl_error($ch);
$info = curl_getinfo($ch);

echo "Errno: $errno\n";
echo "Error: $error\n";
echo "HTTP Code: " . ($info['http_code'] ?? 'unknown') . "\n";

if ($result === false) {
    echo "cURL Error: $error\n";
} else {
    echo "Result:\n$result\n";
}
curl_close($ch);