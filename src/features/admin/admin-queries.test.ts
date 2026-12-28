import { describe, expect, test, vi } from "vitest";

import {
	invalidateAdminDocuments,
	invalidateAdminSummary,
	invalidateAdminUsage,
	invalidateAdminUsers,
} from "./admin-queries";

describe("targeted admin invalidation", () => {
	test.each([
		["users", invalidateAdminUsers, ["convexQuery", "admin:listUsers"]],
		["usage", invalidateAdminUsage, ["convexQuery", "admin:usageSummary"]],
		[
			"documents",
			invalidateAdminDocuments,
			["convexQuery", "admin:listDocuments"],
		],
		["summary", invalidateAdminSummary, ["convexQuery", "admin:dataSummary"]],
	] as const)("invalidates only %s", async (_, invalidate, queryKey) => {
		const queryClient = { invalidateQueries: vi.fn(async () => undefined) };
		await invalidate(queryClient as never);
		expect(queryClient.invalidateQueries).toHaveBeenCalledOnce();
		expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey });
	});
});
