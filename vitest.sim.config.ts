import { defineConfig } from 'vitest/config';

// The headless simulators (tests/sim): `npm run balance` plays bot campaigns (split over tests/sim/report-*.test.ts so
// they run in parallel) and tests/sim/setup.ts writes docs/balance/report.md. Hard limit: 10 minutes for the whole run.
export default defineConfig({
  define: { __GAME_VERSION__: JSON.stringify('sim') },
  test: {
    include: ['tests/sim/**/*.test.ts', 'tests/sim/**/*.sim.ts'],
    environment: 'node',
    globalSetup: ['tests/sim/setup.ts'],
    testTimeout: 600_000,
    hookTimeout: 600_000,
  },
});
