<?php

return [
    // Full path with forward slashes, e.g. C:/Users/YOU/AppData/Local/Programs/MiKTeX/miktex/bin/x64/pdflatex.exe
    'pdflatex_bin' => env('PDFLATEX_BIN'),

    // Seconds per pdflatex pass. Keep 120+ until MiKTeX has downloaded every package, then lower to 30.
    'pdf_timeout' => (int) env('EQMS_PDF_TIMEOUT', 60),
];