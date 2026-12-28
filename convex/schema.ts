import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const documentType = v.union(v.literal("index_sheet"), v.literal("cover_page"));
const validationStatus = v.union(
	v.literal("unchecked"),
	v.literal("valid"),
	v.literal("invalid"),
	v.literal("transient_failure"),
);
const outcome = v.union(
	v.literal("success"),
	v.literal("no_meaningful_fields"),
	v.literal("provider_error"),
);

export default defineSchema({
	documents: defineTable({
		ownerId: v.string(),
		type: documentType,
		title: v.string(),
		data: v.any(),
		logoDataUrl: v.union(v.string(), v.null()),
		createdAt: v.number(),
		updatedAt: v.number(),
	})
		.index("by_owner_updated", ["ownerId", "updatedAt"])
		.index("by_updated", ["updatedAt"]),
	presets: defineTable({
		slug: v.string(),
		title: v.string(),
		description: v.string(),
		type: documentType,
		data: v.any(),
		enabled: v.boolean(),
		createdBy: v.optional(v.union(v.string(), v.null())),
		updatedBy: v.optional(v.union(v.string(), v.null())),
		createdAt: v.number(),
		updatedAt: v.number(),
	})
		.index("by_slug", ["slug"])
		.index("by_enabled_type", ["enabled", "type"])
		.index("by_title", ["title"]),
	aiUsageEvents: defineTable({
		ownerId: v.string(),
		provider: v.string(),
		model: v.string(),
		inputTokens: v.union(v.number(), v.null()),
		outputTokens: v.union(v.number(), v.null()),
		costMicros: v.number(),
		pricingVersion: v.string(),
		outcome,
		createdAt: v.number(),
	})
		.index("by_owner_created", ["ownerId", "createdAt"])
		.index("by_model_created", ["model", "createdAt"])
		.index("by_created", ["createdAt"]),
	aiProviderKeys: defineTable({
		provider: v.literal("google"),
		label: v.string(),
		encryptedSecret: v.string(),
		fingerprint: v.string(),
		maskedSuffix: v.string(),
		credentialRevision: v.number(),
		enabled: v.boolean(),
		validationStatus,
		cooldownUntil: v.union(v.number(), v.null()),
		lastValidatedAt: v.union(v.number(), v.null()),
		lastUsedAt: v.union(v.number(), v.null()),
		lastSuccessAt: v.union(v.number(), v.null()),
		lastFailureAt: v.union(v.number(), v.null()),
		lastFailureCode: v.union(v.string(), v.null()),
		lastFailureMessage: v.union(v.string(), v.null()),
		createdBy: v.optional(v.union(v.string(), v.null())),
		updatedBy: v.optional(v.union(v.string(), v.null())),
		createdAt: v.number(),
		updatedAt: v.number(),
	})
		.index("by_fingerprint", ["fingerprint"])
		.index("by_provider_enabled_status_cooldown", [
			"provider",
			"enabled",
			"validationStatus",
			"cooldownUntil",
		])
		.index("by_provider_last_used", ["provider", "lastUsedAt"]),
	aiKeyRotationState: defineTable({
		provider: v.string(),
		cursor: v.number(),
		updatedAt: v.number(),
	}).index("by_provider", ["provider"]),
	autofillRateLimits: defineTable({
		ownerId: v.string(),
		attemptedAt: v.number(),
	}).index("by_owner_attempted", ["ownerId", "attemptedAt"]),
});
