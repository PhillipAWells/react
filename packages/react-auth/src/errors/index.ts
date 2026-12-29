export type AuthErrorCode = 'AUTH_ERROR' | 'INVALID_CONFIG' | 'OUTSIDE_PROVIDER';

/** Every error this package creates. */
export class AuthError extends Error {
	readonly code: AuthErrorCode;

	constructor(message: string, code: AuthErrorCode = 'AUTH_ERROR', options?: { cause?: unknown }) {
		super(message, options);
		this.name = 'AuthError';
		this.code = code;
	}
}
