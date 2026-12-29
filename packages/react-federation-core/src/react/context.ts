import { createContext, useContext } from 'react';
import type { FederationRegistryClient } from '../client/registry-client.js';
import { FederationError } from '../errors/index.js';
import type { ModuleCache } from './cache.js';

export interface FederationContextValue {
	client: FederationRegistryClient;
	cache: ModuleCache;
}

export const FederationContext = createContext<FederationContextValue | null>(null);

export function useFederation(): FederationContextValue {
	const context = useContext(FederationContext);
	if (!context) throw new FederationError('A FederationProvider is required', 'INVALID_CONFIG');
	return context;
}
