import type { IndexSheetData } from "#/features/documents/schema";

export function createBlankIndexSheet(): IndexSheetData {
	return {
		schemaVersion: 1,
		exportedAt: new Date().toISOString(),
		title: "INDEX",
		rowsPerPage: 10,
		showPageNo: false,
		entries: [],
	};
}
