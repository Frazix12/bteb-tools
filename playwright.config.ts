import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
	testDir: "./tests",
	globalSetup: "./tests/global-setup.ts",
	globalTeardown: "./tests/global-teardown.ts",
	fullyParallel: true,
	expect: { timeout: 20_000 },
	timeout: 60_000,
	use: {
		baseURL: "http://127.0.0.1:3100",
		...devices["Desktop Chrome"],
	},
	webServer: {
		command: "bun x vite dev --host 127.0.0.1 --port 3100",
		url: "http://127.0.0.1:3100/visual-fixtures",
		reuseExistingServer: false,
	},
});
