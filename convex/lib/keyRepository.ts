import type { ActionCtx } from "../_generated/server";
import type { KeyCipher } from "../../src/features/ai-keys/crypto";
import type {
	AiKeyRepository,
	KeyHealthUpdate,
	PublicAiKey,
} from "../../src/features/ai-keys/types";
import { internal } from "../_generated/api";

function serializeHealthUpdate(update: KeyHealthUpdate) {
	const result: Record<string, unknown> = {};
	if (update.enabled !== undefined) result.enabled = update.enabled;
	if (update.validationStatus !== undefined)
		result.validationStatus = update.validationStatus;
	if (update.cooldownUntil !== undefined) {
		result.cooldownUntil =
			update.cooldownUntil === null
				? null
				: update.cooldownUntil instanceof Date
					? update.cooldownUntil.getTime()
					: update.cooldownUntil;
	}
	if (update.failureCode !== undefined) result.failureCode = update.failureCode;
	if (update.failureMessage !== undefined)
		result.failureMessage = update.failureMessage;
	return result;
}

export function createConvexAiKeyRepository(
	ctx: ActionCtx,
	getCipher: () => KeyCipher,
): AiKeyRepository {
	const requireCipher = () => getCipher();
	return {
		async list(): Promise<PublicAiKey[]> {
			return (await ctx.runQuery(internal.aiKeysData.listInternal, {})) as
				| PublicAiKey[]
				| Promise<PublicAiKey[]>;
		},
		async getForValidation(id: string) {
			const row = await ctx.runQuery(
				internal.aiKeysData.getForValidationInternal,
				{ id },
			);
			return {
				id: row.id,
				apiKey: requireCipher().decrypt(row.encryptedSecret),
				credentialRevision: row.credentialRevision,
			};
		},
		async selectCandidates(now: Date) {
			const cipher = requireCipher();
			const rows = await ctx.runMutation(
				internal.aiKeysData.selectCandidatesInternal,
				{ now: now.getTime() },
			);
			return rows.map((row) => ({
				id: row.id,
				apiKey: cipher.decrypt(row.encryptedSecret),
				credentialRevision: row.credentialRevision,
			}));
		},
		async recordSuccess(id, expectedRevision, now) {
			await ctx.runMutation(internal.aiKeysData.recordSuccessInternal, {
				id,
				expectedRevision,
				now: now.getTime(),
			});
		},
		async recordValidationSuccess(id, expectedRevision, now) {
			await ctx.runMutation(
				internal.aiKeysData.recordValidationSuccessInternal,
				{ id, expectedRevision, now: now.getTime() },
			);
		},
		async recordValidationFailure(
			id,
			expectedRevision,
			update,
			now,
		) {
			await ctx.runMutation(
				internal.aiKeysData.recordValidationFailureInternal,
				{
					id,
					expectedRevision,
					now: now.getTime(),
					...serializeHealthUpdate(update),
				},
			);
		},
		async recordFailure(id, expectedRevision, update, now) {
			await ctx.runMutation(internal.aiKeysData.recordFailureInternal, {
				id,
				expectedRevision,
				now: now.getTime(),
				...serializeHealthUpdate(update),
			});
		},
		// These mutations are admin-only and exposed separately; these methods
		// satisfy the shared repository contract for key-pool usage.
		async create() {
			throw new Error("Use the admin createKey action.");
		},
		async replace() {
			throw new Error("Use the admin replaceKey action.");
		},
		async setEnabled() {
			throw new Error("Use the admin setEnabled mutation.");
		},
		async delete() {
			throw new Error("Use the admin deleteKey mutation.");
		},
	};
}
