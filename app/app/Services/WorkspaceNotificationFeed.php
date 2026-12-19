<?php

namespace App\Services;

use App\Models\LecturerAssignment;
use App\Models\ReviewCase;
use App\Models\ReviewDecision;
use App\Models\User;
use App\Models\WorkspaceNotificationRead;

class WorkspaceNotificationFeed
{
    private const ITEM_LIMIT = 7;

    /**
     * @return array{count: int, total: int, items: list<array<string, bool|string>>}
     */
    public function forUser(?User $user, bool $includeAllItems = false): array
    {
        if (! $user) {
            return ['count' => 0, 'total' => 0, 'items' => []];
        }

        $user->loadMissing('roles');

        if ($user->isAdmin()) {
            return $this->forAdmin($user, $includeAllItems);
        }

        if ($user->isModerator()) {
            return $this->forModerator($user, $includeAllItems);
        }

        if ($user->isLecturer()) {
            return $this->forLecturer($user, $includeAllItems);
        }

        return ['count' => 0, 'total' => 0, 'items' => []];
    }

    /**
     * @return array{count: int, total: int, items: list<array<string, bool|string>>}
     */
    private function forAdmin(User $user, bool $includeAllItems): array
    {
        $pendingModerators = User::query()
            ->where('status', 'pending_activation')
            ->whereHas('roles', fn ($query) => $query->where('name', 'moderator'));
        $activeIds = (clone $pendingModerators)
            ->pluck('id')
            ->map(fn (int $id): string => 'moderator-'.$id)
            ->all();
        $items = (clone $pendingModerators)
            ->oldest()
            ->get(['id', 'name', 'created_at'])
            ->map(fn (User $moderator): array => [
                'id' => 'moderator-'.$moderator->id,
                'type' => 'approval',
                'title' => 'Moderator approval needed',
                'description' => $moderator->name,
                'href' => '/admin/dashboard',
                'sortAt' => $moderator->created_at?->timestamp ?? 0,
            ])
            ->all();

        return $this->feed($user, $activeIds, $items, $includeAllItems);
    }

    /**
     * @return array{count: int, total: int, items: list<array<string, bool|string>>}
     */
    private function forModerator(User $user, bool $includeAllItems): array
    {
        $questionCases = ReviewCase::query()
            ->where('case_type', 'question_revision')
            ->whereIn('status', ['pending', 'in_review'])
            ->whereHas('targetQuestionRevision.question', fn ($query) => $query->where('status', '!=', 'deleted'));
        $paperCases = ReviewCase::query()
            ->where('case_type', 'examination_revision')
            ->whereIn('status', ['pending', 'in_review'])
            ->whereHas('targetExaminationRevision.examination');
        $activeIds = (clone $questionCases)
            ->pluck('id')
            ->map(fn (int $id): string => 'question-review-'.$id)
            ->concat(
                (clone $paperCases)
                    ->pluck('id')
                    ->map(fn (int $id): string => 'paper-review-'.$id)
            )
            ->all();

        $questionItems = (clone $questionCases)
            ->with(['targetQuestionRevision.question.course', 'targetQuestionRevision.question.author'])
            ->oldest()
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
            ->all();

        return $this->feed($user, $activeIds, $items, $includeAllItems);
    }

