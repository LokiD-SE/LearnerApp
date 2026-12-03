// Runs ci-demo-only.spec.ts, a file that contains a forgotten test.only, with the same CI policy as
// ci-demo.config.ts (forbidOnly when the CI variable is set).
import { defineConfig } from '@playwright/test';
import base from './ci-demo.config';

export default defineConfig({ ...base, testMatch: 'ci-demo-only.spec.ts' });
