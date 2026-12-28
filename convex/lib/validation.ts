import { z } from "zod";
import { CoverPageDataSchema, IndexSheetDataSchema } from "../../src/features/documents/schema";
import { convexFail } from "./auth";

export const PageInputSchema = z.object({
	page: z.number().int().min(1),
	pageSize: z.number().int().min(1).max(100),
});

export const IdInputSchema = z.object({ id: z.string().min(1) });

export const DocumentTypeSchema = z.enum(["index_sheet", "cover_page"]);

export const DocumentWriteSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("index_sheet"),
		title: z.string().trim().min(1).max(200),
		data: IndexSheetDataSchema,
		logoDataUrl: z.null(),
	}),
	z.object({
		type: z.literal("cover_page"),
		title: z.string().trim().min(1).max(200),
		data: CoverPageDataSchema,
		logoDataUrl: z.union([z.string(), z.null()]),
	}),
]);

export const PresetWriteSchema = z.discriminatedUnion("type", [
	z.object({
		slug: z
			.string()
			.trim()
			.min(1)
			.max(80)
			.regex(
				/^[a-z0-9]+(?:-[a-z0-9]+)*$/,
				"Use lowercase letters, numbers, and single hyphens.",
			),
		title: z.string().trim().min(1),
		description: z.string(),
		enabled: z.boolean(),
		type: z.literal("cover_page"),
		data: CoverPageDataSchema,
	}),
	z.object({
		slug: z
			.string()
			.trim()
			.min(1)
			.max(80)
			.regex(
				/^[a-z0-9]+(?:-[a-z0-9]+)*$/,
				"Use lowercase letters, numbers, and single hyphens.",
			),
		title: z.string().trim().min(1),
		description: z.string(),
		enabled: z.boolean(),
		type: z.literal("index_sheet"),
		data: IndexSheetDataSchema,
	}),
]);

export function parseOrFail<T>(schema: z.ZodType<T>, input: unknown): T {
	const result = schema.safeParse(input);
	if (result.success) return result.data;
	const fieldErrors: Record<string, string> = {};
	for (const issue of result.error.issues) {
		const field = issue.path[0];
		if (typeof field === "string" && !(field in fieldErrors)) {
			fieldErrors[field] = issue.message;
		}
	}
	convexFail("BAD_REQUEST", result.error.issues[0]?.message ?? "Invalid input.", {
		fieldErrors,
		issues: result.error.issues.map((issue) => ({
			path: issue.path,
			message: issue.message,
		})),
	});
}
