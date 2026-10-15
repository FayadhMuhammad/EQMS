<?php

namespace App\Services;

use App\Models\QuestionRevision;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class PaperQuestionMetrics
{
    public function calculate(QuestionRevision $revision): array
    {
        $parts = collect();
        $partCount = 0;

        if (Schema::hasTable('question_parts')) {
            $columns = Schema::getColumnListing('question_parts');
            if (in_array('question_revision_id', $columns, true) && in_array('marks', $columns, true)) {
                $parts = DB::table('question_parts')
                    ->where('question_revision_id', $revision->id)
                    ->orderBy('sequence_order')
                    ->get();
                $partCount = $parts->count();
            }
        }

        $marks = self::marksFor(
            $parts->pluck('marks')->all(),
            (float) $revision->default_marks,
        );
        $answerSpaceCm = Schema::hasColumn('question_revisions', 'answer_space_cm')
            ? $revision->getAttribute('answer_space_cm')
            : null;

        return [
            'marks' => $marks,
            'partCount' => $partCount,
            'partMarks' => $parts->pluck('marks')->map(fn ($mark): float => (float) $mark)->values()->all(),
            'parts' => $parts->map(fn (object $part): array => [
                'sequenceOrder' => (int) $part->sequence_order,
                'promptText' => (string) $part->prompt_text,
                'marks' => (float) $part->marks,
                'suggestedAnswer' => $part->suggested_answer,
                'answerSpaceCm' => $part->answer_space_cm === null ? null : (float) $part->answer_space_cm,
            ])->values()->all(),
            'answerSpaceCm' => $answerSpaceCm === null ? null : (float) $answerSpaceCm,
        ];
    }

    /**
     * @param  array<int, int|float|string>  $partMarks
     */
    public static function marksFor(array $partMarks, float $defaultMarks): float
    {
        return $partMarks === []
            ? $defaultMarks
            : round(array_sum(array_map('floatval', $partMarks)), 2);
    }
}
