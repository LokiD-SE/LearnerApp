// The sample suite in ./cfg-sample-suite, configured by the exercise's buildConfig(process.env).
// tests/config/cfg-build-config.spec.ts lists it with `playwright test -c support/cfg-sample-config.ts --list`.
import { buildConfig } from '../exercises/config/cfg-build-config';

export default { ...buildConfig(process.env), testDir: './cfg-sample-suite' };
