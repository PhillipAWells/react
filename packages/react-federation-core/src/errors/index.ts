export type FederationErrorCode =
	'INVALID_CONFIG' | 'MODULE_LOAD_ERROR' | 'ORIGIN_ERROR' | 'INTEGRITY_ERROR' | 'MODULE_NOT_FOUND' | 'SERVICE_CONNECTION_ERROR';

/** Base of every error this package throws. */
export class FederationError extends Error {
	readonly code: FederationErrorCode;

	constructor(message: string, code: FederationErrorCode, options?: { cause?: unknown }) {
		super(message, options);
		this.name = new.target.name;
		this.code = code;
	}
}

/** A remote module could not be loaded. */
export class ModuleLoadError extends FederationError {
	constructor(message: string, options?: { cause?: unknown; code?: FederationErrorCode }) {
		super(message, options?.code ?? 'MODULE_LOAD_ERROR', options);
	}
}

/** Why the URL policy refused a URL. */
export type UrlRejection = 'not-absolute' | 'too-long' | 'scheme' | 'userinfo' | 'origin';

/** A URL the policy does not allow. */
export class OriginError extends ModuleLoadError {
	readonly reason: UrlRejection;

	constructor(message: string, reason: UrlRejection) {
		super(message, { code: 'ORIGIN_ERROR' });
		this.reason = reason;
	}
}

/** Bytes that could not be verified against their integrity value. */
export class IntegrityError extends ModuleLoadError {
	constructor(message: string, options?: { cause?: unknown }) {
		super(message, { ...options, code: 'INTEGRITY_ERROR' });
	}
}

export class ModuleNotFoundError extends FederationError {
	readonly moduleName: string;

	constructor(moduleName: string) {
		super(`Module "${moduleName}" was not found in the registry`, 'MODULE_NOT_FOUND');
		this.moduleName = moduleName;
	}
}

/** The registry could not be queried or gave an unusable answer. */
export class ServiceConnectionError extends FederationError {
	readonly status: number | undefined;

	constructor(message: string, options?: { cause?: unknown; status?: number }) {
		super(message, 'SERVICE_CONNECTION_ERROR', options);
		this.status = options?.status;
	}
}
