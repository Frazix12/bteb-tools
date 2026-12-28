import { errorCode } from "#/lib/convex-error";

export function isPresetNotFoundError(error: unknown): boolean {
	return errorCode(error) === "NOT_FOUND";
}