    /**
     * @return array{count: int, total: int, items: list<array<string, bool|string>>}
     */
    private function forLecturer(User $user, bool $includeAllItems): array
    {
        $dueSoon = LecturerAssignment::query()
            ->where('lecturer_id', $user->id)
            ->whereIn('status', ['assigned', 'in_progress', 'revision_requested'])
            ->whereNotNull('due_at')
            ->whereDate('due_at', '<=', today()->addDays(7)->toDateString());
        $newAssignments = LecturerAssignment::query()
            ->where('lecturer_id', $user->id)
            ->where('status', 'assigned')
            ->where(fn ($query) => $query
                ->whereNull('due_at')
                ->orWhereDate('due_at', '>', today()->addDays(7)->toDateString()));

        $questionDecisions = ReviewDecision::query()
            ->where('is_private_note', false)
            ->whereHas('reviewCase', fn ($query) => $query
                ->where('case_type', 'question_revision')
                ->where('status', 'completed')
                ->whereHas('targetQuestionRevision.question', fn ($question) => $question
                    ->where(fn ($owner) => $owner
                        ->where('author_id', $user->id)
                        ->orWhereHas('participants', fn ($participants) => $participants->where('users.id', $user->id)))))
            ->with('reviewCase.targetQuestionRevision.question.course')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get()
            ->unique(fn (ReviewDecision $decision): string => 'question-'.$decision->reviewCase->targetQuestionRevision->question->id)
            ->values();
        $paperDecisions = ReviewDecision::query()
            ->where('is_private_note', false)
            ->whereHas('reviewCase', fn ($query) => $query
                ->where('case_type', 'examination_revision')
                ->where('status', 'completed')
                ->whereHas('targetExaminationRevision.examination', fn ($examination) => $examination
                    ->where('creator_id', $user->id)))
            ->with('reviewCase.targetExaminationRevision.examination.course')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get()
            ->unique(fn (ReviewDecision $decision): string => 'paper-'.$decision->reviewCase->targetExaminationRevision->examination->id)
            ->values();

        $questionItems = $questionDecisions->map(function (ReviewDecision $decision): array {
            $question = $decision->reviewCase->targetQuestionRevision->question;
            $courseCode = $question->course?->code ?? $question->course?->course_code;

            return [
                'id' => 'question-result-'.$decision->id,
                'type' => 'review',
                'title' => match ($decision->decision) {
                    'approved' => 'Question approved',
                    'revision_requested' => 'Question revision requested',
                    default => 'Question rejected',
                },
                'description' => implode(' · ', array_filter([
                    $courseCode,
                ])),
                'href' => '/lecturer/questions/'.$question->id,
                'sortAt' => $decision->created_at?->timestamp ?? 0,
            ];
        });
        $paperItems = $paperDecisions->map(function (ReviewDecision $decision): array {
            $examination = $decision->reviewCase->targetExaminationRevision->examination;
            $courseCode = $examination->course?->code ?? $examination->course?->course_code;

            return [
                'id' => 'paper-result-'.$decision->id,
                'type' => 'review',
                'title' => match ($decision->decision) {
                    'approved' => 'Exam paper approved',
                    'revision_requested' => 'Exam paper revision requested',
                    default => 'Exam paper rejected',
                },
                'description' => implode(' · ', array_filter([
                    $examination->title,
                    $courseCode,
                ])),
                'href' => '/lecturer/exam-papers/'.$examination->id.'/edit',
                'sortAt' => $decision->created_at?->timestamp ?? 0,
            ];
        });

        $activeIds = (clone $dueSoon)
            ->pluck('id')
            ->map(fn (int $id): string => 'assignment-'.$id)
            ->all();
        $activeIds = array_merge(
            $activeIds,
            (clone $newAssignments)->pluck('id')->map(fn (int $id): string => 'assignment-new-'.$id)->all(),
            $questionDecisions->map(fn (ReviewDecision $decision): string => 'question-result-'.$decision->id)->all(),
            $paperDecisions->map(fn (ReviewDecision $decision): string => 'paper-result-'.$decision->id)->all(),
        );
        $assignmentItems = (clone $dueSoon)
            ->with('course')
            ->orderBy('due_at')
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
                    'sortAt' => max(
                        $assignment->created_at?->timestamp ?? 0,
                        $assignment->due_at->copy()->subDays(7)->startOfDay()->timestamp,
                    ),
                ];
            })
            ->all();
        $newAssignmentItems = (clone $newAssignments)
            ->with('course')
            ->latest()
            ->get()
            ->map(function (LecturerAssignment $assignment): array {
                $courseCode = $assignment->course?->code ?? $assignment->course?->course_code;

                return [
                    'id' => 'assignment-new-'.$assignment->id,
                    'type' => 'deadline',
                    'title' => 'New assignment',
                    'description' => implode(' · ', array_filter([
                        $assignment->due_at ? 'Due '.$assignment->due_at->format('M j') : 'No due date',
                        $courseCode,
                    ])),
                    'href' => '/lecturer/dashboard#assignments',
                    'sortAt' => $assignment->created_at?->timestamp ?? 0,
                ];
            });
        $items = $questionItems
            ->concat($paperItems)
            ->concat($assignmentItems)
            ->concat($newAssignmentItems)
            ->values()
            ->all();

        return $this->feed($user, $activeIds, $items, $includeAllItems);
    }

    /**
     * @param  list<string>  $activeIds
     * @param  list<array<string, bool|string>>  $items
     * @return array{count: int, total: int, items: list<array<string, bool|string>>}
     */
    private function feed(User $user, array $activeIds, array $items, bool $includeAllItems = false): array
    {
        $activeIds = array_values(array_unique($activeIds));
        $readIds = WorkspaceNotificationRead::query()
            ->where('user_id', $user->id)
            ->whereIn('notification_key', $activeIds)
            ->pluck('notification_key')
            ->all();
        $readLookup = array_fill_keys($readIds, true);

        $items = collect($items)
            ->sortByDesc('sortAt')
            ->map(function (array $item) use ($readLookup): array {
                unset($item['sortAt']);
                $item['isRead'] = isset($readLookup[$item['id']]);

                return $item;
            })
            ->values();

        if (! $includeAllItems) {
            $items = $items->take(self::ITEM_LIMIT)->values();
        }

        return [
            'count' => count($activeIds) - count($readIds),
            'total' => count($activeIds),
            'items' => $items->all(),
        ];
    }

    public function markAllAsRead(User $user): int
    {
        $unreadIds = collect($this->forUser($user, true)['items'])
            ->reject(fn (array $item): bool => $item['isRead'])
            ->pluck('id')
            ->values()
            ->all();

        if ($unreadIds === []) {
            return 0;
        }

        $now = now()->toDateTimeString();
        $rows = array_map(fn (string $notificationId): array => [
            'user_id' => $user->id,
            'notification_key' => $notificationId,
            'read_at' => $now,
            'created_at' => $now,
            'updated_at' => $now,
        ], $unreadIds);

        WorkspaceNotificationRead::query()->upsert(
            $rows,
            ['user_id', 'notification_key'],
            ['read_at', 'updated_at'],
        );

        return count($unreadIds);
    }

    public function markAsRead(User $user, string $notificationId): void
    {
        $isActive = collect($this->forUser($user)['items'])
            ->contains(fn (array $item): bool => $item['id'] === $notificationId);
        abort_unless($isActive, 404);

        WorkspaceNotificationRead::query()->updateOrCreate(
            [
                'user_id' => $user->id,
                'notification_key' => $notificationId,
            ],
            ['read_at' => now()],
        );
    }
}
