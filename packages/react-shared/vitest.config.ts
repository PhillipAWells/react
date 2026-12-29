import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		environment: 'jsdom',
		include: ['test/**/*.test.{ts,tsx}'],
		exclude: ['test/browser/**'],
		passWithNoTests: true,
		restoreMocks: true,
		// Kept low to leave the machine usable.
		maxWorkers: 2,
		coverage: {
			provider: 'v8',
			include: ['src/**/*.{ts,tsx}'],
			exclude: ['src/**/types.ts'],
			reporter: ['text'],
			thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
		},
	},
});
