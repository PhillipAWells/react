import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef, StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InactivityWarningDialog, LoadingState, PageHeader, StatCard } from '../../src/index.js';

afterEach(cleanup);

describe('LoadingState', () => {
	it('shows a status with its message and forwards the ref', () => {
		const ref = createRef<HTMLDivElement>();
		render(<LoadingState ref={ref} size="large" message="Loading data" />, { wrapper: StrictMode });
		expect(screen.getByRole('status').textContent).toContain('Loading data');
		expect(ref.current).toBe(screen.getByRole('status'));
	});

	it('renders without a message', () => {
		render(<LoadingState />);
		expect(screen.getByRole('status').textContent).toBe('');
	});
});

describe('PageHeader', () => {
	it('renders title, subtitle and actions', () => {
		render(<PageHeader title="Home" subtitle="Welcome" actions={<button>Add</button>} />, { wrapper: StrictMode });
		expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Home');
		expect(screen.getByText('Welcome')).toBeDefined();
		expect(screen.getByRole('button', { name: 'Add' })).toBeDefined();
	});

	it('renders a title alone', () => {
		render(<PageHeader title="Home" />);
		expect(screen.queryByRole('button')).toBeNull();
	});
});

describe('StatCard', () => {
	it.each([
		[5, 'Trending up 5%'],
		[-3, 'Trending down 3%'],
	])('labels a change of %s', (change, label) => {
		render(<StatCard title="users" value={10} icon={<span>i</span>} change={change} />, { wrapper: StrictMode });
		expect(screen.getByLabelText(label)).toBeDefined();
	});

	it('omits the trend without a change', () => {
		render(<StatCard title="users" value="10" icon="i" color="info" />);
		expect(screen.queryByLabelText(/Trending/)).toBeNull();
	});
});

describe('InactivityWarningDialog', () => {
	const props = { open: true, countdownSeconds: 65, onStayLoggedIn: () => {}, onLogout: () => {} };

	it('shows the countdown and forwards both choices', () => {
		const onStayLoggedIn = vi.fn();
		const onLogout = vi.fn();
		render(<InactivityWarningDialog {...props} onStayLoggedIn={onStayLoggedIn} onLogout={onLogout} />, { wrapper: StrictMode });
		expect(screen.getByText('1:05')).toBeDefined();
		fireEvent.click(screen.getByRole('button', { name: 'Logout Now' }));
		expect(onLogout).toHaveBeenCalledOnce();
	});

	it('shows a generic message on logout failure and reports the error', async () => {
		const error = new Error('secret detail');
		const onError = vi.fn();
		const onStayLoggedIn = vi.fn();
		render(<InactivityWarningDialog {...props} onStayLoggedIn={onStayLoggedIn} onLogout={() => Promise.reject(error)} onError={onError} />);
		fireEvent.click(screen.getByRole('button', { name: 'Logout Now' }));
		await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Logout failed. Please try again.'));
		expect(onError).toHaveBeenCalledWith(error);
		expect(document.body.textContent).not.toContain('secret detail');
		fireEvent.click(screen.getByRole('button', { name: 'Stay Logged In' }));
		expect(onStayLoggedIn).toHaveBeenCalledOnce();
	});

	it('treats Escape as staying and ignores the backdrop', () => {
		const onStayLoggedIn = vi.fn();
		render(<InactivityWarningDialog {...props} onStayLoggedIn={onStayLoggedIn} />);
		const backdrop = document.querySelector('.MuiDialog-container')!;
		fireEvent.mouseDown(backdrop);
		fireEvent.click(backdrop);
		expect(onStayLoggedIn).not.toHaveBeenCalled();
		fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
		expect(onStayLoggedIn).toHaveBeenCalledOnce();
	});
});
