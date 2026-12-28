import { z } from "zod";

export const serverEnvSchema = {};

export const clientEnvSchema = {
	VITE_APP_TITLE: z.string().min(1).optional(),
	VITE_CONVEX_URL: z.string().url(),
	VITE_CONVEX_SITE_URL: z.string().url(),
	VITE_SITE_URL: z.string().url().optional(),
};
