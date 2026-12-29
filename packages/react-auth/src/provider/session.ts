import type { User, UserManager } from 'oidc-client-ts';
import { createUserManager, type KeycloakAuthConfig } from './config.js';

const CALLBACK_PARAMS = ['code', 'state', 'session_state', 'iss', 'error', 'error_description', 'error_uri'];

export type CallbackKind = 'redirect' | 'popup' | null;

/** Whether the current address is a sign-in callback, and of which kind. */
function callbackKind(config: KeycloakAuthConfig): CallbackKind {
	const current = new URL(window.location.href);
	const params = current.searchParams;
	if (!params.has('state') || !(params.has('code') || params.has('error'))) return null;
	const matches = (uri: string | undefined) => {
		if (!uri) return false;
		const target = new URL(uri, current);
		return target.origin === current.origin && target.pathname === current.pathname;
	};
	if (matches(config.popup_redirect_uri) && window.opener && window.opener !== window) return 'popup';
	return matches(config.redirect_uri) ? 'redirect' : null;
}

/** One OIDC client with the state that must survive effect re-runs. */
export function createSession(config: KeycloakAuthConfig) {
	const manager: UserManager = createUserManager(config);
	let refreshing: Promise<User | null> | undefined;
	let initialised: Promise<{ popup: boolean; signedIn: User | null }> | undefined;

	// The user last seen. `manager.getUser()` restarts the expiry timers, so a refresh that
	// read the user that way would be retried every second after a failure.
	let latest: User | null = null;
	manager.events.addUserLoaded((user) => {
		latest = user;
	});
	manager.events.addUserUnloaded(() => {
		latest = null;
	});

	async function read(): Promise<User | null> {
		latest = await manager.getUser();
		return latest;
	}

	/** The only way tokens are refreshed: a rotating refresh token must not be used twice. */
	function refresh(): Promise<User | null> {
		// Without a refresh token the library would fall back to a hidden iframe.
		if (!latest?.refresh_token) return Promise.resolve(null);
		refreshing ??= manager.signinSilent().finally(() => {
			refreshing = undefined;
		});
		return refreshing;
	}

	async function handleCallback() {
		const kind = callbackKind(config);
		if (kind === null) return { popup: false, signedIn: null };
		const url = window.location.href;
		const clean = new URL(url);
		for (const name of CALLBACK_PARAMS) clean.searchParams.delete(name);
		// Removed before the exchange, so the code does not stay in the history on failure.
		window.history.replaceState(window.history.state, '', clean.href);
		if (kind === 'popup') {
			await manager.signinPopupCallback(url);
			return { popup: true, signedIn: null };
		}
		return { popup: false, signedIn: await manager.signinRedirectCallback(url) };
	}

	return {
		manager,
		read,
		refresh,
		/** Handles a callback in the address, once however often it is called. */
		initialise: () => (initialised ??= handleCallback()),
		/** Lets a running refresh finish, so that it cannot restore a session being removed. */
		async settle(): Promise<void> {
			await refreshing?.catch(() => null);
		},
		async getAccessToken(): Promise<string | null> {
			let user = refreshing ? await refreshing : await read();
			if (user?.expired) user = await refresh();
			return user && !user.expired ? user.access_token : null;
		},
	};
}
