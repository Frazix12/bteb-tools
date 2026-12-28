import { v } from "convex/values";
import {
	AUTOFILL_QUOTA_LIMIT,
	AUTOFILL_QUOTA_WINDOW_MS,
} from "../src/features/autofill/rate-limit";
import { estimateCostMicros } from "../src/features/autofill/pricing";
import { internalMutation } from "./_generated/server";

export const consumeQuota = internalMutation({
	args: { ownerId: v.string(), now: v.number() },
	handler: async (ctx, args) => {
		const boundary = args.now - AUTOFILL_QUOTA_WINDOW_MS;
		const attempts = await ctx.db
			.query("autofillRateLimits")
			.withIndex("by_owner_attempted", (q) => q.eq("ownerId", args.ownerId))
			.collect();
		for (const attempt of attempts) {
			if (attempt.attemptedAt <= boundary) {
				await ctx.db.delete(attempt._id);
			}
		}
		const recent = attempts
			.filter((attempt) => attempt.attemptedAt > boundary)
			.sort((a, b) => a.attemptedAt - b.attemptedAt);
		if (recent.length >= AUTOFILL_QUOTA_LIMIT) {
			return {
				allowed: false,
				remaining: 0,
				retryAt: recent[0].attemptedAt + AUTOFILL_QUOTA_WINDOW_MS,
			};
		}
		await ctx.db.insert("autofillRateLimits", {
			ownerId: args.ownerId,
			attemptedAt: args.now,
		});
		return {
			allowed: true,
			remaining: Math.max(0, AUTOFILL_QUOTA_LIMIT - recent.length - 1),
			retryAt: null,
		};
	},
});

export const recordUsage = internalMutation({
	args: {
		ownerId: v.string(),
		provider: v.string(),
		model: v.string(),
		inputTokens: v.union(v.number(), v.null()),
		outputTokens: v.union(v.number(), v.null()),
		outcome: v.union(
			v.literal("success"),
			v.literal("no_meaningful_fields"),
			v.literal("provider_error"),
		),
		createdAt: v.number(),
	},
	handler: async (ctx, args) => {
		const pricing = estimateCostMicros({
			provider: args.provider,
			model: args.model,
			inputTokens: args.inputTokens,
			outputTokens: args.outputTokens,
		});
		await ctx.db.insert("aiUsageEvents", {
			ownerId: args.ownerId,
			provider: args.provider,
			model: args.model,
			inputTokens: args.inputTokens,
			outputTokens: args.outputTokens,
			outcome: args.outcome,
			createdAt: args.createdAt,
			costMicros: Number(pricing.costMicros),
			pricingVersion: pricing.pricingVersion,
		});
	},
});
