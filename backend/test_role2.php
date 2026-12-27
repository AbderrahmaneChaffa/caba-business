<?php
require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make('Illuminate\Contracts\Console\Kernel')->bootstrap();

// Enable query log
\Illuminate\Support\Facades\DB::enableQueryLog();

$role = \App\Models\Role::query()->where('name', 'owner')->whereNull('workspace_id')->first();
var_dump($role ? $role->id : 'null');

$queries = \Illuminate\Support\Facades\DB::getQueryLog();
foreach ($queries as $query) {
    echo "SQL: " . $query['query'] . "\n";
    echo "Bindings: " . json_encode($query['bindings']) . "\n";
    echo "Time: " . $query['time'] . "\n";
}