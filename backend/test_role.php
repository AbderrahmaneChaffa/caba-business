<?php
require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make('Illuminate\Contracts\Console\Kernel')->bootstrap();

$role = \App\Models\Role::query()->where('name', 'owner')->whereNull('workspace_id')->first();
var_dump($role ? $role->id : 'null');