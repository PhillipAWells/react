// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkUrl, IntegrityError, ModuleLoadError, OriginError, verifyIntegrity } from '../../src/index.js';
import integrityVectors from '../../../../testdata/vectors/integrity.json' with { type: 'json' };
import urlVectors from '../../../../testdata/vectors/module-url.json' with { type: 'json' };

afterEach(() => vi.unstubAllGlobals());

const bytes = (base64: string) => new Uint8Array(Buffer.from(base64, 'base64'));

describe('URL policy vectors', () => {
	it.each(urlVectors)('$url with $allowedOrigins: $reason', ({ url, allowedOrigins, allowed, reason }) => {
		if (allowed) {
			expect(checkUrl(url, allowedOrigins).href).toBeTruthy();
			return;
		}
		expect(() => checkUrl(url, allowedOrigins)).toThrowError(expect.objectContaining({ code: 'ORIGIN_ERROR', reason }) as Error);
	});

	it('does not match substrings of a string allowlist', () => {
		const list = 'https://cdn.example.com.evil.example' as unknown as string[];
		expect(() => checkUrl('https://cdn.example.com/a', list)).toThrow(OriginError);
	});

	it('quotes no credentials in errors', () => {
		for (const url of ['https://bob:hunter2@cdn.example.com/a', 'http://bob:hunter2@cdn.example.com/a', 'bob:hunter2']) {
			const error = (() => {
				try {
					checkUrl(url, []);
				} catch (caught) {
					return caught as OriginError;
				}
				throw new Error('accepted');
			})();
			expect(error).toBeInstanceOf(ModuleLoadError);
			expect(`${error.message} ${String(error.cause)} ${JSON.stringify(error)}`).not.toContain('hunter2');
		}
	});
});

describe('integrity vectors', () => {
	it.each(integrityVectors)('$integrity: $result', async ({ bytesBase64, integrity, result }) => {
		const verified = verifyIntegrity(bytes(bytesBase64), integrity);
		if (result === 'ok') await expect(verified).resolves.toBeUndefined();
		else await expect(verified).rejects.toThrow(result === 'malformed' ? /not a single/ : /do not match/);
	});

	const valid = integrityVectors.find((vector) => vector.result === 'ok')!;

	it('rejects without WebCrypto', async () => {
		vi.stubGlobal('crypto', {});
		await expect(verifyIntegrity(bytes(valid.bytesBase64), valid.integrity)).rejects.toThrow(IntegrityError);
	});

	it('rejects when the digest fails', async () => {
		vi.stubGlobal('crypto', { subtle: { digest: () => Promise.reject(new Error('no')) } });
		await expect(verifyIntegrity(bytes(valid.bytesBase64), valid.integrity)).rejects.toMatchObject({ code: 'INTEGRITY_ERROR' });
	});
});
