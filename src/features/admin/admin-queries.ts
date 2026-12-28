import { convexQuery } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { api } from "../../../convex/_generated/api";
import type {
	AdminAiKey,
	AdminDocument,
	AdminPreset,
	AdminUser,
	Page,
	Summary,
	Usage,
} from "./types";

const usersKey = () =>
	convexQuery(api.admin.listUsers, { page: 1, pageSize: 20 }).queryKey.slice(
		0,
		2,
	);
const usageKey = () =>
	convexQuery(api.admin.usageSummary, {
		datePage: 1,
		userPage: 1,
		pageSize: 20,
	}).queryKey.slice(0, 2);
const summaryKey = () =>
	convexQuery(api.admin.dataSummary, {}).queryKey.slice(0, 2);
const aiKeysKey = () =>
	convexQuery(api.aiKeysData.list, {}).queryKey.slice(0, 2);
const documentsKey = () =>
	convexQuery(api.admin.listDocuments, {
		page: 1,
		pageSize: 20,
	}).queryKey.slice(0, 2);
const presetsKey = () =>
	convexQuery(api.admin.listPresets, { page: 1, pageSize: 20 }).queryKey.slice(
		0,
		2,
	);

export const adminUsersOptions = (page = 1) => ({
	...convexQuery(api.admin.listUsers, { page, pageSize: 20 }),
	select: (data: unknown) => data as unknown as Page<AdminUser>,
});
export const adminUsageOptions = (datePage = 1, userPage = 1) => ({
	...convexQuery(api.admin.usageSummary, {
		datePage,
		userPage,
		pageSize: 20,
	}),
	select: (data: unknown) => data as unknown as Usage,
});
export const adminSummaryOptions = () => ({
	...convexQuery(api.admin.dataSummary, {}),
	select: (data: unknown) => data as unknown as Summary,
});
export const adminAiKeysOptions = () => ({
	...convexQuery(api.aiKeysData.list, {}),
	select: (data: unknown) => data as unknown as AdminAiKey[],
});
export const adminDocumentsOptions = (page = 1) => ({
	...convexQuery(api.admin.listDocuments, { page, pageSize: 20 }),
	select: (data: unknown) => data as unknown as Page<AdminDocument>,
});
export const adminPresetsOptions = (page = 1) => ({
	...convexQuery(api.admin.listPresets, { page, pageSize: 20 }),
	select: (data: unknown) => data as unknown as Page<AdminPreset>,
});

export async function invalidateAdmin(q: QueryClient) {
	await Promise.all([
		q.invalidateQueries({ queryKey: usersKey() }),
		q.invalidateQueries({ queryKey: usageKey() }),
		q.invalidateQueries({ queryKey: summaryKey() }),
		q.invalidateQueries({ queryKey: documentsKey() }),
		q.invalidateQueries({ queryKey: presetsKey() }),
		q.invalidateQueries({ queryKey: aiKeysKey() }),
	]);
}
export const invalidateAdminUsers = (q: QueryClient) =>
	q.invalidateQueries({ queryKey: usersKey() });
export const invalidateAdminUsage = (q: QueryClient) =>
	q.invalidateQueries({ queryKey: usageKey() });
export const invalidateAdminDocuments = (q: QueryClient) =>
	q.invalidateQueries({ queryKey: documentsKey() });
export const invalidateAdminSummary = (q: QueryClient) =>
	q.invalidateQueries({ queryKey: summaryKey() });
export const invalidateAdminAiKeys = (q: QueryClient) =>
	q.invalidateQueries({ queryKey: aiKeysKey() });
export const invalidateAdminPresets = (q: QueryClient) =>
	q.invalidateQueries({ queryKey: presetsKey() });
