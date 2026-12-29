import { AuthError } from '../errors/index.js';

export interface AuthFetchOptions {
	/** Exact origins that may receive the token. Defaults to the page's own origin. */
	allowedOrigins?: readonly string[];
	/** Defaults to the global `fetch`. */
	fetch?: typeof fetch;
}

/** The absolute URL `fetch` will request, or `null` if it cannot be determined. */
function resolve(input: RequestInfo | URL): URL | null {
	const raw = input instanceof Request ? input.url : String(input);
	try {
		return new URL(raw, typeof document === 'undefined' ? undefined : document.baseURI);
	} catch {
		return null;
	}
}

/**
 * A `fetch` that adds `Authorization: Bearer` to requests for allowed origins only.
 * A caller's own `Authorization` header is kept.
 */
export function createAuthFetch(getAccessToken: () => Promise<string | null>, options: AuthFetchOptions = {}): typeof fetch {
	// A string has `includes` too, and would give the token to origins that are substrings of it.
	if (options.allowedOrigins !== undefined && !Array.isArray(options.allowedOrigins)) {
		throw new AuthError('allowedOrigins must be an array of origins', 'INVALID_CONFIG');
	}
	return async (input, init) => {
		const send = options.fetch ?? fetch;
		const url = resolve(input);
		if (!url) return send(input, init);
		// What was checked is what gets sent.
		const target = input instanceof Request ? input : url.href;
		const allowed = options.allowedOrigins ?? (typeof window === 'undefined' ? [] : [window.location.origin]);
		if (url.origin === 'null' || !allowed.includes(url.origin)) return send(target, init);

		const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
		if (headers.has('authorization')) return send(target, init);
		const token = await getAccessToken();
		if (!token) return send(target, init);
		headers.set('authorization', `Bearer ${token}`);
		return send(target, { ...init, headers });
	};
}
