import { useConvex } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
	AdminMessage,
	AdminPageError,
	AdminPageHeader,
	AdminPageLoading,
} from "#/features/admin/admin-page";
import {
	adminAiKeysOptions,
	invalidateAdminAiKeys,
} from "#/features/admin/admin-queries";
import { AiKeysPanel } from "#/features/admin/ai-keys-panel";
import type { AdminAiKey } from "#/features/admin/types";
import { useAdminMutation } from "#/features/admin/use-admin-mutation";
import { api } from "../../../../convex/_generated/api";

type AiKeyAction =
	| { type: "create"; label: string; apiKey: string }
	| { type: "replace"; id: string; apiKey: string }
	| { type: "toggle"; id: string; enabled: boolean }
	| { type: "delete"; id: string }
	| { type: "validate"; id: string }
	| { type: "validateAll" };

export const Route = createFileRoute("/_auth/admin/ai-keys")({
	component: AiKeysRoute,
});

function AiKeysRoute() {
	const convex = useConvex();
	const keys = useQuery(adminAiKeysOptions());
	const action = useAdminMutation({
		mutationFn: (action: AiKeyAction) => {
			switch (action.type) {
				case "create":
					return convex.action(api.aiKeys.createKey, {
						label: action.label,
						apiKey: action.apiKey,
					});
				case "replace":
					return convex.action(api.aiKeys.replaceKey, {
						id: action.id,
						apiKey: action.apiKey,
					});
				case "toggle":
					return convex.mutation(api.aiKeysData.setEnabled, {
						id: action.id,
						enabled: action.enabled,
					});
				case "delete":
					return convex.mutation(api.aiKeysData.deleteKey, { id: action.id });
				case "validate":
					return convex.action(api.aiKeys.validateKey, { id: action.id });
				case "validateAll":
					return convex.action(api.aiKeys.validateAllKeys, {});
			}
		},
		invalidate: invalidateAdminAiKeys,
		successMessage: "AI key changes saved.",
	});
	const toggle = (key: AdminAiKey, enabled: boolean) =>
		action.mutate({ type: "toggle", id: key.id, enabled });
	return (
		<div className="page-wrap grid gap-6 py-8 sm:py-10">
			<AdminPageHeader
				title="AI keys"
				description="Manage and validate Gemini credentials securely."
			/>
			{action.message && <AdminMessage message={action.message} />}
			{keys.isPending ? (
				<AdminPageLoading />
			) : keys.isError || !keys.data ? (
				<AdminPageError onRetry={() => void keys.refetch()} />
			) : (
				<AiKeysPanel
					keys={keys.data}
					pending={action.isPending}
					onCreate={(label, apiKey) =>
						action.mutate({ type: "create", label, apiKey })
					}
					onReplace={(id, apiKey) =>
						action.mutate({ type: "replace", id, apiKey })
					}
					onToggle={toggle}
					onDelete={(id) => action.mutate({ type: "delete", id })}
					onValidate={(id) => action.mutate({ type: "validate", id })}
					onValidateAll={() => action.mutate({ type: "validateAll" })}
				/>
			)}
		</div>
	);
}
