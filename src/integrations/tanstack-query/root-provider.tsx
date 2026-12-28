import { QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { PropsWithChildren } from "react";

export default function TanstackQueryProvider({ children }: PropsWithChildren) {
	const router = useRouter();
	return (
		<QueryClientProvider client={router.options.context.queryClient}>
			{children}
		</QueryClientProvider>
	);
}
