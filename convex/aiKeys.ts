"use node";

import { ConvexError } from "convex/values";
import { action } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { v } from "convex/values";
import { z } from "zod";
import { createKeyCipher, type KeyCipher } from "../src/features/ai-keys/crypto";
import { classifyGeminiError } from "../src/features/ai-keys/gemini-errors";
import { createProductionGeminiCredentialValidator } from "../src/features/ai-keys/gemini-validation";
import { createGeminiKeyPool } from "../src/features/ai-keys/key-pool";
import type { PublicAiKey } from "../src/features/ai-keys/types";
import { createConvexAiKeyRepository } from "./lib/keyRepository";
import { parseOrFail } from "./lib/validation";

const KeyCreateSchema = z.object({
	label: z.string().trim().min(1).max(100),
	apiKey: z.string().trim().min(1).max(500),
});
const KeyReplaceSchema = z.object({
	id: z.string().min(1),
	apiKey: z.string().trim().min(1).max(500),
});
const IdSchema = z.object({ id: z.string().min(1) });

function getCipher(): KeyCipher {
	const secret = process.env.AI_KEY_ENCRYPTION_SECRET;
	if (!secret) {
		throw new ConvexError({
			code: "INTERNAL_SERVER_ERROR",
			message: "AI key encryption is not configured.",
		});
	}
	return createKeyCipher(secret);
}

async function requireAdminAction(ctx: ActionCtx) {
	const user = await ctx.runQuery(api.auth.currentUser, {});
	if (!user) {
		throw new ConvexError({
			code: "UNAUTHORIZED",
			message: "Authentication required.",
		});
	}
	if (user.role !== "admin") {
		throw new ConvexError({ code: "FORBIDDEN", message: "FORBIDDEN" });
	}
	return user;
}

function createPool(ctx: ActionCtx) {
	const model = process.env.GEMINI_MODEL ?? "gemini-3.1-flash-lite";
	const repo = createConvexAiKeyRepository(ctx, getCipher);
	return createGeminiKeyPool({
		repo,
		getFallbackKey: () => process.env.GEMINI_API_KEY,
		now: () => new Date(),
		classifier: classifyGeminiError,
		validateCredential: createProductionGeminiCredentialValidator(model),
	});
}

function publicKey(key: PublicAiKey): PublicAiKey {
	return {
		id: key.id,
		provider: key.provider,
		label: key.label,
		maskedSuffix: key.maskedSuffix,
		enabled: key.enabled,
		validationStatus: key.validationStatus,
		cooldownUntil: key.cooldownUntil,
		lastCheckedAt: key.lastCheckedAt,
		lastUsedAt: key.lastUsedAt,
		lastSuccessAt: key.lastSuccessAt,
		lastFailureAt: key.lastFailureAt,
		failureCode: key.failureCode,
		failureMessage: key.failureMessage,
	};
}

export const createKey = action({
	args: { label: v.string(), apiKey: v.string() },
	handler: async (ctx, args): Promise<PublicAiKey> => {
		const user = await requireAdminAction(ctx);
		const input = parseOrFail(KeyCreateSchema, args);
		const cipher = getCipher();
		const row = await ctx.runMutation(internal.aiKeysData.createInternal, {
			label: input.label,
			encryptedSecret: cipher.encrypt(input.apiKey),
			fingerprint: cipher.fingerprint(input.apiKey),
			maskedSuffix: cipher.mask(input.apiKey),
			actorId: user.id,
		});
		return publicKey(await createPool(ctx).validateOne(row.id));
	},
});

export const replaceKey = action({
	args: { id: v.string(), apiKey: v.string() },
	handler: async (ctx, args): Promise<PublicAiKey> => {
		const user = await requireAdminAction(ctx);
		const input = parseOrFail(KeyReplaceSchema, args);
		const existing = (
			await ctx.runQuery(internal.aiKeysData.listInternal, {})
		).find((key) => key.id === input.id);
		if (!existing) {
			throw new ConvexError({
				code: "NOT_FOUND",
				message: "AI key not found.",
			});
		}
		const cipher = getCipher();
		await ctx.runMutation(internal.aiKeysData.replaceInternal, {
			id: input.id,
			encryptedSecret: cipher.encrypt(input.apiKey),
			fingerprint: cipher.fingerprint(input.apiKey),
			maskedSuffix: cipher.mask(input.apiKey),
			actorId: user.id,
		});
		return publicKey(await createPool(ctx).validateOne(input.id));
	},
});

export const validateKey = action({
	args: { id: v.string() },
	handler: async (ctx, args): Promise<PublicAiKey> => {
		await requireAdminAction(ctx);
		const input = parseOrFail(IdSchema, args);
		return publicKey(await createPool(ctx).validateOne(input.id));
	},
});

export const validateAllKeys = action({
	args: {},
	handler: async (ctx): Promise<PublicAiKey[]> => {
		await requireAdminAction(ctx);
		return (await createPool(ctx).validateAll()).map(publicKey);
	},
});
