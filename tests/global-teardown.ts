import { execFileSync } from "node:child_process";
import { config } from "dotenv";
import { AUTH_FIXTURE } from "./auth-fixture";

config({ path: [".env.local", ".env"] });

export default async function globalTeardown() {
	execFileSync(
		"bun",
		[
			"x",
			"convex",
			"run",
			"testing:deletePlaywright",
			JSON.stringify({ suffix: AUTH_FIXTURE.emailSuffix }),
		],
		{ stdio: "inherit", env: process.env },
	);
}
