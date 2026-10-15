<?php

namespace App\Services;

use App\Models\ExaminationRevision;
use App\Models\QuestionRevision;
use App\Models\ReviewAssignment;
use App\Models\ReviewCase;
use App\Models\ReviewDecision;
use App\Models\StateTransition;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class ModerationService
{
    /**
     * Create a review case for a QuestionRevision.
     */
    public function createQuestionReviewCase(QuestionRevision $questionRevision): ReviewCase
    {
        return ReviewCase::create([
            'case_type' => 'question_revision',
            'target_question_revision_id' => $questionRevision->id,
            'target_examination_revision_id' => null,
            'status' => 'pending',
        ]);
    }

    /**
     * Create a review case for an ExaminationRevision.
     */
    public function createExaminationReviewCase(ExaminationRevision $examinationRevision): ReviewCase
    {
        return ReviewCase::create([
            'case_type' => 'examination_revision',
            'target_question_revision_id' => null,
            'target_examination_revision_id' => $examinationRevision->id,
            'status' => 'pending',
        ]);
    }

    /**
     * Assign a moderator to a review case.
     */
    public function assignModerator(ReviewCase $case, int $moderatorId, ?int $assignedBy = null): ReviewAssignment
    {
        return DB::transaction(function () use ($case, $moderatorId, $assignedBy) {
            $assignment = ReviewAssignment::create([
                'review_case_id' => $case->id,
                'moderator_id' => $moderatorId,
                'assigned_by' => $assignedBy,
                'status' => 'active',
            ]);

            if ($case->status === 'pending') {
                $case->update(['status' => 'in_review']);
            }

            return $assignment;
        });
    }

    /**
     * Record a review decision and transition the case status.
     */
    public function recordDecision(
        ReviewCase $case,
        int $moderatorId,
        string $decision,
        ?string $feedback = null,
        bool $isPrivate = false
    ): ReviewDecision {
        $allowedDecisions = ['approved', 'revision_requested', 'rejected'];
        if (!in_array($decision, $allowedDecisions, true)) {
            throw new InvalidArgumentException("Invalid decision: [{$decision}]. Allowed: " . implode(', ', $allowedDecisions));
        }

        return DB::transaction(function () use ($case, $moderatorId, $decision, $feedback, $isPrivate) {
            $reviewDecision = ReviewDecision::create([
                'review_case_id' => $case->id,
                'moderator_id' => $moderatorId,
                'decision' => $decision,
                'feedback_comments' => $feedback,
                'is_private_note' => $isPrivate,
                'created_at' => now(),
            ]);

            $newCaseStatus = ($decision === 'approved') ? 'completed' : 'in_review';
            $case->update(['status' => $newCaseStatus]);

            return $reviewDecision;
        });
    }

    /**
     * Record a state transition for auditing lifecycle changes.
     */
    public function recordStateTransition(
        string $targetType,
        int $targetId,
        ?string $priorState,
        string $resultingState,
        ?int $actorId = null,
        ?string $reason = null
    ): StateTransition {
        return StateTransition::create([
            'target_type' => $targetType,
            'target_id' => $targetId,
            'prior_state' => $priorState,
            'resulting_state' => $resultingState,
            'actor_id' => $actorId,
            'transition_reason' => $reason,
            'created_at' => now(),
        ]);
    }
}
