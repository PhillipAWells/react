import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { ListModulesParams, ModulePage } from '../client/registry-client.js';
import type { RemoteLazy } from './cache.js';
import { useFederation } from './context.js';

export interface UseFederatedModuleOptions {
	/** Semantic version range, resolved by the registry. */
	range?: string;
	/** Defaults to `default`. */
	exportName?: string;
}

/** A lazy component for a remote export. Render it inside `Suspense` and an error boundary. */
export function useFederatedModule(name: string, options: UseFederatedModuleOptions = {}): RemoteLazy {
	const { cache } = useFederation();
	useSyncExternalStore(cache.subscribe, cache.evictions, cache.evictions);
	return cache.component(name, options.range, options.exportName ?? 'default');
}

export interface UseFederationRegistryResult {
	modules: ModulePage['nodes'];
	pageInfo: ModulePage['pageInfo'] | null;
	isLoading: boolean;
	error: Error | null;
	refetch: () => void;
}

interface Result {
	request: object;
	page: ModulePage | null;
	error: Error | null;
}

/** Lists the registry's modules. */
export function useFederationRegistry(filter: ListModulesParams = {}): UseFederationRegistryResult {
	const { client } = useFederation();
	const { search, tag, first, after } = filter;
	const [generation, setGeneration] = useState(0);
	const [result, setResult] = useState<Result | null>(null);
	// Identifies what the current result must answer.
	const key = JSON.stringify([search, tag, first, after, generation]);
	const [request, setRequest] = useState(() => ({ client, key }));
	if (request.client !== client || request.key !== key) setRequest({ client, key });

	useEffect(() => {
		const controller = new AbortController();
		const settle = (page: ModulePage | null, error: Error | null) => {
			if (!controller.signal.aborted) setResult({ request, page, error });
		};
		client.listModules({ search, tag, first, after }, { signal: controller.signal }).then(
			(page) => settle(page, null),
			(error: unknown) => settle(null, error as Error),
		);
		return () => controller.abort();
		// `request` changes exactly when the client or one of the parameters does.
	}, [request]);

	const current = result?.request === request ? result : null;
	const refetch = useCallback(() => setGeneration((old) => old + 1), []);
	return {
		modules: current?.page?.nodes ?? [],
		pageInfo: current?.page?.pageInfo ?? null,
		isLoading: current === null,
		error: current?.error ?? null,
		refetch,
	};
}
