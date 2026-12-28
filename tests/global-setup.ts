import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { serializeSignedCookie } from "better-call";
import { config } from "dotenv";
import { AUTH_FIXTURE } from "./auth-fixture";

config({ path: [".env.local", ".env"] });

const convexArgs = (name: string, args?: unknown) => [
	"x",
	"convex",
	"run",
	name,
	...(args === undefined ? [] : [JSON.stringify(args)]),
];

export default async function globalSetup() {
	const authSecret = process.env.BETTER_AUTH_SECRET;
	if (!authSecret || authSecret.length < 32) {
		throw new Error(
			"BETTER_AUTH_SECRET (at least 32 characters) is required for Playwright setup",
		);
	}

	execFileSync("bun", ["run", "db:seed"], { stdio: "inherit", env: process.env });
	execFileSync(
		"bun",
		convexArgs("testing:deletePlaywright", { suffix: AUTH_FIXTURE.emailSuffix }),
		{ stdio: "inherit", env: process.env },
	);

	const expiration = Date.now() + 60 * 60 * 1000;
	const fixtures = [
		{
			name: "Playwright admin",
			email: AUTH_FIXTURE.adminEmail,
			role: "admin",
			token: randomBytes(24).toString("hex"),
			expiresAt: expiration,
			withDocument: false,
			path: AUTH_FIXTURE.adminState,
		},
		{
			name: "Playwright user",
			email: AUTH_FIXTURE.userEmail,
			role: "user",
			token: randomBytes(24).toString("hex"),
			expiresAt: expiration,
			withDocument: true,
			path: AUTH_FIXTURE.userState,
		},
	] as const;

	execFileSync(
		"bun",
		convexArgs("testing:seedPlaywright", {
			fixtures: fixtures.map(({ path: _path, ...fixture }) => fixture),
		}),
		{ stdio: "inherit", env: process.env },
	);

	await mkdir("test-results/auth", { recursive: true });
	for (const fixture of fixtures) {
		const serialized = await serializeSignedCookie(
			"better-auth.session_token",
			fixture.token,
			authSecret,
			{ httpOnly: true, path: "/", sameSite: "lax" },
		);
		const value = serialized.slice(
			serialized.indexOf("=") + 1,
			serialized.indexOf(";"),
		);
		await writeFile(
			fixture.path,
			JSON.stringify({
				cookies: [
					{
						name: "better-auth.session_token",
						value,
						domain: "127.0.0.1",
						path: "/",
						httpOnly: true,
						secure: false,
						sameSite: "Lax",
					},
				],
				origins: [],
			}),
		);
	}
}
