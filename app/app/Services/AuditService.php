<?php

namespace App\Services;

use App\Models\AuditEvent;

class AuditService
{
    /**
     * Disallowed / sensitive keys that must never be recorded in clear text in audit payloads.
     */
    protected array $sensitiveKeys = [
        'password',
        'password_hash',
        'password_confirmation',
        'remember_token',
        'token',
        'secret',
        'api_key',
        'suggested_answer',
        'marking_scheme',
    ];

    /**
     * Record a system or security audit event with sanitized payload.
     */
    public function record(
        string $eventType,
        ?string $targetType = null,
        ?int $targetId = null,
        array $payload = [],
        ?int $actorId = null,
        ?string $ipAddress = null,
        ?string $userAgent = null
    ): AuditEvent {
        $sanitizedPayload = $this->sanitizePayload($payload);

        return AuditEvent::create([
            'actor_id' => $actorId,
            'event_type' => $eventType,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'payload_json' => $sanitizedPayload,
            'ip_address' => $ipAddress,
            'user_agent' => $userAgent,
            'created_at' => now(),
        ]);
    }

    /**
     * Recursively sanitize payload arrays by redacting or stripping sensitive fields.
     */
    public function sanitizePayload(array $payload): array
    {
        $sanitized = [];

        foreach ($payload as $key => $value) {
            $lowerKey = strtolower((string) $key);

            if (in_array($lowerKey, $this->sensitiveKeys, true)) {
                $sanitized[$key] = '[REDACTED]';
                continue;
            }

            if (is_array($value)) {
                $sanitized[$key] = $this->sanitizePayload($value);
            } else {
                $sanitized[$key] = $value;
            }
        }

        return $sanitized;
    }
}
