import { useConvexAction } from "@convex-dev/react-query";
import type { DocumentType } from "#/features/documents/types";
import { normalizeConvexError } from "#/lib/convex-error";
import { api } from "../../../convex/_generated/api";

export function useAutofillExtractMutationOptions() {
	const extract = useConvexAction(api.autofill.extract);
	return {
		mutationFn: async (input: { type: DocumentType; text: string }) => {
			try {
				return await extract(input);
			} catch (error) {
				throw normalizeConvexError(error);
			}
		},
	};
}
