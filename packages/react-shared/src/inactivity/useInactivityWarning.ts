import { useCallback, useEffect, useRef, useState } from 'react';
import { ReactSharedError } from '../errors.js';

const ACTIVITY_EVENTS = ['mousedown', 'keydown', 'scroll', 'touchstart'] as const;
// The longest delay a timer accepts.
const MAX_DELAY_MS = 2 ** 31 - 1;

export interface InactivityWarningConfig {
	/** Called once when the session expires. */
	onTimeout: () => void | Promise<void>;
	/** Receives errors thrown by `onTimeout`. */
	onError?: (error: unknown) => void;
	/** Defaults to 60. */
	timeoutMinutes?: number;
	/** Seconds before expiry at which the warning starts. Defaults to 300. */
	warningSeconds?: number;
}

export interface UseInactivityWarningReturn {
	isWarningActive: boolean;
	countdownSeconds: number;
	/** Starts the full timeout again. After the deadline it expires the session instead. */
	extendSession: () => void;
	/** Hides the warning. The session still expires at the same time. */
	dismissWarning: () => void;
}

interface Session {
	deadline: number;
	expired: boolean;
	dismissed: boolean;
}

/**
 * Warns about and reports inactivity against a wall-clock deadline, so sleeping or
 * throttled tabs cannot extend it. A convenience for the user, not a security control.
 */
export function useInactivityWarning(config: InactivityWarningConfig): UseInactivityWarningReturn {
	const timeoutMs = (config.timeoutMinutes ?? 60) * 60_000;
	const warningMs = (config.warningSeconds ?? 300) * 1000;
	if (!(warningMs >= 0 && warningMs < timeoutMs && Number.isFinite(timeoutMs))) {
		throw new ReactSharedError('warningSeconds must be at least 0 and less than the timeout', 'INVALID_INACTIVITY_CONFIG');
	}

	const [countdownSeconds, setCountdown] = useState(0);
	const session = useRef<Session | null>(null);
	const callbacks = useRef(config);
	useEffect(() => {
		callbacks.current = config;
	});
	const schedule = useRef<() => void>(() => {});

	const reset = useCallback(() => {
		session.current = { deadline: Date.now() + timeoutMs, expired: false, dismissed: false };
	}, [timeoutMs]);

	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		// Kept across effect re-runs, so that StrictMode or new callbacks cannot extend or expire twice.
		session.current ??= { deadline: Date.now() + timeoutMs, expired: false, dismissed: false };

		const report = (error: unknown) => callbacks.current.onError?.(error);
		const tick = () => {
			clearTimeout(timer);
			const current = session.current!;
			if (current.expired) return;
			const remaining = current.deadline - Date.now();
			if (remaining <= 0) {
				current.expired = true;
				setCountdown(0);
				try {
					Promise.resolve(callbacks.current.onTimeout()).catch(report);
				} catch (error) {
					report(error);
				}
				return;
			}
			const warning = remaining <= warningMs;
			setCountdown(warning && !current.dismissed ? Math.ceil(remaining / 1000) : 0);
			// While warning, wake at each whole second of the countdown.
			const delay = warning ? remaining % 1000 || 1000 : remaining - warningMs;
			timer = setTimeout(tick, Math.min(delay, MAX_DELAY_MS));
		};
		schedule.current = tick;

		const onActivity = () => {
			const current = session.current!;
			if (current.expired) return;
			// Passive activity neither hides the warning nor revives a session past its deadline.
			if (Date.now() >= current.deadline - warningMs) tick();
			else current.deadline = Date.now() + timeoutMs;
		};
		const onVisibility = () => {
			if (!document.hidden) tick();
		};
		const options = { capture: true, passive: true };
		for (const event of ACTIVITY_EVENTS) document.addEventListener(event, onActivity, options);
		document.addEventListener('visibilitychange', onVisibility);
		tick();
		return () => {
			clearTimeout(timer);
			schedule.current = () => {};
			for (const event of ACTIVITY_EVENTS) document.removeEventListener(event, onActivity, options);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	}, [timeoutMs, warningMs]);

	const extendSession = useCallback(() => {
		const current = session.current;
		// Too late to extend: let the deadline take effect. An explicit call after expiry starts a new session.
		if (!current || current.expired || Date.now() < current.deadline) reset();
		schedule.current();
	}, [reset]);

	const dismissWarning = useCallback(() => {
		if (session.current) session.current.dismissed = true;
		schedule.current();
	}, []);

	return { isWarningActive: countdownSeconds > 0, countdownSeconds, extendSession, dismissWarning };
}
