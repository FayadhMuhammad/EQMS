<?php

namespace App\Services;

use App\Models\Examination;
use App\Models\ExaminationRevision;
use App\Models\ExaminationSection;
use App\Models\QuestionRevision;
use App\Models\QuestionSelection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class ExaminationService
{
    /**
     * Create an examination along with its initial revision in a transaction.
     */
    public function createExamination(array $examinationData, array $initialRevisionData = []): Examination
    {
        if (empty($examinationData['course_id']) || empty($examinationData['creator_id']) || empty($examinationData['title'])) {
            throw new InvalidArgumentException('An examination requires a course_id, creator_id, and title.');
        }

        return DB::transaction(function () use ($examinationData, $initialRevisionData) {
            $examination = Examination::create([
                'course_id' => $examinationData['course_id'],
                'academic_session_id' => $examinationData['academic_session_id'] ?? null,
                'course_offering_id' => $examinationData['course_offering_id'] ?? null,
                'title' => $examinationData['title'],
                'examination_session_label' => $examinationData['examination_session_label'] ?? null,
                'examination_date' => $examinationData['examination_date'] ?? null,
                'examination_time' => $examinationData['examination_time'] ?? null,
                'venue' => $examinationData['venue'] ?? null,
                'confidentiality_classification' => $examinationData['confidentiality_classification'] ?? 'confidential',
                'creator_id' => $examinationData['creator_id'],
                'status' => $examinationData['status'] ?? 'draft',
            ]);

            $revision = ExaminationRevision::create([
                'examination_id' => $examination->id,
                'revision_number' => 1,
                'template_version_id' => $initialRevisionData['template_version_id'] ?? null,
                'instructions_text' => $initialRevisionData['instructions_text'] ?? null,
                'duration_minutes' => $initialRevisionData['duration_minutes'] ?? null,
                'paper_meta' => $initialRevisionData['paper_meta'] ?? null,
                'total_marks' => $initialRevisionData['total_marks'] ?? 0.00,
                'created_by' => $initialRevisionData['created_by'] ?? $examination->creator_id,
                'change_summary' => $initialRevisionData['change_summary'] ?? 'Initial revision',
                'created_at' => now(),
            ]);

            $examination->update(['current_revision_id' => $revision->id]);

            return $examination->fresh(['currentRevision', 'revisions', 'course', 'creator']);
        });
    }

    /**
     * Create a new immutable examination revision without mutating existing ones.
     */
    public function createRevision(Examination $examination, array $revisionData): ExaminationRevision
    {
        if (empty($revisionData['created_by'])) {
            throw new InvalidArgumentException('A revision requires created_by actor ID.');
        }

        return DB::transaction(function () use ($examination, $revisionData) {
            $nextRevisionNumber = ($examination->revisions()->max('revision_number') ?? 0) + 1;

            $revision = ExaminationRevision::create([
                'examination_id' => $examination->id,
                'revision_number' => $nextRevisionNumber,
                'template_version_id' => $revisionData['template_version_id'] ?? null,
                'instructions_text' => $revisionData['instructions_text'] ?? null,
                'duration_minutes' => $revisionData['duration_minutes'] ?? null,
                'paper_meta' => $revisionData['paper_meta'] ?? null,
                'total_marks' => $revisionData['total_marks'] ?? 0.00,
                'created_by' => $revisionData['created_by'],
                'change_summary' => $revisionData['change_summary'] ?? null,
                'created_at' => now(),
            ]);

            $examination->update(['current_revision_id' => $revision->id]);

            return $revision;
        });
    }

    /**
     * Add an examination section to a revision.
     */
    public function addSection(ExaminationRevision $revision, array $sectionData): ExaminationSection
    {
        if (empty($sectionData['section_code'])) {
            throw new InvalidArgumentException('A section requires a section_code.');
        }

        $nextOrder = $sectionData['sequence_order'] ?? (($revision->sections()->max('sequence_order') ?? 0) + 1);

        return ExaminationSection::create([
            'examination_revision_id' => $revision->id,
            'section_code' => $sectionData['section_code'],
            'title' => $sectionData['title'] ?? null,
            'instructions' => $sectionData['instructions'] ?? null,
            'sequence_order' => $nextOrder,
            'section_marks' => $sectionData['section_marks'] ?? null,
        ]);
    }

    /**
     * Add a question selection to an examination section, pinned strictly to a specific QuestionRevision.
     */
    public function addQuestionSelection(
        ExaminationSection $section,
        QuestionRevision $questionRevision,
        ?float $marksOverride = null,
        ?string $instructions = null
    ): QuestionSelection {
        if ($marksOverride !== null && $marksOverride < 0) {
            throw new InvalidArgumentException('Marks override cannot be negative.');
        }

        $nextOrder = ($section->questionSelections()->max('sequence_order') ?? 0) + 1;

        return QuestionSelection::create([
            'examination_section_id' => $section->id,
            'question_revision_id' => $questionRevision->id,
            'sequence_order' => $nextOrder,
            'allocated_marks_override' => $marksOverride,
            'display_instructions' => $instructions,
        ]);
    }
}
