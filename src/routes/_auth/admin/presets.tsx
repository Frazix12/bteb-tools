import { useConvex } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
	AdminMessage,
	AdminPageError,
	AdminPageHeader,
	AdminPageLoading,
} from "#/features/admin/admin-page";
import {
	adminPresetsOptions,
	invalidateAdminPresets,
	invalidateAdminSummary,
} from "#/features/admin/admin-queries";
import { PresetsPanel } from "#/features/admin/presets-panel";
import type { AdminPreset, PresetInput } from "#/features/admin/types";
import { useAdminMutation } from "#/features/admin/use-admin-mutation";
import { documentListOptions } from "#/features/documents/queries";
import { api } from "../../../../convex/_generated/api";

type PresetAction =
	| { type: "create"; value: PresetInput }
	| { type: "update"; id: string; value: PresetInput }
	| { type: "toggle"; id: string; enabled: boolean }
	| { type: "delete"; id: string };

export const Route = createFileRoute("/_auth/admin/presets")({
	component: PresetsRoute,
});

function PresetsRoute() {
	const [page, setPage] = useState(1);
	const convex = useConvex();
	const presets = useQuery(adminPresetsOptions(page));
	const documents = useQuery(documentListOptions());
	const action = useAdminMutation({
		mutationFn: (action: PresetAction) => {
			switch (action.type) {
				case "create":
					return convex.mutation(api.admin.createPreset, action.value);
				case "update":
					return convex.mutation(api.admin.updatePreset, {
						id: action.id,
						...action.value,
					});
				case "toggle":
					return convex.mutation(api.admin.setPresetEnabled, {
						id: action.id,
						enabled: action.enabled,
					});
				case "delete":
					return convex.mutation(api.admin.deletePreset, { id: action.id });
			}
		},
		invalidate: async (client) => {
			await Promise.all([
				invalidateAdminPresets(client),
				invalidateAdminSummary(client),
			]);
		},
		successMessage: "Preset changes saved.",
	});
	return (
		<div className="page-wrap grid gap-6 py-8 sm:py-10">
			<AdminPageHeader
				title="Presets"
				description="Create and maintain reusable document starting points."
			/>
			{action.message && <AdminMessage message={action.message} />}
			{presets.isPending ? (
				<AdminPageLoading />
			) : presets.isError || !presets.data ? (
				<AdminPageError onRetry={() => void presets.refetch()} />
			) : (
				<PresetsPanel
					data={presets.data}
					savedDocuments={documents.data ?? []}
					pending={action.isPending}
					message={action.message}
					onSave={(value, id) =>
						action.mutate(
							id ? { type: "update", id, value } : { type: "create", value },
						)
					}
					onToggle={(preset: AdminPreset, enabled) =>
						action.mutate({ type: "toggle", id: preset.id, enabled })
					}
					onDelete={(id) => action.mutate({ type: "delete", id })}
					onPage={(_, next) => setPage(next)}
				/>
			)}
		</div>
	);
}
