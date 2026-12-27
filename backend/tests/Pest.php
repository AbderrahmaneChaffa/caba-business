<?php

use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

uses(TestCase::class)
    // Compteurs de limitation de debit et cache des permissions du test precedent
    ->beforeEach(fn () => Cache::flush())
    ->in('Feature');
