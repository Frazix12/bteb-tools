import { useConvex } from "@convex-dev/react-query";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { createBlankCoverPage } from "#/features/cover-page/defaults";
import { inlineLogoStorage } from "#/features/cover-page/logo-storage";
import {
	documentCacheActions,
	documentOptions,
	skippedDocumentOptions,
} from "#/features/documents/queries";
import type {
	CoverPageData,
	IndexSheetData,
} from "#/features/documents/schema";
import { createBlankIndexSheet } from "#/features/index-sheet/defaults";
import { normalizeConvexError } from "#/lib/convex-error";
import { api } from "../../../convex/_generated/api";

const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime();
const validDate = (value: unknown) =>
	typeof value === "string" && isoDate.safeParse(value).success ? value : "";
const validDateTime = (value: unknown) =>
	typeof value === "string" && isoDateTime.safeParse(value).success
		? value
		: new Date().toISOString();

export function prepareIndexSheetWrite(data: Partial<IndexSheetData>) {
	const base = createBlankIndexSheet();
	const normalizedData = {
		...base,
		...data,
		exportedAt: validDateTime(data.exportedAt),
		title: data.title?.trim() || "INDEX",
		rowsPerPage: 10 as const,
		showPageNo: Boolean(data.showPageNo),
		entries: (data.entries ?? []).map((entry) => ({
			name: entry.name ?? "",
			issueDate: validDate(entry.issueDate),
			submitDate: validDate(entry.submitDate),
			pageNo: entry.pageNo ?? "",
		})),
	};
	return {
		type: "index_sheet" as const,
		title: normalizedData.title,
		data: normalizedData,
		logoDataUrl: null,
	};
}

export function prepareCoverPageWrite(data: Partial<CoverPageData>) {
	const base = createBlankCoverPage();
	const draft = {
		...base,
		...data,
		exportedAt: validDateTime(data.exportedAt),
		type: "cover-page" as const,
		docType: data.docType?.trim() || "Cover Page",
		submittedBy: { ...base.submittedBy, ...data.submittedBy },
		submittedTo: { ...base.submittedTo, ...data.submittedTo },
	};
	const storedLogo = inlineLogoStorage.normalize(draft.logoDataUrl);
	const normalizedData = inlineLogoStorage.toDocumentData(draft, storedLogo);
	return {
		type: "cover_page" as const,
		title: draft.docType,
		data: normalizedData,
		logoDataUrl: storedLogo,
	};
}

export function useIndexSheetDocument(id?: string) {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const convex = useConvex();
	const cache = documentCacheActions(queryClient);
	const documentQuery = useQuery({
		...(id ? documentOptions(id, "index_sheet") : skippedDocumentOptions()),
		retry: false,
	});
	const create = useMutation({
		mutationFn: async (input: ReturnType<typeof prepareIndexSheetWrite>) => {
			try {
				return await convex.mutation(api.documents.create, input);
			} catch (error) {
				throw normalizeConvexError(error);
			}
		},
		onSuccess: (document) => cache.saved(document),
	});
	const update = useMutation({
		mutationFn: async (
			input: ReturnType<typeof prepareIndexSheetWrite> & { id: string },
		) => {
			try {
				return await convex.mutation(api.documents.update, input);
			} catch (error) {
				throw normalizeConvexError(error);
			}
		},
		onSuccess: (document) => cache.saved(document),
	});
	const save = async (data: IndexSheetData) => {
		const input = prepareIndexSheetWrite(data);
		if (id) return update.mutateAsync({ ...input, id });
		const created = await create.mutateAsync(input);
		await navigate({
			to: "/index-sheet/$id",
			params: { id: created.id },
			replace: true,
		});
		return created;
	};
	return {
		documentQuery,
		isSaving: create.isPending || update.isPending,
		save,
	};
}

export function useCoverPageDocument(id?: string) {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const convex = useConvex();
	const cache = documentCacheActions(queryClient);
	const documentQuery = useQuery({
		...(id ? documentOptions(id, "cover_page") : skippedDocumentOptions()),
		retry: false,
	});
	const create = useMutation({
		mutationFn: async (input: ReturnType<typeof prepareCoverPageWrite>) => {
			try {
				return await convex.mutation(api.documents.create, input);
			} catch (error) {
				throw normalizeConvexError(error);
			}
		},
		onSuccess: (document) => cache.saved(document),
	});
	const update = useMutation({
		mutationFn: async (
			input: ReturnType<typeof prepareCoverPageWrite> & { id: string },
		) => {
			try {
				return await convex.mutation(api.documents.update, input);
			} catch (error) {
				throw normalizeConvexError(error);
			}
		},
		onSuccess: (document) => cache.saved(document),
	});
	const save = async (data: CoverPageData) => {
		const input = prepareCoverPageWrite(data);
		if (id) return update.mutateAsync({ ...input, id });
		const created = await create.mutateAsync(input);
		await navigate({
			to: "/cover-page/$id",
			params: { id: created.id },
			replace: true,
		});
		return created;
	};
	return {
		documentQuery,
		isSaving: create.isPending || update.isPending,
		save,
	};
}
