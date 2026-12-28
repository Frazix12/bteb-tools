import type { GenericCtx } from "@convex-dev/better-auth";
import { ConvexError } from "convex/values";
import type { DataModel } from "../_generated/dataModel";
import { authComponent } from "../auth";

export type PublicUser = {
	id: string;
	name: string;
	email: string;
	image: string | null;
	role: "user" | "admin";
};

export async function getOptionalUser(
	ctx: GenericCtx<DataModel>,
): Promise<PublicUser | null> {
	const user = await authComponent.safeGetAuthUser(ctx);
	if (!user) return null;
	return {
		id: user._id,
		name: user.name ?? "",
		email: user.email,
		image: user.image ?? null,
		role: user.role === "admin" ? "admin" : "user",
	};
}

export async function requireUser(
	ctx: GenericCtx<DataModel>,
): Promise<PublicUser> {
	const user = await getOptionalUser(ctx);
	if (!user) {
		throw new ConvexError({
			code: "UNAUTHORIZED",
			message: "Authentication required.",
		});
	}
	return user;
}

export async function requireAdmin(
	ctx: GenericCtx<DataModel>,
): Promise<PublicUser> {
	const user = await requireUser(ctx);
	if (user.role !== "admin") {
		throw new ConvexError({ code: "FORBIDDEN", message: "FORBIDDEN" });
	}
	return user;
}

export function convexFail(
	code: string,
	message: string,
	extra: Record<string, unknown> = {},
): never {
	throw new ConvexError({ code, message, ...extra });
}
