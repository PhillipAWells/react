import { UserManager, WebStorageStateStore, type User, type UserManagerSettings } from 'oidc-client-ts';
import { AuthError } from '../errors/index.js';

export type StorageType = 'sessionStorage' | 'localStorage';

/** The only settings that reach the OIDC client. PKCE, the code flow and token renewal are fixed. */
export interface KeycloakAuthConfig {
	/** Issuer URL. `https`, except on a loopback host. */
	authority: string;
	client_id: string;
	redirect_uri: string;
	post_logout_redirect_uri?: string;
	popup_redirect_uri?: string;
	/** Defaults to `openid profile email`. */
	scope?: string;
	/** Loads further claims from the userinfo endpoint. */
	loadUserInfo?: boolean;
	/** Where tokens are kept. Defaults to `sessionStorage`. */
	storageType?: StorageType;
	/** Called after a redirect sign-in completes. */
	onSigninCallback?: (user: User) => void;
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

function checkAuthority(authority: string): void {
	let url: URL;
	try {
		url = new URL(authority);
	} catch {
		throw new AuthError('authority must be an absolute URL', 'INVALID_CONFIG');
	}
	if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.has(url.hostname))) {
		throw new AuthError('authority must use https, except on a loopback host', 'INVALID_CONFIG');
	}
	if (url.username || url.password) throw new AuthError('authority must not contain user information', 'INVALID_CONFIG');
}

/** Fields are copied one by one, so nothing else from untyped callers gets through. */
export function createUserManager(config: KeycloakAuthConfig): UserManager {
	checkAuthority(config.authority);
	const settings: UserManagerSettings = {
		authority: config.authority,
		client_id: config.client_id,
		redirect_uri: config.redirect_uri,
		post_logout_redirect_uri: config.post_logout_redirect_uri,
		popup_redirect_uri: config.popup_redirect_uri,
		scope: config.scope ?? 'openid profile email',
		loadUserInfo: config.loadUserInfo === true,
		response_type: 'code',
		// The library's own renewal would refresh beside ours; see session.ts.
		automaticSilentRenew: false,
		// Empty, not absent (that means `redirect_uri`): `signinSilent` then throws instead of
		// opening an iframe when the stored session is gone, for example cleared by another tab.
		silent_redirect_uri: '',
		validateSubOnSilentRenew: true,
	};
	if (typeof window !== 'undefined') {
		const store = config.storageType === 'localStorage' ? window.localStorage : window.sessionStorage;
		settings.userStore = new WebStorageStateStore({ store });
		settings.stateStore = new WebStorageStateStore({ store: window.sessionStorage });
	}
	return new UserManager(settings);
}
