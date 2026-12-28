export const AUTOFILL_QUOTA_LIMIT = 10;
export const AUTOFILL_QUOTA_WINDOW_MS = 60 * 60 * 1_000;

export interface AutofillQuotaResult {
	allowed: boolean;
	remaining: number;
	retryAt: Date | null;
}

export interface AutofillQuotaRepository {
	consume(
		ownerId: string,
		now: Date,
		limit: number,
		windowMs: number,
	): Promise<AutofillQuotaResult>;
}

export function consumeAutofillQuota(
	ownerId: string,
	now: Date,
	repository: AutofillQuotaRepository,
): Promise<AutofillQuotaResult> {
	return repository.consume(
		ownerId,
		now,
		AUTOFILL_QUOTA_LIMIT,
		AUTOFILL_QUOTA_WINDOW_MS,
	);
}
