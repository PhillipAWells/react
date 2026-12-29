import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { User, UserManager } from 'oidc-client-ts';
import { StrictMode, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthError, AuthProvider, useAuth, type AuthProviderProps } from '../../src/index.js';

const base = { authority: 'https://id.example.com/realms/demo', client_id: 'app', redirect_uri: `${window.location.origin}/callback` };
const STORE_KEY = `oidc.user:${base.authority}:${base.client_id}`;

const user = (expiresIn: number, token = 'access') =>
	new User({
		access_token: token,
		refresh_token: 'refresh',
		token_type: 'Bearer',
		profile: { sub: 's', iss: base.authority, aud: 'app', exp: 0, iat: 0 },
		expires_at: Math.floor(Date.now() / 1000) + expiresIn,
	});
const store = (value: User) => sessionStorage.setItem(STORE_KEY, value.toStorageString());

function setup(props: Partial<AuthProviderProps> & Record<string, unknown> = {}) {
	const wrapper = ({ children }: { children: ReactNode }) => (
		<StrictMode>
			<AuthProvider {...base} {...props}>
				{children}
			</AuthProvider>
		</StrictMode>
	);
	return renderHook(useAuth, { wrapper });
}

const loaded = async (result: { current: { isLoading: boolean } }) => waitFor(() => expect(result.current.isLoading).toBe(false));

/** A refresh that stays pending until released. */
function pendingRefresh() {
	let release!: () => void;
	const gate = new Promise<void>((resolve) => (release = resolve));
	const spy = vi.spyOn(UserManager.prototype, 'signinSilent').mockImplementation(async () => {
		await gate;
		const fresh = user(3600, 'fresh');
		store(fresh);
		return fresh;
	});
	return { spy, release };
}

