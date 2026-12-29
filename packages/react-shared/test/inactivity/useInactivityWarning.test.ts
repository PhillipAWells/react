import { act, cleanup, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInactivityWarning, type InactivityWarningConfig } from '../../src/index.js';

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

const advance = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000));
const activity = () => act(() => void document.dispatchEvent(new Event('mousedown')));
const show = () => act(() => void document.dispatchEvent(new Event('visibilitychange')));

function setup(config: Partial<InactivityWarningConfig> = {}) {
	const onTimeout = vi.fn();
	const hook = renderHook(() => useInactivityWarning({ onTimeout, timeoutMinutes: 2, warningSeconds: 30, ...config }), {
		wrapper: StrictMode,
	});
	return { onTimeout, ...hook };
}

describe('useInactivityWarning', () => {
	it('warns, counts down and expires once', () => {
		const { result, onTimeout } = setup();
		advance(89);
		expect(result.current.isWarningActive).toBe(false);
		advance(1);
		expect(result.current).toMatchObject({ isWarningActive: true, countdownSeconds: 30 });
		advance(10);
		expect(result.current.countdownSeconds).toBe(20);
		advance(200);
		activity();
		show();
		expect(onTimeout).toHaveBeenCalledOnce();
		expect(result.current.isWarningActive).toBe(false);
	});

	it('extends on activity before the warning', () => {
		const { result, onTimeout } = setup();
		advance(60);
		activity();
		advance(89);
		expect(result.current.isWarningActive).toBe(false);
		advance(31);
		expect(onTimeout).toHaveBeenCalledOnce();
	});

	it('ignores activity during the warning but not extendSession', () => {
		const { result, onTimeout } = setup();
		advance(100);
		activity();
		expect(result.current.countdownSeconds).toBe(20);
		act(() => result.current.extendSession());
		expect(result.current.isWarningActive).toBe(false);
		advance(90);
		expect(result.current.countdownSeconds).toBe(30);
		expect(onTimeout).not.toHaveBeenCalled();
	});

	it.each([
		['the tab is shown', show],
		['activity arrives first', activity],
	])('expires without extending when %s after the deadline', (_name, wake) => {
		const { onTimeout } = setup();
		// The clock moves while timers are suspended.
		vi.setSystemTime(10 * 60_000);
		wake();
		expect(onTimeout).toHaveBeenCalledOnce();
		advance(600);
		expect(onTimeout).toHaveBeenCalledOnce();
	});

	it('does not extend a session past its deadline, and starts a new one after expiry', () => {
		const { result, onTimeout } = setup();
		vi.setSystemTime(10 * 60_000);
		act(() => result.current.extendSession());
		expect(onTimeout).toHaveBeenCalledOnce();
		act(() => result.current.extendSession());
		advance(120);
		expect(onTimeout).toHaveBeenCalledTimes(2);
	});

	it('keeps the deadline when the warning is dismissed', () => {
		const { result, onTimeout } = setup();
		advance(95);
		act(() => result.current.dismissWarning());
		expect(result.current.isWarningActive).toBe(false);
		advance(10);
		expect(result.current.isWarningActive).toBe(false);
		advance(15);
		expect(onTimeout).toHaveBeenCalledOnce();
	});

	it.each([
		['rejects', () => Promise.reject(new Error('no'))],
		[
			'throws',
			() => {
				throw new Error('no');
			},
		],
	])('reports an onTimeout that %s', async (_name, onTimeout) => {
		const onError = vi.fn();
		setup({ onTimeout, onError });
		await act(() => vi.advanceTimersByTimeAsync(120_000));
		expect(onError).toHaveBeenCalledOnce();
	});

	it.each([{ timeoutMinutes: 1, warningSeconds: 60 }, { timeoutMinutes: Number.NaN }, { warningSeconds: -1 }])('rejects %j', (config) => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(() => setup(config)).toThrowError(expect.objectContaining({ code: 'INVALID_INACTIVITY_CONFIG' }) as Error);
	});
});
