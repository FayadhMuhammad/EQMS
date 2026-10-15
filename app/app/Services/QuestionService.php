<?php

namespace App\Services;

use App\Models\Question;
use App\Models\QuestionRevision;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class QuestionService
{
    /**
     * Create a question along with its initial revision in a transaction.
     */
    public function createQuestion(
        array $questionData,
        array $initialRevisionData,
        array $cloIds = [],
        array $topicIds = [],
        array $parts = []
    ): Question {
        if (empty($questionData['course_id']) || empty($questionData['author_id'])) {
            throw new InvalidArgumentException('A question requires a course_id and author_id.');
        }

        if (empty($initialRevisionData['prompt_text'])) {
            throw new InvalidArgumentException('An initial revision requires prompt_text.');
        }

        if (isset($initialRevisionData['default_marks']) && $initialRevisionData['default_marks'] < 0) {
            throw new InvalidArgumentException('Marks cannot be negative.');
        }

        return DB::transaction(function () use ($questionData, $initialRevisionData, $cloIds, $topicIds, $parts) {
            $question = Question::create([
                'course_id' => $questionData['course_id'],
                'author_id' => $questionData['author_id'],
                'status' => $questionData['status'] ?? 'draft',
            ]);

            $revision = QuestionRevision::create([
                'question_id' => $question->id,
                'revision_number' => 1,
                'question_type_id' => $initialRevisionData['question_type_id'] ?? null,
                'prompt_text' => $initialRevisionData['prompt_text'],
                'suggested_answer' => $initialRevisionData['suggested_answer'] ?? null,
                'marking_scheme' => $initialRevisionData['marking_scheme'] ?? null,
                'default_marks' => $initialRevisionData['default_marks'] ?? 0.00,
                'section' => $initialRevisionData['section'] ?? null,
                'question_number' => $initialRevisionData['question_number'] ?? null,
                'difficulty_level' => $initialRevisionData['difficulty_level'] ?? null,
                'created_by' => $initialRevisionData['created_by'] ?? $question->author_id,
                'change_reason' => $initialRevisionData['change_reason'] ?? 'Initial creation',
                'created_at' => now(),
            ]);

            $question->update(['current_revision_id' => $revision->id]);

            if (!empty($cloIds)) {
                $revision->clos()->sync($cloIds);
            }

            if (!empty($topicIds)) {
                $revision->topics()->sync($topicIds);
            }

            $this->replaceParts($revision, $parts);

            return $question->fresh(['currentRevision', 'revisions', 'author', 'course']);
        });
    }

    /**
     * Create a new immutable revision for an existing question without modifying previous revisions.
     */
    public function createRevision(
        Question $question,
        array $revisionData,
        array $cloIds = [],
        array $topicIds = [],
        ?int $courseId = null,
        array $parts = []
    ): QuestionRevision {
        if (empty($revisionData['prompt_text'])) {
            throw new InvalidArgumentException('A revision requires prompt_text.');
        }

        if (empty($revisionData['created_by'])) {
            throw new InvalidArgumentException('A revision requires created_by actor ID.');
        }

        if (isset($revisionData['default_marks']) && $revisionData['default_marks'] < 0) {
            throw new InvalidArgumentException('Marks cannot be negative.');
        }

        return DB::transaction(function () use ($question, $revisionData, $cloIds, $topicIds, $courseId, $parts) {
            if ($courseId !== null && $courseId !== $question->course_id) {
                $question->update(['course_id' => $courseId]);
            }

            $nextRevisionNumber = ($question->revisions()->max('revision_number') ?? 0) + 1;

            $revision = QuestionRevision::create([
                'question_id' => $question->id,
                'revision_number' => $nextRevisionNumber,
                'question_type_id' => $revisionData['question_type_id'] ?? null,
                'prompt_text' => $revisionData['prompt_text'],
                'suggested_answer' => $revisionData['suggested_answer'] ?? null,
                'marking_scheme' => $revisionData['marking_scheme'] ?? null,
                'default_marks' => $revisionData['default_marks'] ?? 0.00,
                'section' => $revisionData['section'] ?? null,
                'question_number' => $revisionData['question_number'] ?? null,
                'difficulty_level' => $revisionData['difficulty_level'] ?? null,
                'created_by' => $revisionData['created_by'],
                'change_reason' => $revisionData['change_reason'] ?? null,
                'created_at' => now(),
            ]);

            $question->update(['current_revision_id' => $revision->id]);

            if (!empty($cloIds)) {
                $revision->clos()->sync($cloIds);
            }

            if (!empty($topicIds)) {
                $revision->topics()->sync($topicIds);
            }

            $this->replaceParts($revision, $parts);

            return $revision;
        });
    }

    private function replaceParts(QuestionRevision $revision, array $parts): void
    {
        foreach (array_values($parts) as $index => $part) {
            $revision->parts()->create([
                'sequence_order' => $index + 1,
                'prompt_text' => $part['prompt_text'],
                'marks' => $part['marks'],
                'suggested_answer' => $part['suggested_answer'] ?? null,
                'answer_space_cm' => $part['answer_space_cm'] ?? null,
            ]);
        }
    }

    /**
     * Retrieve a question with its historical revisions and associations.
     */
    public function getQuestionWithRevisions(int $questionId): ?Question
    {
        return Question::with(['revisions.clos', 'revisions.topics', 'currentRevision', 'author', 'course'])
            ->find($questionId);
    }
}
