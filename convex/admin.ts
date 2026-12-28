import { v } from "convex/values";
import type { DocumentType } from "../src/features/documents/types";
import { canChangeRole } from "../src/features/admin/authorization";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { components } from "./_generated/api";
import { convexFail, requireAdmin } from "./lib/auth";
import { parseOrFail, PresetWriteSchema } from "./lib/validation";

const pageValidator = {
	page: v.number(),
	pageSize: v.number(),
};

type ComponentUser = {
	_id: string;
	name: string;
	email: string;
	image: string | null;
	role: string;
	createdAt: number;
};

async function listAuthUsers(ctx: QueryCtx | MutationCtx) {
	return (await ctx.runQuery(components.betterAuth.users.list, {})) as ComponentUser[];
}

function pageArgs(args: { page: number; pageSize: number }) {
	if (!Number.isInteger(args.page) || args.page < 1) {
		convexFail("BAD_REQUEST", "Page must be a positive integer.");
	}
	if (
		!Number.isInteger(args.pageSize) ||
		args.pageSize < 1 ||
		args.pageSize > 100
	) {
		convexFail("BAD_REQUEST", "Page size must be between 1 and 100.");
	}
	const offset = (args.page - 1) * args.pageSize;
	return { offset, pageSize: args.pageSize };
}

export const listUsers = query({
	args: pageValidator,
	handler: async (ctx, args) => {
		await requireAdmin(ctx);
		const { offset, pageSize } = pageArgs(args);
		const users = (await listAuthUsers(ctx)).sort(
			(a, b) => b.createdAt - a.createdAt || a.email.localeCompare(b.email),
		);
		const pageRows = users.slice(offset, offset + pageSize);
		const items = await Promise.all(
			pageRows.map(async (user) => {
				const docs = await ctx.db
					.query("documents")
					.withIndex("by_owner_updated", (q) => q.eq("ownerId", user._id))
					.collect();
				const events = await ctx.db
					.query("aiUsageEvents")
					.withIndex("by_owner_created", (q) => q.eq("ownerId", user._id))
					.collect();
				let inputTokens: number | null = null;
				let outputTokens: number | null = null;
				let costMicros: number | null = null;
				let inputSeen = false;
				let outputSeen = false;
				for (const event of events) {
					if (event.inputTokens !== null) {
						inputSeen = true;
						inputTokens = (inputTokens ?? 0) + event.inputTokens;
					}
					if (event.outputTokens !== null) {
						outputSeen = true;
						outputTokens = (outputTokens ?? 0) + event.outputTokens;
					}
					costMicros = (costMicros ?? 0) + event.costMicros;
				}
				return {
					id: user._id,
					name: user.name,
					email: user.email,
					role: user.role === "admin" ? ("admin" as const) : ("user" as const),
					createdAt: user.createdAt,
					documentCount: docs.length,
					aiRequests: events.length,
					inputTokens: inputSeen ? inputTokens : null,
					outputTokens: outputSeen ? outputTokens : null,
					costMicros: events.length ? (costMicros ?? 0) : "0",
				};
			}),
		);
		return {
			items,
			total: users.length,
			page: args.page,
			pageSize: args.pageSize,
		};
	},
});

export const setUserRole = mutation({
	args: {
		userId: v.string(),
		role: v.union(v.literal("user"), v.literal("admin")),
	},
	handler: async (ctx, args) => {
		const actor = await requireAdmin(ctx);
		const target = await ctx.runQuery(components.betterAuth.users.getById, {
			id: args.userId,
		});
		if (!target) {
			convexFail("NOT_FOUND", "Admin target not found.");
		}
		if (
			args.role !== "admin" &&
			!canChangeRole({
				actorId: actor.id,
				targetId: args.userId,
				targetEmail: target.email,
			})
		) {
			convexFail(
				"FORBIDDEN",
				"The protected bootstrap account cannot be demoted.",
			);
		}
		try {
			await ctx.runMutation(components.betterAuth.users.setRole, {
				id: args.userId,
				role: args.role,
			});
		} catch {
			convexFail("NOT_FOUND", "Admin target not found.");
		}
		return { id: args.userId, role: args.role };
	},
});

