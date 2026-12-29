import * as React from 'react';
import { createContext } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, inject, it, vi } from 'vitest';
import { FederationProvider, IntegrityError, loadVerifiedModule, ModuleLoadError, OriginError, RemoteComponent } from '../../src/index.js';

const remote = inject('remote');
const source = (path: string, integrity = remote.integrity) => ({
	url: `${remote.origin}${path}`,
	integrity,
	allowedOrigins: [remote.origin],
});

describe('a built remote in the browser', () => {
	it('renders through the provider and uses the host React', async () => {
		const revoke = vi.spyOn(URL, 'revokeObjectURL');
		const Host = createContext('unset');
		const element = document.body.appendChild(document.createElement('div'));
		const root = createRoot(element);
		root.render(
			<Host value="from-host">
				<FederationProvider config={{ registryUrl: `${remote.origin}/graphql`, allowedOrigins: [remote.origin] }}>
					<RemoteComponent name="counter" componentProps={{ context: Host }} errorFallback={(error) => String(error)} />
				</FederationProvider>
			</Host>,
		);
		await vi.waitFor(() => expect(element.textContent).toBe('from-host 0'));
		element.querySelector('button')!.click();
		await vi.waitFor(() => expect(element.textContent).toBe('from-host 1'));
		expect(revoke).toHaveBeenCalledOnce();
		root.unmount();
		element.remove();
	});

	it('gets every export of the host React', async () => {
		const exports = (await loadVerifiedModule({ ...source('/remote.js'), exportName: 'reactExports' })) as string[];
		const host = Object.keys(React).filter((key) => key !== 'default');
		// The host runs React's development build, which has a few extra exports.
		expect(host.filter((key) => !exports.includes(key)).filter((key) => !['act', 'captureOwnerStack'].includes(key))).toEqual([]);
	});

	it('rejects tampered bytes without running them', async () => {
		await expect(loadVerifiedModule({ ...source('/tampered.js'), exportName: 'default' })).rejects.toBeInstanceOf(IntegrityError);
		expect('tampered' in globalThis).toBe(false);
	});

	it('rejects an unlisted origin', async () => {
		const options = { ...source('/remote.js'), allowedOrigins: ['https://cdn.example.com'], exportName: 'default' };
		await expect(loadVerifiedModule(options)).rejects.toBeInstanceOf(OriginError);
	});

	it('rejects a redirect', async () => {
		await expect(loadVerifiedModule({ ...source('/redirect.js'), exportName: 'default' })).rejects.toBeInstanceOf(ModuleLoadError);
	});

	it('names a shared dependency the host does not provide', async () => {
		const options = { ...source('/missing.js', remote.missingIntegrity), exportName: 'default' };
		await expect(loadVerifiedModule(options)).rejects.toMatchObject({
			cause: expect.objectContaining({ message: 'Shared dependency react-dom is not provided by the host' }),
		});
	});
});
