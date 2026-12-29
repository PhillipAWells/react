import { IntegrityError } from '../errors/index.js';

// Exactly one token, with the padded base64 length of its algorithm.
const TOKEN = /^(?:(sha256)-([A-Za-z0-9+/]{43}=)|(sha384)-([A-Za-z0-9+/]{64})|(sha512)-([A-Za-z0-9+/]{86}==))$/;
const ALGORITHMS = { sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' } as const;

/** Resolves only if `bytes` have the digest named by `integrity`; otherwise rejects with `IntegrityError`. */
export async function verifyIntegrity(bytes: Uint8Array<ArrayBuffer>, integrity: string): Promise<void> {
	const match = TOKEN.exec(integrity);
	if (!match) throw new IntegrityError('Integrity value is not a single sha256, sha384 or sha512 token');
	const algorithm = (match[1] ?? match[3] ?? match[5]) as keyof typeof ALGORITHMS;
	const expected = match[2] ?? match[4] ?? match[6];
	const subtle = globalThis.crypto?.subtle;
	if (!subtle) throw new IntegrityError('Cannot verify integrity: WebCrypto is unavailable (a secure context is required)');
	let digest: ArrayBuffer;
	try {
		digest = await subtle.digest(ALGORITHMS[algorithm], bytes);
	} catch (cause) {
		throw new IntegrityError('Cannot verify integrity: the digest failed', { cause });
	}
	if (btoa(String.fromCharCode(...new Uint8Array(digest))) !== expected) {
		throw new IntegrityError('Module bytes do not match their integrity value');
	}
}
