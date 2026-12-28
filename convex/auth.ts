import { createClient } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import type { GenericCtx } from "@convex-dev/better-auth";
import { betterAuth, type BetterAuthOptions } from "better-auth/minimal";
import { v } from "convex/values";
import authConfig from "./auth.config";
import authSchema from "./betterAuth/schema";
import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { query } from "./_generated/server";

const defaultBootstrapAdminEmail = "frazixgaming22@gmail.com";

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const authComponent = createClient<DataModel, typeof authSchema>(
	components.betterAuth,
	{
		local: {
			schema: authSchema,
		},
	},
);

export const createAuthOptions = (
	ctx: GenericCtx<DataModel>,
): BetterAuthOptions => {
	const siteUrl = process.env.SITE_URL;
	const bootstrapEmail = normalizeEmail(
		process.env.BOOTSTRAP_ADMIN_EMAIL || defaultBootstrapAdminEmail,
	);

	return {
		baseURL: siteUrl,
		secret: process.env.BETTER_AUTH_SECRET,
		database: authComponent.adapter(ctx),
		socialProviders: {
			google: {
				clientId: process.env.GOOGLE_CLIENT_ID ?? "",
				clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
			},
		},
		user: {
			additionalFields: {
				role: {
					type: "string",
					defaultValue: "user",
					input: false,
				},
			},
		},
		databaseHooks: {
			user: {
				create: {
					before: async (user) => {
						const email = normalizeEmail(user.email);
						return {
							data: {
								...user,
								email,
								role: email === bootstrapEmail ? "admin" : "user",
							},
						};
					},
				},
			},
		},
		plugins: [convex({ authConfig })],
	} satisfies BetterAuthOptions;
};

export const createAuth = (ctx: GenericCtx<DataModel>) =>
	betterAuth(createAuthOptions(ctx));

export const currentUser = query({
	args: {},
	returns: v.union(
		v.null(),
		v.object({
			id: v.string(),
			name: v.string(),
			email: v.string(),
			image: v.union(v.string(), v.null()),
			role: v.string(),
		}),
	),
	handler: async (ctx) => {
		const user = await authComponent.safeGetAuthUser(ctx);
		if (!user) return null;
		return {
			id: user._id,
			name: user.name,
			email: user.email,
			image: user.image ?? null,
			role: user.role === "admin" ? "admin" : "user",
		};
	},
});
