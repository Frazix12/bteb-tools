import { v } from "convex/values";
import { documentPresets } from "../src/features/presets/seed-data";
import {
	CoverPageDataSchema,
	IndexSheetDataSchema,
} from "../src/features/documents/schema";
import { internalMutation, query } from "./_generated/server";
import { convexFail } from "./lib/auth";

const documentType = v.union(v.literal("index_sheet"), v.literal("cover_page"));

export const list = query({
	args: {},
	handler: async (ctx) => {
		const rows = await ctx.db
			.query("presets")
			.withIndex("by_enabled_type", (q) => q.eq("enabled", true))
			.collect();
		return rows
			.sort((a, b) => a.title.localeCompare(b.title))
			.map(({ slug, title, description, type }) => ({
				slug,
				title,
				description,
				type,
			}));
	},
});

export const getEnabled = query({
	args: { slug: v.string(), type: documentType },
	handler: async (ctx, args) => {
		const slug = args.slug.trim();
		if (!slug) convexFail("BAD_REQUEST", "Slug is required.");
		const row = await ctx.db
			.query("presets")
			.withIndex("by_slug", (q) => q.eq("slug", slug))
			.first();
		if (!row || !row.enabled || row.type !== args.type) {
			convexFail("NOT_FOUND", "Preset not found.");
		}
		const data =
			args.type === "cover_page"
				? CoverPageDataSchema.parse(row.data)
				: IndexSheetDataSchema.parse(row.data);
		return {
			id: row._id,
			slug: row.slug,
			title: row.title,
			description: row.description,
			type: row.type,
			data,
			enabled: row.enabled,
		};
	},
});

export const seed = internalMutation({
	args: {},
	handler: async (ctx) => {
		const now = Date.now();
		for (const preset of documentPresets) {
			const existing = await ctx.db
				.query("presets")
				.withIndex("by_slug", (q) => q.eq("slug", preset.slug))
				.first();
			if (existing) {
				await ctx.db.patch(existing._id, {
					title: preset.title,
					description: preset.description,
					type: preset.type,
					data: preset.data,
					enabled: true,
					updatedAt: now,
				});
			} else {
				await ctx.db.insert("presets", {
					slug: preset.slug,
					title: preset.title,
					description: preset.description,
					type: preset.type,
					data: preset.data,
					enabled: true,
					createdBy: null,
					updatedBy: null,
					createdAt: now,
					updatedAt: now,
				});
			}
		}
	},
});
