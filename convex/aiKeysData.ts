import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { convexFail, requireAdmin } from "./lib/auth";

const validationStatus = v.union(
	v.literal("unchecked"),
	v.literal("valid"),
	v.literal("invalid"),
	v.literal("transient_failure"),
);

const keyDocShape = (row: {
	_id: string;
	label: string;
	maskedSuffix: string;
	enabled: boolean;
	validationStatus: "unchecked" | "valid" | "invalid" | "transient_failure";
	cooldownUntil: number | null;
	lastValidatedAt: number | null;
	lastUsedAt: number | null;
	lastSuccessAt: number | null;
	lastFailureAt: number | null;
	lastFailureCode: string | null;
	lastFailureMessage: string | null;
}) => ({
	id: row._id,
	provider: "google" as const,
	label: row.label,
	maskedSuffix: row.maskedSuffix,
	enabled: row.enabled,
	validationStatus: row.validationStatus,
	cooldownUntil: row.cooldownUntil,
	lastCheckedAt: row.lastValidatedAt,
	lastUsedAt: row.lastUsedAt,
	lastSuccessAt: row.lastSuccessAt,
	lastFailureAt: row.lastFailureAt,
	failureCode: row.lastFailureCode,
	failureMessage: row.lastFailureMessage,
});

async function findKey(ctx: MutationCtx | QueryCtx, id: string) {
	const normalized = ctx.db.normalizeId("aiProviderKeys", id);
	if (!normalized) return null;
	return ctx.db.get(normalized);
}

async function requireKey(ctx: MutationCtx, id: string) {
	const row = await findKey(ctx, id);
	if (!row) convexFail("NOT_FOUND", "AI key not found.");
	return row;
}

function healthNotNewerThan(
	row: { lastSuccessAt: number | null; lastFailureAt: number | null },
	now: number,
) {
	return (
		(row.lastSuccessAt === null || row.lastSuccessAt <= now) &&
		(row.lastFailureAt === null || row.lastFailureAt <= now)
	);
}

export const list = query({
	args: {},
	handler: async (ctx) => {
		await requireAdmin(ctx);
		const rows = await ctx.db.query("aiProviderKeys").collect();
		return rows
			.sort(
				(a, b) =>
					a.label.localeCompare(b.label) || a._id.localeCompare(b._id),
			)
			.map((row) => keyDocShape(row));
	},
});

export const listInternal = internalQuery({
	args: {},
	handler: async (ctx) => {
		const rows = await ctx.db.query("aiProviderKeys").collect();
		return rows
			.sort(
				(a, b) =>
					a.label.localeCompare(b.label) || a._id.localeCompare(b._id),
			)
			.map((row) => keyDocShape(row));
	},
});

export const getForValidationInternal = internalQuery({
	args: { id: v.string() },
	handler: async (ctx, args) => {
		const row = await findKey(ctx, args.id);
		if (!row) convexFail("NOT_FOUND", "AI key not found.");
		return {
			id: row._id,
			encryptedSecret: row.encryptedSecret,
			credentialRevision: row.credentialRevision,
		};
	},
});

export const createInternal = internalMutation({
	args: {
		label: v.string(),
		encryptedSecret: v.string(),
		fingerprint: v.string(),
		maskedSuffix: v.string(),
		actorId: v.string(),
	},
	handler: async (ctx, args) => {
		const existing = await ctx.db
			.query("aiProviderKeys")
			.withIndex("by_fingerprint", (q) => q.eq("fingerprint", args.fingerprint))
			.first();
		if (existing) convexFail("CONFLICT", "AI key already exists.");
		const now = Date.now();
		const id = await ctx.db.insert("aiProviderKeys", {
			provider: "google",
			label: args.label,
			encryptedSecret: args.encryptedSecret,
			fingerprint: args.fingerprint,
			maskedSuffix: args.maskedSuffix,
			credentialRevision: 1,
			enabled: true,
			validationStatus: "unchecked",
			cooldownUntil: null,
			lastValidatedAt: null,
			lastUsedAt: null,
			lastSuccessAt: null,
			lastFailureAt: null,
			lastFailureCode: null,
			lastFailureMessage: null,
			createdBy: args.actorId,
			updatedBy: args.actorId,
			createdAt: now,
			updatedAt: now,
		});
		const row = await ctx.db.get(id);
		if (!row) throw new Error("AI key insert did not return a row.");
		return keyDocShape(row);
	},
});

