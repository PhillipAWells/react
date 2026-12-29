import { useMemo, useState, type ReactNode } from 'react';
import { FederationRegistryClient } from '../client/registry-client.js';
import type { SharedModules } from '../loader/shared/index.js';
import { createModuleCache } from './cache.js';
import { FederationContext } from './context.js';

export interface FederationConfig {
	/** GraphQL endpoint of the module registry. */
	registryUrl: string;
	/** Exact origins remote modules may come from. No wildcards. */
	allowedOrigins: readonly string[];
	/** Sent to `registryUrl` only. Keep its identity stable: a new function empties the cache. */
	getAccessToken?: () => Promise<string | null>;
	/** Host modules offered to remotes besides `react` and `react/jsx-runtime`. */
	shared?: SharedModules;
	/** Defaults to 10000. */
	timeoutMs?: number;
	/** Defaults to 5 MiB. */
	maxModuleBytes?: number;
}

export interface FederationProviderProps {
	config: FederationConfig;
	children: ReactNode;
}

/** Keeps the previous array while its items are identical, so inline objects do not count as changes. */
function useStableItems(items: readonly unknown[]): readonly unknown[] {
	const [stable, setStable] = useState(items);
	const same = stable.length === items.length && stable.every((item, i) => Object.is(item, items[i]));
	if (!same) setStable(items);
	return same ? stable : items;
}

export function FederationProvider({ config, children }: FederationProviderProps) {
	const { registryUrl, allowedOrigins, getAccessToken, shared, timeoutMs, maxModuleBytes } = config;
	const sharedEntries = Object.entries(shared ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
	const inputs = useStableItems([
		registryUrl,
		JSON.stringify(allowedOrigins),
		getAccessToken,
		timeoutMs,
		maxModuleBytes,
		...sharedEntries.flat(),
	]);

	const value = useMemo(
		() => {
			const client = new FederationRegistryClient({ registryUrl, getAccessToken, timeoutMs });
			const settings = { allowedOrigins: [...allowedOrigins], shared, timeoutMs, maxModuleBytes };
			return { client, cache: createModuleCache(client, settings) };
		},
		// `inputs` changes exactly when one of the configuration values does.
		[inputs],
	);

	return <FederationContext value={value}>{children}</FederationContext>;
}
