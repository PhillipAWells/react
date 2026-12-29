import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationProvider, useNotification } from '../../src/index.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

function Buttons() {
	const { showNotification } = useNotification();
	return <button onClick={() => [1, 2, 3, 4, 5].forEach((n) => showNotification(`note ${n}`, 'info'))}>show</button>;
}

const wrapper = ({ children }: { children: ReactNode }) => (
	<StrictMode>
		<NotificationProvider>{children}</NotificationProvider>
	</StrictMode>
);

const messages = () => screen.queryAllByRole('alert').map((alert) => alert.textContent);

describe('notifications', () => {
	it('shows three at most and queues the rest', () => {
		render(<Buttons />, { wrapper });
		fireEvent.click(screen.getByText('show'));
		expect(messages()).toEqual(['note 1', 'note 2', 'note 3']);
		fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
		act(() => void vi.advanceTimersByTime(1000));
		expect(messages()).toEqual(['note 2', 'note 3', 'note 4']);
	});

	it('closes by itself after the duration', () => {
		const { result } = renderHook(useNotification, { wrapper });
		act(() => result.current.showNotification('short', 'success', { duration: 500 }));
		expect(messages()).toEqual(['short']);
		act(() => void vi.advanceTimersByTime(600));
		act(() => void vi.advanceTimersByTime(1000));
		expect(messages()).toEqual([]);
	});

	it('throws outside a provider', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(() => renderHook(useNotification)).toThrowError(expect.objectContaining({ code: 'NOTIFICATION_CONTEXT_ERROR' }) as Error);
	});
});
