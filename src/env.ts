import { createEnv } from "@t3-oss/env-core";
import { clientEnvSchema, serverEnvSchema } from "#/env-schema";

export { clientEnvSchema, serverEnvSchema } from "#/env-schema";

export const env = createEnv({
	server: serverEnvSchema,
	clientPrefix: "VITE_",
	client: clientEnvSchema,
	runtimeEnv: { ...import.meta.env, ...process.env },
	emptyStringAsUndefined: true,
});
