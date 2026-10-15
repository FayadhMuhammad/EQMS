<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta http-equiv="refresh" content="0;url={{ rtrim(config('app.url'), '/') }}">
        <title>EQMS</title>
        @inertiaHead
    </head>
    <body>
        <p>EQMS is now available in the Next.js application.</p>
        <p><a href="{{ rtrim(config('app.url'), '/') }}">Continue to EQMS</a></p>
        @inertia
    </body>
</html>
