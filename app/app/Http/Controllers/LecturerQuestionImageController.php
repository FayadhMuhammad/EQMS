<?php

namespace App\Http\Controllers;

use App\Models\Question;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LecturerQuestionImageController extends Controller
{
    public function show(Request $request, int $question, string $filename): StreamedResponse
    {
        abort_unless(preg_match('/\A[a-f0-9]{32}\.(?:jpe?g|png|webp)\z/', $filename), 404);

        Question::query()
            ->readableBy($request->user())
            ->whereKey($question)
            ->findOrFail($question);
        $path = "question-images/{$question}/{$filename}";
        abort_unless(Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
