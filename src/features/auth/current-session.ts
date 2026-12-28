import { createServerFn } from "@tanstack/react-start";
import { fetchAuthQuery } from "#/lib/auth-server";
import { api } from "../../../convex/_generated/api";

export const getCurrentSession = createServerFn({ method: "GET" }).handler(
	async () => {
		const user = await fetchAuthQuery(api.auth.currentUser, {});
		return user ? { user } : null;
	},
);
