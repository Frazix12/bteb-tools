import { describe, expect, test } from "vitest";
import { z } from "zod";
import { clientEnvSchema } from "./env-schema";

const schema = z.object(clientEnvSchema);

describe("client environment schema", () => {
	test("accepts Convex deployment URLs", () => {
		expect(
			schema.safeParse({
				VITE_CONVEX_URL: "https://example.convex.cloud",
				VITE_CONVEX_SITE_URL: "https://example.convex.site",
			}).success,
		).toBe(true);
	});

	test("requires valid Convex URLs", () => {
		expect(
			schema.safeParse({
				VITE_CONVEX_URL: "not-a-url",
				VITE_CONVEX_SITE_URL: "https://example.convex.site",
			}).success,
		).toBe(false);
	});
});
