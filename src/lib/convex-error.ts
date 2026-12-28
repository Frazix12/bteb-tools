export type NormalizedConvexError = Error & {
	code?: string;
	data?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

export function errorCode(error: unknown): string | null {
	if (!isRecord(error)) return null;
	if (typeof error.code === "string") return error.code;
	const data = error.data;
	if (isRecord(data) && typeof data.code === "string") return data.code;
	return null;
}

export function errorMessage(error: unknown, fallback: string): string {
	if (!(error instanceof Error)) return fallback;
	const data = isRecord(error) ? error.data : undefined;
	if (isRecord(data) && typeof data.message === "string" && data.message)
		return data.message;
	return error.message || fallback;
}

export function normalizeConvexError(error: unknown): NormalizedConvexError {
	if (!isRecord(error)) {
		return error instanceof Error
			? (error as NormalizedConvexError)
			: (new Error(String(error)) as NormalizedConvexError);
	}
	const data = error.data;
	const original = error instanceof Error ? error : new Error(String(error));
	if (!isRecord(data)) return original as NormalizedConvexError;
	const message =
		typeof data.message === "string" && data.message
			? data.message
			: original.message;
	const normalized = new Error(message, {
		cause: original,
	}) as NormalizedConvexError;
	normalized.name = original.name;
	normalized.data = data;
	if (typeof data.code === "string") normalized.code = data.code;
	return normalized;
}
