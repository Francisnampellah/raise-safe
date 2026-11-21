import { defineConfig } from 'vitest/config';

// Live model evaluation, kept out of the default `pnpm test` run.
export default defineConfig({ test: { include: ['evals/**/*.eval.ts'] } });