type UsageEventRow = {
	_id: string;
	ownerId: string;
	provider: string;
	model: string;
	inputTokens: number | null;
	outputTokens: number | null;
	costMicros: number;
	outcome: string;
	createdAt: number;
};

function sumNullable(
	values: Array<number | null>,
): number | null {
	let seen = false;
	let sum = 0;
	for (const value of values) {
		if (value === null) continue;
		seen = true;
		sum += value;
	}
	return seen ? sum : null;
}

export const usageSummary = query({
	args: {
		datePage: v.number(),
		userPage: v.number(),
		pageSize: v.number(),
		from: v.optional(v.number()),
		to: v.optional(v.number()),
	},
	handler: async (ctx, args) => {
		await requireAdmin(ctx);
		const datePage = args.datePage;
		const userPage = args.userPage;
		const pageSize = args.pageSize;
		if (
			!Number.isInteger(datePage) ||
			datePage < 1 ||
			!Number.isInteger(userPage) ||
			userPage < 1 ||
			!Number.isInteger(pageSize) ||
			pageSize < 1 ||
			pageSize > 100
		) {
			convexFail("BAD_REQUEST", "Invalid pagination.");
		}
		const all = (await ctx.db.query("aiUsageEvents").collect()) as UsageEventRow[];
		const events = all
			.filter(
				(event) =>
					(args.from === undefined || event.createdAt >= args.from) &&
					(args.to === undefined || event.createdAt <= args.to),
			)
			.sort((a, b) => b.createdAt - a.createdAt);

		const totals = {
			events: events.length,
			inputTokens: sumNullable(events.map((event) => event.inputTokens)),
			outputTokens: sumNullable(events.map((event) => event.outputTokens)),
			costMicros: events.length
				? events.reduce((sum, event) => sum + event.costMicros, 0)
				: "0",
		};

		const modelMap = new Map<
			string,
			{
				provider: string;
				model: string;
				events: number;
				inputTokens: number | null;
				outputTokens: number | null;
				costMicros: number | string | null;
			}
		>();
		for (const event of events) {
			const key = `${event.provider}\u0000${event.model}`;
			const existing = modelMap.get(key) ?? {
				provider: event.provider,
				model: event.model,
				events: 0,
				inputTokens: null,
				outputTokens: null,
				costMicros: 0,
			};
			existing.events += 1;
			existing.inputTokens =
				event.inputTokens === null
					? existing.inputTokens
					: (existing.inputTokens ?? 0) + event.inputTokens;
			existing.outputTokens =
				event.outputTokens === null
					? existing.outputTokens
					: (existing.outputTokens ?? 0) + event.outputTokens;
			existing.costMicros =
				(existing.costMicros as number) + event.costMicros;
			modelMap.set(key, existing);
		}
		const byModel = [...modelMap.values()].sort(
			(a, b) =>
				a.provider.localeCompare(b.provider) || a.model.localeCompare(b.model),
		);

		const dayMap = new Map<
			string,
			{
				date: string;
				events: number;
				inputTokens: number | null;
				outputTokens: number | null;
				costMicros: number;
			}
		>();
		for (const event of events) {
			const date = new Date(event.createdAt).toISOString().slice(0, 10);
			const existing = dayMap.get(date) ?? {
				date,
				events: 0,
				inputTokens: null,
				outputTokens: null,
				costMicros: 0,
			};
			existing.events += 1;
			existing.inputTokens =
				event.inputTokens === null
					? existing.inputTokens
					: (existing.inputTokens ?? 0) + event.inputTokens;
			existing.outputTokens =
				event.outputTokens === null
					? existing.outputTokens
					: (existing.outputTokens ?? 0) + event.outputTokens;
			existing.costMicros += event.costMicros;
			dayMap.set(date, existing);
		}
		const allDays = [...dayMap.values()].sort((a, b) =>
			b.date.localeCompare(a.date),
		);
		const byDate = allDays.slice(
			(datePage - 1) * pageSize,
			(datePage - 1) * pageSize + pageSize,
		);

		const users = new Map((await listAuthUsers(ctx)).map((user) => [user._id, user]));
		const userMap = new Map<
			string,
			{
				ownerId: string;
				name: string;
				email: string;
				events: number;
				inputTokens: number | null;
				outputTokens: number | null;
				costMicros: number;
			}
		>();
		for (const event of events) {
			const user = users.get(event.ownerId);
			if (!user) continue;
			const existing = userMap.get(event.ownerId) ?? {
				ownerId: event.ownerId,
				name: user.name,
				email: user.email,
				events: 0,
				inputTokens: null,
				outputTokens: null,
				costMicros: 0,
			};
			existing.events += 1;
			existing.inputTokens =
				event.inputTokens === null
					? existing.inputTokens
					: (existing.inputTokens ?? 0) + event.inputTokens;
			existing.outputTokens =
				event.outputTokens === null
					? existing.outputTokens
					: (existing.outputTokens ?? 0) + event.outputTokens;
			existing.costMicros += event.costMicros;
			userMap.set(event.ownerId, existing);
		}
		const allUserRows = [...userMap.values()].sort(
			(a, b) => b.events - a.events || a.email.localeCompare(b.email),
		);
		const byUser = allUserRows.slice(
			(userPage - 1) * pageSize,
			(userPage - 1) * pageSize + pageSize,
		);

		const outcomeMap = new Map<
			string,
			{ outcome: string; events: number; costMicros: number }
		>();
		for (const event of events) {
			const existing = outcomeMap.get(event.outcome) ?? {
				outcome: event.outcome,
				events: 0,
				costMicros: 0,
			};
			existing.events += 1;
			existing.costMicros += event.costMicros;
			outcomeMap.set(event.outcome, existing);
		}
		const byOutcome = [...outcomeMap.values()]
			.sort((a, b) => a.outcome.localeCompare(b.outcome))
			.slice(0, 20);

		return {
			totals,
			byModel,
			byDate,
			byUser,
			byOutcome,
			datePage,
			userPage,
			pageSize,
			dateTotal: allDays.length,
			userTotal: allUserRows.length,
		};
	},
});

