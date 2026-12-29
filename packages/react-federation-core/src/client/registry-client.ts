import { ModuleNotFoundError, ServiceConnectionError } from '../errors/index.js';
import { checkUrl } from '../policy/url.js';
import { MODULE_QUERY, MODULES_QUERY } from './documents.js';

export interface FederationModule {
	readonly name: string;
	readonly version: string;
	readonly entryUrl: string;
	readonly integrity: string;
	readonly exposes: readonly string[];
	readonly description: string | null;
	readonly tags: readonly string[];
}

export interface ModulePage {
	readonly nodes: readonly FederationModule[];
	readonly pageInfo: { readonly hasNextPage: boolean; readonly endCursor: string | null };
}

export interface ListModulesParams {
	search?: string;
	tag?: string;
	first?: number;
	after?: string;
}

export interface RequestOptions {
	/** Aborting rejects with the signal's reason. */
	signal?: AbortSignal;
}

export interface FederationRegistryClientOptions {
	/** GraphQL endpoint. `https`, or `http` on a loopback host. */
	registryUrl: string;
	/** Its token is sent to `registryUrl` only. */
	getAccessToken?: () => Promise<string | null>;
	/** Defaults to 10000. */
	timeoutMs?: number;
	fetch?: typeof fetch;
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isStrings = (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string');
const isOptionalString = (value: unknown) => value === null || typeof value === 'string';

const badShape = () => new ServiceConnectionError('Registry response has an unexpected shape');

function toModule(value: unknown): FederationModule {
	if (
		!isObject(value) ||
		!['name', 'version', 'entryUrl', 'integrity'].every((key) => typeof value[key] === 'string') ||
		!isStrings(value.exposes) ||
		!isStrings(value.tags) ||
		!isOptionalString(value.description)
	) {
		throw badShape();
	}
	return value as unknown as FederationModule;
}

/** Settles with `promise`, unless the signal aborts first. */
function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
	return new Promise((resolve, reject) => {
		const abort = () => reject(signal.reason);
		if (signal.aborted) abort();
		signal.addEventListener('abort', abort, { once: true });
		promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
	});
}

export class FederationRegistryClient {
	readonly #url: string;
	readonly #options: FederationRegistryClientOptions;

	constructor(options: FederationRegistryClientOptions) {
		this.#url = checkUrl(options.registryUrl).href;
		this.#options = options;
	}

	async getModule(name: string, range?: string, options?: RequestOptions): Promise<FederationModule> {
		const data = await this.#query(MODULE_QUERY, { name, range }, options);
		if (data.module === null) throw new ModuleNotFoundError(name);
		return toModule(data.module);
	}

	async listModules(params: ListModulesParams = {}, options?: RequestOptions): Promise<ModulePage> {
		const { search, tag, first, after } = params;
		const filter = search === undefined && tag === undefined ? undefined : { search, tag };
		const { modules } = await this.#query(MODULES_QUERY, { filter, first, after }, options);
		if (!isObject(modules) || !Array.isArray(modules.nodes) || !isObject(modules.pageInfo)) throw badShape();
		const { hasNextPage, endCursor } = modules.pageInfo;
		if (typeof hasNextPage !== 'boolean' || !isOptionalString(endCursor)) throw badShape();
		return { nodes: modules.nodes.map(toModule), pageInfo: { hasNextPage, endCursor: endCursor as string | null } };
	}

	async #query(query: string, variables: Json, { signal: caller }: RequestOptions = {}): Promise<Json> {
		const timeout = AbortSignal.timeout(this.#options.timeoutMs ?? 10_000);
		const signal = caller ? AbortSignal.any([caller, timeout]) : timeout;
		try {
			return await abortable(this.#send(query, variables, signal), signal);
		} catch (cause) {
			if (caller?.aborted) throw caller.reason;
			if (cause instanceof ServiceConnectionError) throw cause;
			throw new ServiceConnectionError(timeout.aborted ? 'Registry request timed out' : 'Registry request failed', { cause });
		}
	}

	async #send(query: string, variables: Json, signal: AbortSignal): Promise<Json> {
		const headers = new Headers({ 'content-type': 'application/json', accept: 'application/json' });
		const token = await this.#options.getAccessToken?.();
		if (token) headers.set('authorization', `Bearer ${token}`);
		// The caller may have given up while the token was being fetched.
		signal.throwIfAborted();
		const response = await (this.#options.fetch ?? fetch)(this.#url, {
			method: 'POST',
			headers,
			body: JSON.stringify({ query, variables }),
			credentials: 'omit',
			redirect: 'error',
			referrerPolicy: 'no-referrer',
			signal,
		});
		if (!response.ok) {
			throw new ServiceConnectionError(`Registry request failed with status ${response.status}`, { status: response.status });
		}
		const body: unknown = await response.json();
		if (isObject(body) && Array.isArray(body.errors) && body.errors.length > 0) {
			throw new ServiceConnectionError('Registry returned GraphQL errors', { cause: body.errors });
		}
		if (!isObject(body) || !isObject(body.data)) throw badShape();
		return body.data;
	}
}
