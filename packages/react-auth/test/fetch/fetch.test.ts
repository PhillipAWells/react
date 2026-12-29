import { describe, expect, it, vi } from 'vitest';
import { createAuthFetch, type AuthFetchOptions } from '../../src/index.js';

const API = 'https://api.example.com';

async function call(input: RequestInfo | URL, options: AuthFetchOptions = { allowedOrigins: [API] }, init?: RequestInit) {
	const send = vi.fn<typeof fetch>(async () => new Response());
	const token = vi.fn(async () => 'tok');
	await createAuthFetch(token, { ...options, fetch: send })(input, init);
	const [sent, sentInit] = send.mock.calls[0]!;
	const headers = new Headers(sentInit?.headers ?? (sent instanceof Request ? sent.headers : undefined));
	return { sent, headers, token };
}

describe('createAuthFetch', () => {
	it.each([
		['a string', `${API}/a`],
		['a URL', new URL(`${API}/a`)],
		['a Request', new Request(`${API}/a`, { headers: { 'x-keep': '1' } })],
	])('adds the token for %s', async (_name, input) => {
		const { headers } = await call(input);
		expect(headers.get('authorization')).toBe('Bearer tok');
		if (input instanceof Request) expect(headers.get('x-keep')).toBe('1');
	});

	it.each([
		'https://evil.example.com/a',
		'//evil.example.com/a',
		'https://api.example.com.evil.example/a',
		'http://api.example.com/a',
		'http://[',
		'data:text/plain,x',
		'/relative',
	])('adds no token for %s and does not ask for one', async (input) => {
		const { headers, token } = await call(input);
		expect(headers.has('authorization')).toBe(false);
		expect(token).not.toHaveBeenCalled();
	});

	it('defaults to the page origin', async () => {
		expect((await call('/relative', {})).headers.get('authorization')).toBe('Bearer tok');
		expect((await call(`${API}/a`, {})).headers.has('authorization')).toBe(false);
	});

	it('sends no token without a window or an allowlist', async () => {
		vi.stubGlobal('window', undefined);
		try {
			expect((await call(`${API}/a`, {})).headers.has('authorization')).toBe(false);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('keeps existing headers and a caller Authorization', async () => {
		const added = await call(`${API}/a`, undefined, { headers: { 'content-type': 'text/plain' } });
		expect(added.headers.get('content-type')).toBe('text/plain');
		const own = await call(`${API}/a`, undefined, { headers: { Authorization: 'Basic x' } });
		expect(own.headers.get('authorization')).toBe('Basic x');
		expect(own.token).not.toHaveBeenCalled();
	});

	it.each([`${API}.evil.example`, null])('refuses allowedOrigins %s, which is not an array', (value) => {
		const options = { allowedOrigins: value as unknown as string[] };
		expect(() => createAuthFetch(async () => 'tok', options)).toThrowError(expect.objectContaining({ code: 'INVALID_CONFIG' }) as Error);
	});

	it('uses the global fetch and tolerates a missing token', async () => {
		const send = vi.fn(async () => new Response());
		vi.stubGlobal('fetch', send);
		try {
			await createAuthFetch(async () => null, { allowedOrigins: [API] })(`${API}/a`);
			expect(send).toHaveBeenCalledWith(`${API}/a`, undefined);
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
