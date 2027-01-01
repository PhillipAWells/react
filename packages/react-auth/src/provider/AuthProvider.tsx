import type { User } from 'oidc-client-ts';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AuthError } from '../errors/index.js';
import type { KeycloakAuthConfig } from './config.js';
import { createSession } from './session.js';

export interface AuthState {
	readonly isAuthenticated: boolean;
	readonly isLoading: boolean;
	readonly user: User | null;
	readonly error: Error | null;
}

export interface AuthContextValue extends AuthState {
	readonly login: () => Promise<void>;
	readonly loginWithPopup: () => Promise<void>;
	/** Signs out at the identity provider. */
	readonly logout: () => Promise<void>;
	/** A current access token, refreshed if it has expired, or `null`. */
	readonly getAccessToken: () => Promise<string | null>;
	/** Forgets the local session only. */
	readonly clearSession: () => Promise<void>;
}

export interface AuthProviderProps extends KeycloakAuthConfig {
	children: ReactNode;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const asError = (error: unknown) =>
	error instanceof Error ? error : new AuthError('Authentication failed', 'AUTH_ERROR', { cause: error });

const signedIn = (user: User | null): AuthState => ({
	isAuthenticated: user !== null && !user.expired,
	isLoading: false,
	user,
	error: null,
});

/** Props are read on the first render only, except `onSigninCallback`: the newest one is used. */
export function AuthProvider({ children, ...config }: AuthProviderProps) {
	const [session] = useState(() => createSession(config));
	const [state, setState] = useState<AuthState>({ isAuthenticated: false, isLoading: true, user: null, error: null });
	const onSigninCallback = useRef(config.onSigninCallback);
	const notified = useRef(false);
	useEffect(() => {
		onSigninCallback.current = config.onSigninCallback;
	});

	const actions = useMemo(() => {
		const fail = (error: unknown) => setState((old) => ({ ...old, isLoading: false, error: asError(error) }));
		return {
			fail,
			login: () => session.manager.signinRedirect(),
			loginWithPopup: async () => {
				setState(signedIn(await session.manager.signinPopup()));
			},
			logout: async () => {
				await session.settle();
				await session.manager.signoutRedirect();
			},
			clearSession: async () => {
				await session.settle();
				await session.manager.removeUser();
			},
			getAccessToken: async () => {
				try {
					return await session.getAccessToken();
				} catch (error) {
					fail(error);
					return null;
				}
			},
		};
	}, [session]);

	useEffect(() => {
		let active = true;
		const { events } = session.manager;
		const loaded = (user: User) => setState(signedIn(user));
		const signedOut = () => setState(signedIn(null));
		const renew = () => {
			session.refresh().catch(actions.fail);
		};
		const expired = () => {
			setState((old) => ({ ...old, isAuthenticated: false }));
			renew();
		};
		events.addUserLoaded(loaded);
		events.addUserUnloaded(signedOut);
		events.addUserSignedOut(signedOut);
		events.addAccessTokenExpiring(renew);
		events.addAccessTokenExpired(expired);

		void (async () => {
			try {
				const callback = await session.initialise();
				// A popup window stays loading until it is closed.
				if (!active || callback.popup) return;
				// Reading the user also starts the expiry timers that renewal depends on.
				const user = await session.read();
				if (!active) return;
				setState(signedIn(user));
				if (callback.signedIn && !notified.current) {
					notified.current = true;
					onSigninCallback.current?.(callback.signedIn);
				}
				if (user?.expired) renew();
			} catch (error) {
				if (active) actions.fail(error);
			}
		})();

		return () => {
			active = false;
			events.removeUserLoaded(loaded);
			events.removeUserUnloaded(signedOut);
			events.removeUserSignedOut(signedOut);
			events.removeAccessTokenExpiring(renew);
			events.removeAccessTokenExpired(expired);
			// Stops the timers. The listeners are gone, so no state changes.
			void events.unload();
		};
	}, [session, actions]);

	const value = useMemo<AuthContextValue>(() => {
		const { fail: _fail, ...rest } = actions;
		return { ...state, ...rest };
	}, [state, actions]);

	return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
	const context = useContext(AuthContext);
	if (!context) throw new AuthError('useAuth must be used within an AuthProvider', 'OUTSIDE_PROVIDER');
	return context;
}
