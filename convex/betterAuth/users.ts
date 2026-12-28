import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

const publicUser = v.object({
	_id: v.string(),
	name: v.string(),
	email: v.string(),
	image: v.union(v.string(), v.null()),
	role: v.string(),
	createdAt: v.number(),
});

function toPublicUser(row: {
	_id: string;
	name: string;
	email: string;
	image?: string | null;
	role: string;
	createdAt: number;
}) {
	return {
		_id: row._id,
		name: row.name,
		email: row.email,
		image: row.image ?? null,
		role: row.role,
		createdAt: row.createdAt,
	};
}

export const list = query({
	args: {},
	returns: v.array(publicUser),
	handler: async (ctx) => {
		const rows = await ctx.db.query("user").collect();
		return rows
			.sort((a, b) => a.createdAt - b.createdAt || a.email.localeCompare(b.email))
			.map(toPublicUser);
	},
});

export const getById = query({
	args: { id: v.string() },
	returns: v.union(v.null(), publicUser),
	handler: async (ctx, args) => {
		const id = ctx.db.normalizeId("user", args.id);
		if (!id) return null;
		const row = await ctx.db.get(id);
		return row ? toPublicUser(row) : null;
	},
});

export const setRole = mutation({
	args: { id: v.string(), role: v.string() },
	returns: v.null(),
	handler: async (ctx, args) => {
		if (args.role !== "user" && args.role !== "admin") {
			throw new Error("Invalid role.");
		}
		const id = ctx.db.normalizeId("user", args.id);
		if (!id) throw new Error("Admin target not found.");
		const row = await ctx.db.get(id);
		if (!row) throw new Error("Admin target not found.");
		await ctx.db.patch(id, { role: args.role, updatedAt: Date.now() });
		return null;
	},
});

export const seedSession = mutation({
	args: {
		name: v.string(),
		email: v.string(),
		role: v.string(),
		token: v.string(),
		expiresAt: v.number(),
	},
	returns: v.object({ userId: v.string() }),
	handler: async (ctx, args) => {
		const now = Date.now();
		const userId = await ctx.db.insert("user", {
			name: args.name,
			email: args.email,
			emailVerified: true,
			image: null,
			createdAt: now,
			updatedAt: now,
			role: args.role,
		});
		await ctx.db.insert("session", {
			expiresAt: args.expiresAt,
			token: args.token,
			createdAt: now,
			updatedAt: now,
			userId,
		});
		return { userId };
	},
});

export const deleteByEmailSuffix = mutation({
	args: { suffix: v.string() },
	returns: v.number(),
	handler: async (ctx, args) => {
		const users = await ctx.db.query("user").collect();
		const matches = users.filter((user) => user.email.endsWith(args.suffix));
		for (const user of matches) {
			const sessions = await ctx.db
				.query("session")
				.withIndex("userId", (q) => q.eq("userId", user._id))
				.collect();
			for (const session of sessions) {
				await ctx.db.delete(session._id);
			}
			await ctx.db.delete(user._id);
		}
		return matches.length;
	},
});
