<?php

// Lets the JavaScript frontend (a different port in development) call this API with cookies.
return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    // Comma-separated list in .env, for example CORS_ALLOWED_ORIGINS=http://localhost:5173
    'allowed_origins' => array_values(array_filter(array_map('trim', explode(
        ',',
        env('CORS_ALLOWED_ORIGINS', 'http://localhost:5173,http://localhost:3000')
    )))),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    // Required so the browser is allowed to send and receive the login cookie.
    'supports_credentials' => true,
];
