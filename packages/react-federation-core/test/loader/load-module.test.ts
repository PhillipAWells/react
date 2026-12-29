// @vitest-environment node
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IntegrityError, loadVerifiedModule, ModuleLoadError, OriginError } from '../../src/index.js';

afterEach(() => vi.unstubAllGlobals());

const source = 'export const answer = 42;';
const integrity = `sha384-${createHash('sha384').update(source).digest('base64')}`;
const options = { url: 'https://cdn.example.com/r.js', allowedOrigins: ['https://cdn.example.com'], integrity, exportName: 'answer' };

function dependencies(response: () => Response | Promise<Response> = () => new Response(source)) {
	return {
		fetch: vi.fn<typeof fetch>(async () => response()),
		evaluate: vi.fn(async (): Promise<Record<string, unknown>> => ({ answer: 42, default: 'fallback' })),
	};
}

describe('loadVerifiedModule', () => {
	it('fetches without credentials and evaluates the verified bytes', async () => {
		const deps = dependencies();
		await expect(loadVerifiedModule(options, deps)).resolves.toBe(42);
		const [url, init] = deps.fetch.mock.calls[0]!;
		expect(url).toBe(options.url);
		expect(init).toEqual({ credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: expect.any(AbortSignal) });
		expect(deps.evaluate).toHaveBeenCalledWith(new TextEncoder().encode(source));
	});

	it.each<
		[
			string,
			Partial<typeof options> & { maxModuleBytes?: number },
			(() => Response) | undefined,
			abstract new (...args: never[]) => ModuleLoadError,
		]
	>([
		['an unlisted origin', { url: 'https://evil.example.com/r.js' }, undefined, OriginError],
		['a wrong digest', {}, () => new Response('export const answer = 0;'), IntegrityError],
		['a missing integrity value', { integrity: '' }, undefined, IntegrityError],
		['an error status', {}, () => new Response('no', { status: 404 }), ModuleLoadError],
		['an empty response', {}, () => new Response(null), ModuleLoadError],
		['an oversize body', { maxModuleBytes: 4 }, undefined, ModuleLoadError],
		[
			'a redirect',
			{},
			() => {
				throw new TypeError('unexpected redirect');
			},
			ModuleLoadError,
		],
	])('evaluates nothing after %s', async (_name, change, response, expected) => {
		const deps = dependencies(response);
		await expect(loadVerifiedModule({ ...options, ...change }, deps)).rejects.toBeInstanceOf(expected);
		expect(deps.evaluate).not.toHaveBeenCalled();
	});

	it('does not request an unlisted URL', async () => {
		const deps = dependencies();
		await expect(loadVerifiedModule({ ...options, allowedOrigins: [] }, deps)).rejects.toThrow(OriginError);
		expect(deps.fetch).not.toHaveBeenCalled();
	});

	it.each([undefined, null, 'https://cdn.example.com.evil.example'])('requests nothing when allowedOrigins is %s', async (value) => {
		const deps = dependencies();
		const untyped = { ...options, allowedOrigins: value as unknown as string[] };
		await expect(loadVerifiedModule(untyped, deps)).rejects.toThrow(OriginError);
		expect(deps.fetch).not.toHaveBeenCalled();
		expect(deps.evaluate).not.toHaveBeenCalled();
	});

	it('times out and aborts the request', async () => {
		let signal: AbortSignal | undefined;
		const evaluate = vi.fn();
		const hang: typeof fetch = (_url, init) => {
			signal = init!.signal!;
			return new Promise<Response>(() => {});
		};
		await expect(loadVerifiedModule({ ...options, timeoutMs: 20 }, { fetch: hang, evaluate })).rejects.toThrow(/within 20 ms/);
		expect(signal?.aborted).toBe(true);
		expect(evaluate).not.toHaveBeenCalled();
	});

	it('rejects a missing export without falling back to default', async () => {
		await expect(loadVerifiedModule({ ...options, exportName: 'other' }, dependencies())).rejects.toThrow(/no export "other"/);
		await expect(loadVerifiedModule({ ...options, exportName: 'toString' }, dependencies())).rejects.toThrow(ModuleLoadError);
	});

	it('wraps an evaluation failure', async () => {
		const deps = { ...dependencies(), evaluate: () => Promise.reject(new SyntaxError('bad')) };
		await expect(loadVerifiedModule(options, deps)).rejects.toThrow(/being evaluated/);
	});

	it('revokes the Blob URL when the import fails, with the global fetch', async () => {
		const broken = 'export const =';
		vi.stubGlobal('fetch', async () => new Response(broken));
		vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:nodedata:missing');
		const revoke = vi.spyOn(URL, 'revokeObjectURL');
		const value = `sha256-${createHash('sha256').update(broken).digest('base64')}`;
		await expect(loadVerifiedModule({ ...options, integrity: value })).rejects.toThrow(ModuleLoadError);
		expect(revoke).toHaveBeenCalledWith('blob:nodedata:missing');
	});
});
