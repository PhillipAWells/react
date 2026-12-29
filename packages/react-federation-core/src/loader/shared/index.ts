/** Where a host publishes its module instances, and where a built remote reads them. */
export const SHARED_SCOPE_KEY = '@pawells/react-federation.shared';

/** Module specifier to the host's module namespace. */
export type SharedModules = Readonly<Record<string, object>>;

/** Makes the host's instances visible to remotes. A later entry replaces an earlier one. */
export function provideShared(modules: SharedModules): void {
	const host = globalThis as unknown as Record<symbol, Record<string, object> | undefined>;
	const key = Symbol.for(SHARED_SCOPE_KEY);
	host[key] = Object.assign(host[key] ?? Object.create(null), modules);
}
