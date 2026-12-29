import { Component, type ContextType, type ErrorInfo, type ReactNode } from 'react';
import { FederationContext } from './context.js';

export interface RemoteErrorBoundaryProps {
	children: ReactNode;
	fallback: ReactNode | ((error: Error, reset: () => void) => ReactNode);
	onError?: (error: Error, info: ErrorInfo) => void;
	/** The boundary resets when this value changes. */
	resetKey?: string;
}

interface State {
	error: Error | null;
	resetKey: string | undefined;
}

/** Shows `fallback` when a remote fails to load or render. */
export class RemoteErrorBoundary extends Component<RemoteErrorBoundaryProps, State> {
	static override contextType = FederationContext;
	declare context: ContextType<typeof FederationContext>;

	override state: State = { error: null, resetKey: this.props.resetKey };

	static getDerivedStateFromError(error: Error): Partial<State> {
		return { error };
	}

	static getDerivedStateFromProps(props: RemoteErrorBoundaryProps, state: State): State | null {
		return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
	}

	override componentDidCatch(error: Error, info: ErrorInfo): void {
		// The next attempt loads afresh.
		this.context?.cache.evictFailed();
		this.props.onError?.(error, info);
	}

	reset = (): void => {
		this.setState({ error: null });
	};

	override render(): ReactNode {
		const { error } = this.state;
		if (error === null) return this.props.children;
		const { fallback } = this.props;
		return typeof fallback === 'function' ? fallback(error, this.reset) : fallback;
	}
}
