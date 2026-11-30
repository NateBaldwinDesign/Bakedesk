/**
 * Fails when a package in package.json has no entry in docs/DECISIONS.md (plan Section 0A).
 * An entry counts when the package name appears in backticks. Run with `npm run check:deps`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function undocumentedPackages(pkg: { dependencies?: object; devDependencies?: object }, decisions: string) {
  const names = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})];
  return names.filter((name) => !decisions.includes(`\`${name}\``));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const missing = undocumentedPackages(JSON.parse(read('package.json')), read('docs/DECISIONS.md'));
  if (missing.length) {
    console.error(`Add a docs/DECISIONS.md entry (name in backticks) for: ${missing.join(', ')}`);
    process.exit(1);
  }
  console.log('Every package has a decision entry.');
}
