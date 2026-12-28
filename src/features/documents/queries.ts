import { convexQuery } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { api } from "../../../convex/_generated/api";

import { createDocumentCacheActions } from "./query-cache";
import type { DocumentType } from "./types";

export const documentListOptions = () => convexQuery(api.documents.list, {});
export const documentOptions = (id: string, type: DocumentType) =>
	convexQuery(api.documents.get, { id, type });
export const skippedDocumentOptions = () =>
	convexQuery(api.documents.get, "skip");

export function documentCacheActions(queryClient: QueryClient) {
	return createDocumentCacheActions(queryClient, {
		list: documentListOptions().queryKey,
		detail: (id, type) => documentOptions(id, type).queryKey,
	});
}
