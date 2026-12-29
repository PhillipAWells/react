import { Suspense, type ReactNode } from 'react';
import { useFederatedModule, type UseFederatedModuleOptions } from './hooks.js';
import { RemoteErrorBoundary, type RemoteErrorBoundaryProps } from './RemoteErrorBoundary.js';

export interface RemoteComponentProps extends UseFederatedModuleOptions {
	/** Module name in the registry. */
	name: string;
	/** Props for the remote component. */
	componentProps?: Record<string, unknown>;
	/** Shown while loading. */
	fallback?: ReactNode;
	errorFallback?: RemoteErrorBoundaryProps['fallback'];
	onError?: RemoteErrorBoundaryProps['onError'];
}

function Remote({ name, range, exportName, componentProps }: RemoteComponentProps) {
	const Loaded = useFederatedModule(name, { range, exportName });
	return <Loaded {...componentProps} />;
}

/** A remote component with its own `Suspense` and error boundaries. */
export function RemoteComponent(props: RemoteComponentProps) {
	const { name, range, exportName, fallback = null, errorFallback = 'Failed to load remote module', onError } = props;
	return (
		<RemoteErrorBoundary resetKey={JSON.stringify([name, range, exportName])} fallback={errorFallback} onError={onError}>
			<Suspense fallback={fallback}>
				<Remote {...props} />
			</Suspense>
		</RemoteErrorBoundary>
	);
}
