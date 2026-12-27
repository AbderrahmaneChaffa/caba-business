<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
    <meta name="csrf-token" content="{{ csrf_token() }}">

    <title>{{ config('app.name', 'Caba Business') }}</title>

    <!-- Favicon -->
    <link rel="icon" type="image/svg+xml" href="{{ asset('favicon.svg') }}">

    <!-- Preconnect for performance -->
    <link rel="preconnect" href="{{ config('app.url') }}">
    <link rel="dns-prefetch" href="{{ config('app.url') }}">

    <!-- PWA Manifest -->
    <link rel="manifest" href="{{ asset('manifest.json') }}">
    <meta name="theme-color" content="#ff2d20">

    <!-- Styles - Load pre-built frontend assets -->
    <link rel="stylesheet" href="{{ asset('frontend/assets/index.css') }}">
</head>
<body>
    <div id="app"></div>

    <!-- Scripts - Load pre-built frontend assets -->
    <script type="module" src="{{ asset('frontend/assets/index.js') }}"></script>
</body>
</html>