export const dataSummary = query({
	args: {},
	handler: async (ctx) => {
		await requireAdmin(ctx);
		const users = await listAuthUsers(ctx);
		const documents = await ctx.db.query("documents").collect();
		const presets = await ctx.db.query("presets").collect();
		const events = await ctx.db.query("aiUsageEvents").collect();
		const enabled = presets.filter((preset) => preset.enabled).length;
		return {
			users: users.length,
			documents: documents.length,
			presets: presets.length,
			enabledPresets: enabled,
			disabledPresets: presets.length - enabled,
			aiRequests: events.length,
		};
	},
});

export const listDocuments = query({
	args: pageValidator,
	handler: async (ctx, args) => {
		await requireAdmin(ctx);
		const { offset, pageSize } = pageArgs(args);
		const rows = await ctx.db.query("documents").collect();
		const users = new Map((await listAuthUsers(ctx)).map((user) => [user._id, user]));
		const sorted = rows.sort((a, b) => b.updatedAt - a.updatedAt);
		const items = sorted.slice(offset, offset + pageSize).map((row) => {
			const owner = users.get(row.ownerId);
			return {
				id: row._id,
				ownerId: row.ownerId,
				ownerName: owner?.name ?? "",
				ownerEmail: owner?.email ?? "",
				type: row.type as DocumentType,
				title: row.title,
				createdAt: row.createdAt,
				updatedAt: row.updatedAt,
			};
		});
		return {
			items,
			total: rows.length,
			page: args.page,
			pageSize: args.pageSize,
		};
	},
});

export const deleteDocument = mutation({
	args: { id: v.string() },
	handler: async (ctx, args) => {
		await requireAdmin(ctx);
		const id = ctx.db.normalizeId("documents", args.id);
		if (!id) convexFail("NOT_FOUND", "Admin target not found.");
		const row = await ctx.db.get(id);
		if (!row) convexFail("NOT_FOUND", "Admin target not found.");
		await ctx.db.delete(id);
		return { deleted: true };
	},
});

function presetShape(row: {
	_id: string;
	slug: string;
	title: string;
	description: string;
	type: "cover_page" | "index_sheet";
	data: unknown;
	enabled: boolean;
	createdBy?: string | null;
	updatedBy?: string | null;
	createdAt: number;
	updatedAt: number;
}) {
	return {
		id: row._id,
		slug: row.slug,
		title: row.title,
		description: row.description,
		type: row.type,
		data: row.data,
		enabled: row.enabled,
		createdBy: row.createdBy ?? null,
		updatedBy: row.updatedBy ?? null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	};
}

