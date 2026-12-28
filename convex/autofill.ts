"use node";

import { ConvexError } from "convex/values";
import { v } from "convex/values";
import { z } from "zod";
import {
	createAutofillExtractor,
	createGeminiAutofillGenerator,
	NoMeaningfulAutofillFieldsError,
	ProviderAutofillError,
	type AutofillGenerator,
} from "../src/features/autofill/extract";
import { classifyGeminiError } from "../src/features/ai-keys/gemini-errors";
import { createProductionGeminiCredentialValidator } from "../src/features/ai-keys/gemini-validation";
import { createGeminiKeyPool } from "../src/features/ai-keys/key-pool";
import { createKeyCipher } from "../src/features/ai-keys/crypto";
import { api, internal } from "./_generated/api";
import { action } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { createConvexAiKeyRepository } from "./lib/keyRepository";
import { parseOrFail } from "./lib/validation";

const AutofillInputSchema = z.object({
	type: z.enum(["index_sheet", "cover_page"]),
	text: z.string().trim().min(10).max(20_000),
});

export const extract = action({
	args: {
		type: v.union(v.literal("index_sheet"), v.literal("cover_page")),
		text: v.string(),
	},
	handler: async (ctx, args) => {
		const input = parseOrFail(AutofillInputSchema, args);
		const user = await ctx.runQuery(api.auth.currentUser, {});
		if (!user) {
			throw new ConvexError({
				code: "UNAUTHORIZED",
				message: "Authentication required.",
			});
		}
		const quota = await ctx.runMutation(internal.autofillData.consumeQuota, {
			ownerId: user.id,
			now: Date.now(),
		});
		if (!quota.allowed) {
			throw new ConvexError({
				code: "TOO_MANY_REQUESTS",
				message: "AI autofill quota exceeded.",
				retryAt:
					quota.retryAt == null
						? null
						: new Date(quota.retryAt).toISOString(),
			});
		}

		const record = async (
			usage: {
				provider: string;
				model: string;
				inputTokens: number | null;
				outputTokens: number | null;
			},
			outcome: "success" | "no_meaningful_fields" | "provider_error",
		) => {
			try {
				await ctx.runMutation(internal.autofillData.recordUsage, {
					ownerId: user.id,
					provider: usage.provider,
					model: usage.model,
					inputTokens: usage.inputTokens,
					outputTokens: usage.outputTokens,
					outcome,
					createdAt: Date.now(),
				});
			} catch (error) {
				console.error("Failed to record AI usage", error);
			}
		};

		try {
			const generate = await createProductionGenerator(ctx);
			const result = await createAutofillExtractor(generate)(
				input.type,
				input.text,
			);
			await record(result.usage, "success");
			return result;
		} catch (error) {
			if (error instanceof NoMeaningfulAutofillFieldsError) {
				await record(error.usage, "no_meaningful_fields");
				throw new ConvexError({
					code: "UNPROCESSABLE_CONTENT",
					message: error.message,
				});
			}
			if (error instanceof ProviderAutofillError) {
				await record(error.usage, "provider_error");
			}
			throw new ConvexError({
				code: "INTERNAL_SERVER_ERROR",
				message: "AI extraction is temporarily unavailable.",
			});
		}
	},
});

async function createProductionGenerator(
	ctx: ActionCtx,
): Promise<AutofillGenerator> {
	const model = process.env.GEMINI_MODEL ?? "gemini-3.1-flash-lite";
	const secret = process.env.AI_KEY_ENCRYPTION_SECRET;
	const repo = createConvexAiKeyRepository(ctx, () => {
		if (!secret) {
			throw new Error("AI key encryption is not configured.");
		}
		return createKeyCipher(secret);
	});
	const pool = createGeminiKeyPool({
		repo,
		getFallbackKey: () => process.env.GEMINI_API_KEY,
		now: () => new Date(),
		classifier: classifyGeminiError,
		validateCredential: createProductionGeminiCredentialValidator(model),
	});
	const { createGeminiChat } = await import("@tanstack/ai-gemini");
	const { chat } = await import("@tanstack/ai");
	return createGeminiAutofillGenerator({
		pool,
		model,
		createAdapter: (configuredModel, apiKey) =>
			createGeminiChat(configuredModel, apiKey),
		runChat: async (adapter, request, onUsage) =>
			chat({
				adapter: adapter as ReturnType<typeof createGeminiChat>,
				messages: [{ role: "user", content: request.prompt }],
				outputSchema: request.schema,
				middleware: [
					{
						name: "capture-usage",
						onUsage: (_context, info) =>
							onUsage(info.promptTokens, info.completionTokens),
					},
				],
			}),
	});
}