beforeEach(() => {
	window.history.replaceState(null, '', '/');
	sessionStorage.clear();
	localStorage.clear();
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe('AuthProvider', () => {
	it('starts signed out', async () => {
		const { result } = setup();
		await loaded(result);
		expect(result.current).toMatchObject({ isAuthenticated: false, user: null, error: null });
		await expect(result.current.getAccessToken()).resolves.toBeNull();
	});

	it.each(['sessionStorage', 'localStorage'] as const)('restores a session from %s', async (storageType) => {
		window[storageType].setItem(STORE_KEY, user(3600).toStorageString());
		const { result } = setup({ storageType });
		await loaded(result);
		expect(result.current.isAuthenticated).toBe(true);
		await expect(result.current.getAccessToken()).resolves.toBe('access');
	});

	it('handles a redirect callback once and cleans the address', async () => {
		window.history.replaceState(null, '', '/callback?code=c&state=s&session_state=x&keep=1');
		const callback = vi.spyOn(UserManager.prototype, 'signinRedirectCallback').mockImplementation(async () => {
			store(user(3600));
			return user(3600);
		});
		const onSigninCallback = vi.fn();
		const { result } = setup({ onSigninCallback });
		await loaded(result);
		expect(result.current.isAuthenticated).toBe(true);
		expect(callback).toHaveBeenCalledOnce();
		expect(callback.mock.calls[0]![0]).toContain('code=c');
		expect(window.location.search).toBe('?keep=1');
		expect(onSigninCallback).toHaveBeenCalledOnce();
	});

	it('reports an error callback and ends loading', async () => {
		window.history.replaceState(null, '', '/callback?error=access_denied&state=s');
		vi.spyOn(UserManager.prototype, 'signinRedirectCallback').mockRejectedValue(new Error('access_denied'));
		const { result } = setup();
		await loaded(result);
		expect(result.current.error?.message).toBe('access_denied');
		expect(window.location.search).toBe('');
	});

	it('handles a popup callback once and stays loading', async () => {
		window.history.replaceState(null, '', '/popup?code=c&state=s');
		vi.stubGlobal('opener', {});
		const callback = vi.spyOn(UserManager.prototype, 'signinPopupCallback').mockResolvedValue(undefined);
		const { result } = setup({ popup_redirect_uri: `${window.location.origin}/popup` });
		await act(async () => {});
		vi.unstubAllGlobals();
		expect(callback).toHaveBeenCalledOnce();
		expect(result.current.isLoading).toBe(true);
		expect(window.location.search).toBe('');
	});

	it('renews before expiry after a StrictMode mount', async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		store(user(120));
		const refresh = vi.spyOn(UserManager.prototype, 'signinSilent').mockResolvedValue(user(3600));
		const { result } = setup();
		await loaded(result);
		expect(refresh).not.toHaveBeenCalled();
		await act(() => vi.advanceTimersByTimeAsync(70_000));
		expect(refresh).toHaveBeenCalledOnce();
	});

	it('does not retry a failed renewal in a loop', async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		store(user(50));
		const refresh = vi.spyOn(UserManager.prototype, 'signinSilent').mockRejectedValue(new Error('down'));
		const { result } = setup();
		await loaded(result);
		await act(() => vi.advanceTimersByTimeAsync(30_000));
		expect(refresh).toHaveBeenCalledOnce();
	});

	it('shares one refresh between concurrent callers and the expiry event', async () => {
		store(user(-10));
		const { spy, release } = pendingRefresh();
		const { result } = setup();
		await loaded(result);
		const tokens = [result.current.getAccessToken(), result.current.getAccessToken()];
		await act(async () => release());
		await expect(Promise.all(tokens)).resolves.toEqual(['fresh', 'fresh']);
		expect(spy).toHaveBeenCalledOnce();
	});

	it('returns no token and sets the error when a refresh fails', async () => {
		store(user(-10));
		vi.spyOn(UserManager.prototype, 'signinSilent').mockRejectedValue('boom');
		const { result } = setup();
		await loaded(result);
		let token: string | null = 'unset';
		await act(async () => void (token = await result.current.getAccessToken()));
		expect(token).toBeNull();
		expect(result.current.error).toBeInstanceOf(AuthError);
		expect(result.current.isAuthenticated).toBe(false);
	});

	it('does not refresh without a refresh token', async () => {
		const expired = user(-10);
		expired.refresh_token = undefined;
		store(expired);
		const refresh = vi.spyOn(UserManager.prototype, 'signinSilent');
		const { result } = setup();
		await loaded(result);
		await expect(result.current.getAccessToken()).resolves.toBeNull();
		expect(refresh).not.toHaveBeenCalled();
	});

	it.each(['sessionStorage', 'localStorage'] as const)(
		'opens no iframe for a session removed from %s by someone else',
		async (storageType) => {
			vi.useFakeTimers({ shouldAdvanceTime: true });
			vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
			window[storageType].setItem(STORE_KEY, user(120).toStorageString());
			const { result } = setup({ storageType });
			await loaded(result);
			const append = vi.spyOn(window.document.body, 'appendChild');
			window[storageType].removeItem(STORE_KEY);
			await act(() => vi.advanceTimersByTimeAsync(70_000));
			expect(append.mock.calls.filter(([node]) => node instanceof HTMLIFrameElement)).toEqual([]);
			expect(result.current.error?.message).toBe('No silent_redirect_uri configured');
			vi.unstubAllGlobals();
		},
	);

	it('forwards sign-in, sign-out and clearing', async () => {
		store(user(3600));
		const redirect = vi.spyOn(UserManager.prototype, 'signinRedirect').mockResolvedValue();
		const popup = vi.spyOn(UserManager.prototype, 'signinPopup').mockResolvedValue(user(3600));
		const signout = vi.spyOn(UserManager.prototype, 'signoutRedirect').mockResolvedValue();
		const { result } = setup();
		await loaded(result);
		await act(async () => {
			await result.current.login();
			await result.current.loginWithPopup();
			await result.current.logout();
		});
		expect([redirect, popup, signout].map((spy) => spy.mock.calls.length)).toEqual([1, 1, 1]);
		await act(() => result.current.clearSession());
		await waitFor(() => expect(result.current.isAuthenticated).toBe(false));
		expect(sessionStorage.getItem(STORE_KEY)).toBeNull();
	});

	it('ignores settings outside the allowlist', async () => {
		let settings: UserManager['settings'] | undefined;
		vi.spyOn(UserManager.prototype, 'signinRedirect').mockImplementation(async function (this: UserManager) {
			settings = this.settings;
		});
		const { result } = setup({ disablePKCE: true, client_secret: 'x', response_type: 'token' });
		await loaded(result);
		await result.current.login();
		expect(settings).toMatchObject({ disablePKCE: false, response_type: 'code' });
		expect(settings?.client_secret).toBeUndefined();
	});

	it.each(['http://id.example.com', 'not a url', 'https://user@id.example.com', 'ftp://localhost'])(
		'rejects the authority %s',
		(authority) => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			expect(() => setup({ authority })).toThrow(AuthError);
		},
	);

	it.each(['http://localhost:8080/r', 'http://127.0.0.1/r', 'http://[::1]/r'])('accepts %s', async (authority) => {
		const { result } = setup({ authority });
		await loaded(result);
		expect(result.current.error).toBeNull();
	});

	it('throws outside the provider', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(() => renderHook(useAuth)).toThrowError(expect.objectContaining({ code: 'OUTSIDE_PROVIDER' }) as Error);
	});
});