export const replaceInternal = internalMutation({
	args: {
		id: v.string(),
		encryptedSecret: v.string(),
		fingerprint: v.string(),
		maskedSuffix: v.string(),
		actorId: v.string(),
	},
	handler: async (ctx, args) => {
		const row = await requireKey(ctx, args.id);
		const conflict = await ctx.db
			.query("aiProviderKeys")
			.withIndex("by_fingerprint", (q) => q.eq("fingerprint", args.fingerprint))
			.first();
		if (conflict && conflict._id !== row._id) {
			convexFail("CONFLICT", "AI key already exists.");
		}
		await ctx.db.patch(row._id, {
			encryptedSecret: args.encryptedSecret,
			fingerprint: args.fingerprint,
			maskedSuffix: args.maskedSuffix,
			credentialRevision: row.credentialRevision + 1,
			validationStatus: "unchecked",
			cooldownUntil: null,
			lastFailureCode: null,
			lastFailureMessage: null,
			updatedBy: args.actorId,
			updatedAt: Date.now(),
		});
		const updated = await ctx.db.get(row._id);
		if (!updated) convexFail("NOT_FOUND", "AI key not found.");
		return keyDocShape(updated);
	},
});

export const setEnabled = mutation({
	args: { id: v.string(), enabled: v.boolean() },
	handler: async (ctx, args) => {
		const actor = await requireAdmin(ctx);
		const row = await requireKey(ctx, args.id);
		await ctx.db.patch(row._id, {
			enabled: args.enabled,
			updatedBy: actor.id,
			updatedAt: Date.now(),
		});
		const updated = await ctx.db.get(row._id);
		if (!updated) convexFail("NOT_FOUND", "AI key not found.");
		return keyDocShape(updated);
	},
});

export const deleteKey = mutation({
	args: { id: v.string() },
	handler: async (ctx, args) => {
		await requireAdmin(ctx);
		const row = await requireKey(ctx, args.id);
		await ctx.db.delete(row._id);
		return { deleted: true };
	},
});

export const selectCandidatesInternal = internalMutation({
	args: { now: v.number() },
	handler: async (ctx, args) => {
		let state = await ctx.db
			.query("aiKeyRotationState")
			.withIndex("by_provider", (q) => q.eq("provider", "google"))
			.first();
		if (!state) {
			const id = await ctx.db.insert("aiKeyRotationState", {
				provider: "google",
				cursor: 0,
				updatedAt: args.now,
			});
			state = await ctx.db.get(id);
			if (!state) throw new Error("Failed to initialize AI key rotation state.");
		}
		const rows = await ctx.db
			.query("aiProviderKeys")
			.withIndex("by_provider_enabled_status_cooldown", (q) =>
				q.eq("provider", "google").eq("enabled", true),
			)
			.collect();
		const eligible = rows.filter(
			(row) =>
				row.validationStatus === "valid" ||
				(row.validationStatus === "transient_failure" &&
					(row.cooldownUntil === null || row.cooldownUntil <= args.now)),
		);
		if (!eligible.length) return [];
		const start = state.cursor % eligible.length;
		const ordered = [...eligible.slice(start), ...eligible.slice(0, start)];
		await ctx.db.patch(state._id, {
			cursor: state.cursor + 1,
			updatedAt: args.now,
		});
		return ordered.map((row) => ({
			id: row._id,
			encryptedSecret: row.encryptedSecret,
			credentialRevision: row.credentialRevision,
		}));
	},
});

