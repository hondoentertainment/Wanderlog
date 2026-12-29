import { defineConfig } from 'vitest/config';

/** Security rules, tested against the local Firestore emulator: `npm run test:emulator`. */
export default defineConfig({
  test: { environment: 'node', include: ['test/rules/**/*.test.ts'], fileParallelism: false },
});