export const listPresets = query({
	args: pageValidator,
	handler: async (ctx, args) => {
		await requireAdmin(ctx);
		const { offset, pageSize } = pageArgs(args);
		const rows = await ctx.db.query("presets").collect();
		const sorted = rows.sort(
			(a, b) => a.title.localeCompare(b.title) || a._id.localeCompare(b._id),
		);
		return {
			items: sorted.slice(offset, offset + pageSize).map(presetShape),
			total: rows.length,
			page: args.page,
			pageSize: args.pageSize,
		};
	},
});

export const createPreset = mutation({
	args: {
		slug: v.string(),
		title: v.string(),
		description: v.string(),
		type: v.union(v.literal("cover_page"), v.literal("index_sheet")),
		data: v.any(),
		enabled: v.boolean(),
	},
	handler: async (ctx, args) => {
		const actor = await requireAdmin(ctx);
		const input = parseOrFail(PresetWriteSchema, args);
		const existing = await ctx.db
			.query("presets")
			.withIndex("by_slug", (q) => q.eq("slug", input.slug))
			.first();
		if (existing) convexFail("CONFLICT", "Preset slug already exists.");
		const now = Date.now();
		const id = await ctx.db.insert("presets", {
			slug: input.slug,
			title: input.title,
			description: input.description,
			type: input.type,
			data: input.data,
			enabled: input.enabled,
			createdBy: actor.id,
			updatedBy: actor.id,
			createdAt: now,
			updatedAt: now,
		});
		const row = await ctx.db.get(id);
		if (!row) throw new Error("Preset insert did not return a row.");
		return presetShape(row);
	},
});

export const updatePreset = mutation({
	args: {
		id: v.string(),
		slug: v.string(),
		title: v.string(),
		description: v.string(),
		type: v.union(v.literal("cover_page"), v.literal("index_sheet")),
		data: v.any(),
		enabled: v.boolean(),
	},
	handler: async (ctx, args) => {
		const actor = await requireAdmin(ctx);
		const input = parseOrFail(PresetWriteSchema, args);
		const presetId = ctx.db.normalizeId("presets", args.id);
		if (!presetId) convexFail("NOT_FOUND", "Admin target not found.");
		const row = await ctx.db.get(presetId);
		if (!row) convexFail("NOT_FOUND", "Admin target not found.");
		const conflict = await ctx.db
			.query("presets")
			.withIndex("by_slug", (q) => q.eq("slug", input.slug))
			.first();
		if (conflict && conflict._id !== presetId) {
			convexFail("CONFLICT", "Preset slug already exists.");
		}
		await ctx.db.patch(presetId, {
			slug: input.slug,
			title: input.title,
			description: input.description,
			type: input.type,
			data: input.data,
			enabled: input.enabled,
			updatedBy: actor.id,
			updatedAt: Date.now(),
		});
		const updated = await ctx.db.get(presetId);
		if (!updated) convexFail("NOT_FOUND", "Admin target not found.");
		return presetShape(updated);
	},
});

export const setPresetEnabled = mutation({
	args: { id: v.string(), enabled: v.boolean() },
	handler: async (ctx, args) => {
		const actor = await requireAdmin(ctx);
		const presetId = ctx.db.normalizeId("presets", args.id);
		if (!presetId) convexFail("NOT_FOUND", "Admin target not found.");
		const row = await ctx.db.get(presetId);
		if (!row) convexFail("NOT_FOUND", "Admin target not found.");
		await ctx.db.patch(presetId, {
			enabled: args.enabled,
			updatedBy: actor.id,
			updatedAt: Date.now(),
		});
		const updated = await ctx.db.get(presetId);
		if (!updated) convexFail("NOT_FOUND", "Admin target not found.");
		return presetShape(updated);
	},
});

export const deletePreset = mutation({
	args: { id: v.string() },
	handler: async (ctx, args) => {
		await requireAdmin(ctx);
		const presetId = ctx.db.normalizeId("presets", args.id);
		if (!presetId) convexFail("NOT_FOUND", "Admin target not found.");
		const row = await ctx.db.get(presetId);
		if (!row) convexFail("NOT_FOUND", "Admin target not found.");
		await ctx.db.delete(presetId);
		return { deleted: true };
	},
});
