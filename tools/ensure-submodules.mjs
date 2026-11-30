// Makes sure the Chromagentic submodule is checked out before anything builds.
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

const entry = 'vendor/chromagentic/src/index.ts';

if (!existsSync(entry)) {
  try {
    execSync('git submodule update --init --recursive', { stdio: 'inherit' });
  } catch {
    // Fall through to the message below.
  }
}

if (!existsSync(entry)) {
  console.error(
    `Missing ${entry}. Run "git submodule update --init --recursive" (or clone with --recurse-submodules).`,
  );
  process.exit(1);
}
