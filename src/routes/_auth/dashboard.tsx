import { useConvex } from "@convex-dev/react-query";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { requireSession } from "#/features/auth/require-session";
import { DashboardView } from "#/features/dashboard/dashboard-view";
import {
	documentCacheActions,
	documentListOptions,
} from "#/features/documents/queries";
import { errorMessage, normalizeConvexError } from "#/lib/convex-error";
import { api } from "../../../convex/_generated/api";

export const Route = createFileRoute("/_auth/dashboard")({
	beforeLoad: ({ location }) => requireSession(location.href),
	component: Dashboard,
});

function fallbackErrorMessage(error: unknown, fallback: string) {
	return errorMessage(error, fallback);
}

function Dashboard() {
	const queryClient = useQueryClient();
	const convex = useConvex();
	const cache = documentCacheActions(queryClient);
	const documentsQuery = useQuery(documentListOptions());
	const duplicate = useMutation({
		mutationFn: async (input: { id: string }) => {
			try {
				return await convex.mutation(api.documents.duplicate, input);
			} catch (error) {
				throw normalizeConvexError(error);
			}
		},
		onSuccess: () => cache.listChanged(),
	});
	const remove = useMutation({
		mutationFn: async (input: { id: string }) => {
			try {
				return await convex.mutation(api.documents.remove, input);
			} catch (error) {
				throw normalizeConvexError(error);
			}
		},
		onSuccess: (document) => cache.removed(document.id, document.type),
	});
	const actionError = duplicate.error ?? remove.error;

	return (
		<DashboardView
			actionError={
				actionError
					? fallbackErrorMessage(actionError, "The document action failed.")
					: null
			}
			documents={documentsQuery.data ?? []}
			error={
				documentsQuery.error
					? fallbackErrorMessage(
							documentsQuery.error,
							"Documents could not be loaded.",
						)
					: null
			}
			isLoading={documentsQuery.isLoading}
			onDelete={(id) => {
				remove.mutate({ id });
			}}
			onDuplicate={(id) => duplicate.mutate({ id })}
			onRetry={() => void documentsQuery.refetch()}
			pendingDeleteId={remove.isPending ? (remove.variables?.id ?? null) : null}
			pendingDuplicateId={
				duplicate.isPending ? (duplicate.variables?.id ?? null) : null
			}
		/>
	);
}
