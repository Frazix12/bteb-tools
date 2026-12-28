import { v } from "convex/values";
import { components } from "./_generated/api";
import { internalMutation } from "./_generated/server";

const fixtureDocumentData = {
	schemaVersion: 1,
	exportedAt: "2026-07-10T00:00:00.000Z",
	title: "INDEX",
	rowsPerPage: 10,
	showPageNo: true,
	entries: [
		{
			name: "Playwright fixture experiment",
			issueDate: "",
			submitDate: "",
			pageNo: "2",
		},
	],
};

export const seedPlaywright = internalMutation({
	args: {
		fixtures: v.array(
			v.object({
				name: v.string(),
				email: v.string(),
				role: v.string(),
				token: v.string(),
				expiresAt: v.number(),
				withDocument: v.boolean(),
			}),
		),
	},
	returns: v.array(v.object({ email: v.string(), userId: v.string() })),
	handler: async (ctx, args) => {
		const seeded = [];
		for (const fixture of args.fixtures) {
			const { userId } = await ctx.runMutation(
				components.betterAuth.users.seedSession,
				{
					name: fixture.name,
					email: fixture.email,
					role: fixture.role,
					token: fixture.token,
					expiresAt: fixture.expiresAt,
				},
			);
			if (fixture.withDocument) {
				const now = Date.now();
				await ctx.db.insert("documents", {
					ownerId: userId,
					type: "index_sheet",
					title: "Playwright fixture document",
					data: fixtureDocumentData,
					logoDataUrl: null,
					createdAt: now,
					updatedAt: now,
				});
			}
			seeded.push({ email: fixture.email, userId });
		}
		return seeded;
	},
});

export const deletePlaywright = internalMutation({
	args: { suffix: v.string() },
	returns: v.number(),
	handler: async (ctx, args) => {
		const users = await ctx.runQuery(components.betterAuth.users.list, {});
		const fixtureIds = users
			.filter((user) => user.email.endsWith(args.suffix))
			.map((user) => user._id);
		for (const ownerId of fixtureIds) {
			const documents = await ctx.db
				.query("documents")
				.withIndex("by_owner_updated", (q) => q.eq("ownerId", ownerId))
				.collect();
			for (const document of documents) {
				await ctx.db.delete(document._id);
			}
			const usage = await ctx.db
				.query("aiUsageEvents")
				.withIndex("by_owner_created", (q) => q.eq("ownerId", ownerId))
				.collect();
			for (const event of usage) {
				await ctx.db.delete(event._id);
			}
			const limits = await ctx.db
				.query("autofillRateLimits")
				.withIndex("by_owner_attempted", (q) => q.eq("ownerId", ownerId))
				.collect();
			for (const limit of limits) {
				await ctx.db.delete(limit._id);
			}
		}
		await ctx.runMutation(components.betterAuth.users.deleteByEmailSuffix, {
			suffix: args.suffix,
		});
		return fixtureIds.length;
	},
});
