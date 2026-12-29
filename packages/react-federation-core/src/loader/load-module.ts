import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { ModuleLoadError, OriginError } from '../errors/index.js';
import { verifyIntegrity } from '../policy/integrity.js';
import { checkUrl } from '../policy/url.js';
import { provideShared, type SharedModules } from './shared/index.js';

export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEFAULT_MAX_MODULE_BYTES = 5 * 1024 * 1024;

export interface VerifiedModuleSource {
	url: string;
	/** One Subresource Integrity token for the file at `url`. */
	integrity: string;
	/** Exact origins modules may come from. */
	allowedOrigins: readonly string[];
}

export interface LoadModuleOptions extends VerifiedModuleSource {
	/** Host modules offered to the remote besides `react` and `react/jsx-runtime`. */
	shared?: SharedModules;
	timeoutMs?: number;
	maxModuleBytes?: number;
}

/** Replaceable in tests. */
export interface LoaderDependencies {
	fetch?: typeof fetch;
	evaluate?: (bytes: Uint8Array<ArrayBuffer>) => Promise<Record<string, unknown>>;
}

/** Imports the verified bytes themselves, so that what runs is what was hashed. */
async function evaluateBlob(bytes: Uint8Array<ArrayBuffer>): Promise<Record<string, unknown>> {
	const url = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
	try {
		return (await import(/* @vite-ignore */ /* webpackIgnore: true */ url)) as Record<string, unknown>;
	} finally {
		URL.revokeObjectURL(url);
	}
}

async function readCapped(response: Response, limit: number): Promise<Uint8Array<ArrayBuffer>> {
	const tooLarge = () => new ModuleLoadError(`Module is larger than ${limit} bytes`);
	const reader = response.body?.getReader();
	if (!reader) throw new ModuleLoadError('Module response has no body');
	const chunks: Uint8Array[] = [];
	let length = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		length += value.byteLength;
		if (length > limit) {
			await reader.cancel();
			throw tooLarge();
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(length);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return bytes;
}

/**
 * Fetches, verifies and evaluates a module file and returns its namespace.
 * Nothing is evaluated unless the URL and the integrity have both passed.
 */
export async function loadVerifiedNamespace(
	options: LoadModuleOptions,
	dependencies: LoaderDependencies = {},
): Promise<Record<string, unknown>> {
	// `checkUrl` allows any origin without a list, so an untyped caller must not omit it.
	if (!Array.isArray(options.allowedOrigins)) throw new OriginError('allowedOrigins must be an array of origins', 'origin');
	const url = checkUrl(options.url, options.allowedOrigins);
	const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
	const controller = new AbortController();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_resolve, reject) => {
		timer = setTimeout(() => {
			const error = new ModuleLoadError(`Module did not load within ${timeoutMs} ms`);
			controller.abort(error);
			reject(error);
		}, timeoutMs);
	});

	const load = async () => {
		let bytes: Uint8Array<ArrayBuffer>;
		try {
			const response = await (dependencies.fetch ?? fetch)(url.href, {
				credentials: 'omit',
				redirect: 'error',
				referrerPolicy: 'no-referrer',
				signal: controller.signal,
			});
			if (!response.ok) throw new ModuleLoadError(`Module request failed with status ${response.status}`);
			bytes = await readCapped(response, options.maxModuleBytes ?? DEFAULT_MAX_MODULE_BYTES);
		} catch (cause) {
			if (cause instanceof ModuleLoadError) throw cause;
			throw new ModuleLoadError(`Module request to ${url.origin} failed`, { cause });
		}
		await verifyIntegrity(bytes, options.integrity);
		// Past the deadline the caller has its error already: do not run the code late.
		controller.signal.throwIfAborted();
		provideShared({ react: React, 'react/jsx-runtime': jsxRuntime, ...options.shared });
		try {
			return await (dependencies.evaluate ?? evaluateBlob)(bytes);
		} catch (cause) {
			throw new ModuleLoadError('Module failed while being evaluated', { cause });
		}
	};

	try {
		return await Promise.race([load(), timeout]);
	} finally {
		clearTimeout(timer);
	}
}

/** Reads an own export. There is no fallback to `default`. */
export function readExport(namespace: Record<string, unknown>, exportName: string): unknown {
	if (!Object.hasOwn(namespace, exportName)) throw new ModuleLoadError(`Module has no export "${exportName}"`);
	return namespace[exportName];
}

/** The one supported way to run remote code. */
export async function loadVerifiedModule(
	options: LoadModuleOptions & { exportName: string },
	dependencies?: LoaderDependencies,
): Promise<unknown> {
	return readExport(await loadVerifiedNamespace(options, dependencies), options.exportName);
}
