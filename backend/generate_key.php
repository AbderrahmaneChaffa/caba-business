<?php
require '/var/www/html/vendor/autoload.php';

$key = base64_encode(random_bytes(32));
echo "APP_KEY=base64:{$key}\n";