import { convexQuery } from "@convex-dev/react-query";
import type { DocumentType } from "#/features/documents/types";
import { api } from "../../../convex/_generated/api";

export const presetListQueryOptions = () => convexQuery(api.presets.list, {});

export const presetQueryOptions = (slug: string, type: DocumentType) =>
	convexQuery(
		api.presets.getEnabled,
		slug ? { slug, type } : ("skip" as const),
	);
