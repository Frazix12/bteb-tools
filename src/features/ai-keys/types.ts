export type AiKeyValidationStatus =
	| "unchecked"
	| "valid"
	| "invalid"
	| "transient_failure";

export type PublicAiKey = {
	id: string;
	provider: "google";
	label: string;
	maskedSuffix: string;
	enabled: boolean;
	validationStatus: AiKeyValidationStatus;
	cooldownUntil: Date | number | null;
	lastCheckedAt: Date | number | null;
	lastUsedAt: Date | number | null;
	lastSuccessAt: Date | number | null;
	lastFailureAt: Date | number | null;
	failureCode: string | null;
	failureMessage: string | null;
};

export type ManagedAiKeyCandidate = {
	id: string;
	apiKey: string;
	credentialRevision: number;
};

export type KeyHealthUpdate = {
	kind?: "invalid" | "quota" | "transient" | "request";
	validationStatus?: AiKeyValidationStatus;
	enabled?: boolean;
	cooldownUntil?: Date | null;
	failureCode?: string | null;
	failureMessage?: string | null;
};

export type AiKeyWrite = { label: string; apiKey: string; actorId: string };

export interface AiKeyRepository {
	list(): Promise<PublicAiKey[]>;
	create(input: AiKeyWrite): Promise<PublicAiKey>;
	replace(id: string, input: AiKeyWrite): Promise<PublicAiKey>;
	setEnabled(
		id: string,
		enabled: boolean,
		actorId: string,
	): Promise<PublicAiKey>;
	delete(id: string): Promise<void>;
	getForValidation(id: string): Promise<ManagedAiKeyCandidate>;
	selectCandidates(now: Date): Promise<ManagedAiKeyCandidate[]>;
	recordSuccess(id: string, expectedRevision: number, now: Date): Promise<void>;
	recordValidationSuccess(
		id: string,
		expectedRevision: number,
		now: Date,
	): Promise<void>;
	recordValidationFailure(
		id: string,
		expectedRevision: number,
		update: KeyHealthUpdate,
		now: Date,
	): Promise<void>;
	recordFailure(
		id: string,
		expectedRevision: number,
		update: KeyHealthUpdate,
		now: Date,
	): Promise<void>;
}
