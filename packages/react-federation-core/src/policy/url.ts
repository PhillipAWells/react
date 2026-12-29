import { OriginError, type UrlRejection } from '../errors/index.js';

const MAX_URL_BYTES = 8192;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

const REASONS: Record<UrlRejection, string> = {
	'not-absolute': 'URL is not absolute',
	'too-long': `URL is longer than ${MAX_URL_BYTES} bytes`,
	scheme: 'URL must use https, or http on a loopback host',
	userinfo: 'URL must not contain user information',
	origin: 'URL origin is not allowed',
};

// The URL is not quoted: it can carry credentials.
const reject = (reason: UrlRejection, detail = '') => new OriginError(REASONS[reason] + detail, reason);

/**
 * Returns the parsed URL, or throws `OriginError`. With `allowedOrigins`, the serialised
 * origin must equal one of the entries exactly; entries are not normalised.
 */
export function checkUrl(url: string, allowedOrigins?: readonly string[]): URL {
	if (new TextEncoder().encode(url).length > MAX_URL_BYTES) throw reject('too-long');
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		throw reject('not-absolute');
	}
	if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && LOOPBACK.has(parsed.hostname))) throw reject('scheme');
	if (parsed.username || parsed.password) throw reject('userinfo');
	// A string has `includes` too, and would match substrings.
	if (allowedOrigins !== undefined && !(Array.isArray(allowedOrigins) && allowedOrigins.includes(parsed.origin))) {
		throw reject('origin', `: ${parsed.origin}`);
	}
	return parsed;
}
