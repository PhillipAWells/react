import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { FederationModule, FederationRegistryClient } from '../client/registry-client.js';
import { ModuleLoadError } from '../errors/index.js';
import { loadVerifiedNamespace, readExport, type LoaderDependencies, type LoadModuleOptions } from '../loader/load-module.js';

export type RemoteLazy = LazyExoticComponent<ComponentType<Record<string, unknown>>>;

export type LoadSettings = Pick<LoadModuleOptions, 'allowedOrigins' | 'shared' | 'timeoutMs' | 'maxModuleBytes'>;

/** Returns the stored promise, forgetting it if it rejects so that it can be retried. */
function once<T>(map: Map<string, Promise<T>>, key: string, create: () => Promise<T>): Promise<T> {
	let promise = map.get(key);
	if (!promise) {
		promise = create();
		map.set(key, promise);
		promise.catch(() => map.delete(key));
	}
	return promise;
}

/** Everything loaded with one configuration. */
export function createModuleCache(client: FederationRegistryClient, settings: LoadSettings, dependencies?: LoaderDependencies) {
	const metadata = new Map<string, Promise<FederationModule>>();
	const namespaces = new Map<string, Promise<Record<string, unknown>>>();
	const components = new Map<string, { component: RemoteLazy; failed: boolean }>();

	const listeners = new Set<() => void>();
	let evictions = 0;

	async function load(name: string, range: string | undefined, exportName: string): Promise<unknown> {
		const metadataKey = JSON.stringify([name, range]);
		const query = once(metadata, metadataKey, () => client.getModule(name, range));
		const found = await query;
		try {
			if (found.name !== name) throw new ModuleLoadError(`Registry answered "${name}" with another module`);
			if (!found.exposes.includes(exportName)) throw new ModuleLoadError(`Module "${name}" does not expose "${exportName}"`);
			const key = JSON.stringify([found.name, found.version, found.integrity, found.entryUrl]);
			const namespace = await once(namespaces, key, () =>
				loadVerifiedNamespace({ ...settings, url: found.entryUrl, integrity: found.integrity }, dependencies),
			);
			return readExport(namespace, exportName);
		} catch (error) {
			// The answer may be what is wrong: ask again next time, unless someone already has.
			if (metadata.get(metadataKey) === query) metadata.delete(metadataKey);
			throw error;
		}
	}

	return {
		/** Calls `listener` after failed components have been forgotten. */
		subscribe: (listener: () => void): (() => void) => {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		/** Changes each time failed components are forgotten. */
		evictions: (): number => evictions,
		component(name: string, range: string | undefined, exportName: string): RemoteLazy {
			const key = JSON.stringify([name, range, exportName]);
			let entry = components.get(key);
			if (!entry) {
				const created = {
					failed: false,
					component: lazy(async () => {
						try {
							return { default: (await load(name, range, exportName)) as ComponentType<Record<string, unknown>> };
						} catch (error) {
							created.failed = true;
							throw error;
						}
					}),
				};
				components.set(key, created);
				entry = created;
			}
			return entry.component;
		},
		/**
		 * Forgets failed components. Done only once an error boundary has caught the failure:
		 * dropping them at once would make React's own re-render start the load again, endlessly.
		 */
		evictFailed(): void {
			let evicted = false;
			for (const [key, entry] of components) {
				if (entry.failed) evicted = components.delete(key);
			}
			if (!evicted) return;
			evictions++;
			// Hook callers above the boundary must render again to get the new component.
			for (const listener of listeners) listener();
		},
	};
}

export type ModuleCache = ReturnType<typeof createModuleCache>;
