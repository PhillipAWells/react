export type ReactSharedErrorCode = 'INVALID_COLOR' | 'INVALID_INACTIVITY_CONFIG' | 'NOTIFICATION_CONTEXT_ERROR';

/** Every error this package throws. */
export class ReactSharedError extends Error {
	readonly code: ReactSharedErrorCode;

	constructor(message: string, code: ReactSharedErrorCode, options?: { cause?: unknown }) {
		super(message, options);
		this.name = 'ReactSharedError';
		this.code = code;
	}
}