export const recordSuccessInternal = internalMutation({
	args: { id: v.string(), expectedRevision: v.number(), now: v.number() },
	handler: async (ctx, args) => {
		const row = await requireKey(ctx, args.id);
		if (
			row.credentialRevision !== args.expectedRevision ||
			!healthNotNewerThan(row, args.now)
		)
			return;
		await ctx.db.patch(row._id, {
			validationStatus: "valid",
			cooldownUntil: null,
			lastUsedAt: args.now,
			lastSuccessAt: args.now,
			lastFailureAt: null,
			lastFailureCode: null,
			lastFailureMessage: null,
		});
	},
});

export const recordValidationSuccessInternal = internalMutation({
	args: { id: v.string(), expectedRevision: v.number(), now: v.number() },
	handler: async (ctx, args) => {
		const row = await requireKey(ctx, args.id);
		if (
			row.credentialRevision !== args.expectedRevision ||
			!healthNotNewerThan(row, args.now)
		)
			return;
		await ctx.db.patch(row._id, {
			enabled: true,
			validationStatus: "valid",
			cooldownUntil: null,
			lastSuccessAt: args.now,
			lastValidatedAt: args.now,
			lastFailureAt: null,
			lastFailureCode: null,
			lastFailureMessage: null,
		});
	},
});

export const recordValidationFailureInternal = internalMutation({
	args: {
		id: v.string(),
		expectedRevision: v.number(),
		now: v.number(),
		enabled: v.optional(v.boolean()),
		validationStatus: v.optional(validationStatus),
		cooldownUntil: v.optional(v.union(v.number(), v.null())),
		failureCode: v.optional(v.union(v.string(), v.null())),
		failureMessage: v.optional(v.union(v.string(), v.null())),
	},
	handler: async (ctx, args) => {
		const row = await requireKey(ctx, args.id);
		if (
			row.credentialRevision !== args.expectedRevision ||
			!healthNotNewerThan(row, args.now)
		)
			return;
		const patch: Record<string, unknown> = {
			lastValidatedAt: args.now,
			lastFailureAt: args.now,
		};
		if (args.enabled !== undefined) patch.enabled = args.enabled;
		if (args.validationStatus !== undefined)
			patch.validationStatus = args.validationStatus;
		if (args.cooldownUntil !== undefined)
			patch.cooldownUntil = args.cooldownUntil;
		if (args.failureCode !== undefined) patch.lastFailureCode = args.failureCode;
		if (args.failureMessage !== undefined)
			patch.lastFailureMessage = args.failureMessage;
		await ctx.db.patch(row._id, patch);
	},
});

export const recordFailureInternal = internalMutation({
	args: {
		id: v.string(),
		expectedRevision: v.number(),
		now: v.number(),
		enabled: v.optional(v.boolean()),
		validationStatus: v.optional(validationStatus),
		cooldownUntil: v.optional(v.union(v.number(), v.null())),
		failureCode: v.optional(v.union(v.string(), v.null())),
		failureMessage: v.optional(v.union(v.string(), v.null())),
	},
	handler: async (ctx, args) => {
		const row = await requireKey(ctx, args.id);
		if (
			row.credentialRevision !== args.expectedRevision ||
			!healthNotNewerThan(row, args.now)
		)
			return;
		const patch: Record<string, unknown> = {
			lastUsedAt: args.now,
			lastFailureAt: args.now,
		};
		if (args.enabled !== undefined) patch.enabled = args.enabled;
		if (args.validationStatus !== undefined)
			patch.validationStatus = args.validationStatus;
		if (args.cooldownUntil !== undefined)
			patch.cooldownUntil = args.cooldownUntil;
		if (args.failureCode !== undefined) patch.lastFailureCode = args.failureCode;
		if (args.failureMessage !== undefined)
			patch.lastFailureMessage = args.failureMessage;
		await ctx.db.patch(row._id, patch);
	},
});
