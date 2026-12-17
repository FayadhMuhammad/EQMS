<?php

namespace App\Services;

use App\Models\LecturerAssignment;
use App\Models\ReviewCase;
use App\Models\User;

class WorkspaceNotificationFeed
{
    private const ITEM_LIMIT = 6;

    /**
     * @return array{count: int, items: list<array<string, bool|string>>}
     */
    public function forUser(?User $user): array
    {
        if (! $user) {
            return $this->feed(0, []);
        }

        $user->loadMissing('roles');

        if ($user->isAdmin()) {
            return $this->forAdmin();
        }

        if ($user->isModerator()) {
            return $this->forModerator();
        }

        if ($user->isLecturer()) {
            return $this->forLecturer($user);
        }

        return $this->feed(0, []);
    }

    /**
     * @return array{count: int, items: list<array<string, bool|string>>}
     */
    private function forAdmin(): array
    {
        $pendingModerators = User::query()
            ->where('status', 'pending_activation')
            ->whereHas('roles', fn ($query) => $query->where('name', 'moderator'));
        $count = (clone $pendingModerators)->count();
        $items = (clone $pendingModerators)
            ->oldest()
            ->limit(self::ITEM_LIMIT)
            ->get(['id', 'name'])
            ->map(fn (User $moderator): array => [
                'id' => 'moderator-'.$moderator->id,
                'type' => 'approval',
                'title' => 'Moderator approval needed',
                'description' => $moderator->name,
                'href' => '/admin/dashboard',
            ])
            ->all();

        return $this->feed($count, $items);
    }

    /**
     * @return array{count: int, items: list<array<string, bool|string>>}
     */
    private function forModerator(): array
    {
        $questionCases = ReviewCase::query()
            ->where('case_type', 'question_revision')
            ->whereIn('status', ['pending', 'in_review'])
            ->whereHas('targetQuestionRevision.question', fn ($query) => $query->where('status', '!=', 'deleted'));
        $paperCases = ReviewCase::query()
            ->where('case_type', 'examination_revision')
            ->whereIn('status', ['pending', 'in_review'])
            ->whereHas('targetExaminationRevision.examination');
        $count = (clone $questionCases)->count() + (clone $paperCases)->count();

        $questionItems = (clone $questionCases)
            ->with(['targetQuestionRevision.question.course', 'targetQuestionRevision.question.author'])
            ->oldest()
            ->limit(self::ITEM_LIMIT)
            ->get()
            ->map(function (ReviewCase $case): array {
                $question = $case->targetQuestionRevision?->question;
                $courseCode = $question?->course?->code ?? $question?->course?->course_code;

                return [
                    'id' => 'question-review-'.$case->id,
                    'type' => 'review',
                    'title' => 'Question awaiting review',
                    'description' => implode(' · ', array_filter([
                        $courseCode,
                        $question?->author?->name,
                    ])),
                    'href' => '/moderator/dashboard',
                    'sortAt' => $case->created_at?->timestamp ?? 0,
                ];
            });
        $paperItems = (clone $paperCases)
            ->with(['targetExaminationRevision.examination.course', 'targetExaminationRevision.examination.creator'])
            ->oldest()
            ->limit(self::ITEM_LIMIT)
            ->get()
            ->map(function (ReviewCase $case): array {
                $examination = $case->targetExaminationRevision?->examination;
                $courseCode = $examination?->course?->code ?? $examination?->course?->course_code;

                return [
                    'id' => 'paper-review-'.$case->id,
                    'type' => 'review',
                    'title' => 'Exam paper awaiting review',
                    'description' => implode(' · ', array_filter([
                        $examination?->title,
                        $courseCode,
                    ])),
                    'href' => '/moderator/paper-reviews',
                    'sortAt' => $case->created_at?->timestamp ?? 0,
                ];
            });
        $items = $questionItems
            ->concat($paperItems)
            ->sortBy('sortAt')
            ->take(self::ITEM_LIMIT)
            ->map(function (array $item): array {
                unset($item['sortAt']);

                return $item;
            })
            ->values()
            ->all();

        return $this->feed($count, $items);
    }

    /**
     * @return array{count: int, items: list<array<string, bool|string>>}
     */
    private function forLecturer(User $user): array
    {
        $dueSoon = LecturerAssignment::query()
            ->where('lecturer_id', $user->id)
            ->whereIn('status', ['assigned', 'in_progress', 'revision_requested'])
            ->whereNotNull('due_at')
            ->whereDate('due_at', '<=', today()->addDays(7)->toDateString());
        $count = (clone $dueSoon)->count();
        $items = (clone $dueSoon)
            ->with('course')
            ->orderBy('due_at')
            ->limit(self::ITEM_LIMIT)
            ->get()
            ->map(function (LecturerAssignment $assignment): array {
                $overdue = $assignment->due_at->lt(today());
                $courseCode = $assignment->course?->code ?? $assignment->course?->course_code;

                return [
                    'id' => 'assignment-'.$assignment->id,
                    'type' => 'deadline',
                    'title' => $assignment->title ?: 'Assignment deadline',
                    'description' => implode(' · ', array_filter([
                        $overdue ? 'Overdue' : 'Due '.$assignment->due_at->format('M j'),
                        $courseCode,
                    ])),
                    'href' => '/lecturer/dashboard#assignments',
                    'overdue' => $overdue,
                ];
            })
            ->all();

        return $this->feed($count, $items);
    }

    /**
     * @param  list<array<string, bool|string>>  $items
     * @return array{count: int, items: list<array<string, bool|string>>}
     */
    private function feed(int $count, array $items): array
    {
        return [
            'count' => $count,
            'items' => $items,
        ];
    }
}
