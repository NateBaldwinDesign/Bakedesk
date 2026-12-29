/** The deploy's commit count never resets when package.json starts a new minor or major release (D-214, D-243). */
export function deploymentVersion(baseVersion: string, deploymentNumber?: string): string {
  const parts = baseVersion.split('.').map(Number);
  if (
    parts.length !== 3 ||
    parts.some((part) => !Number.isSafeInteger(part) || part < 0) ||
    parts.join('.') !== baseVersion
  ) {
    throw new Error('package.json version must be a stable semantic version, such as 0.1.0.');
  }
  if (deploymentNumber === undefined) return baseVersion;

  const count = Number(deploymentNumber);
  if (!Number.isSafeInteger(count) || count < 1 || String(count) !== deploymentNumber) {
    throw new Error('BAKEDESK_DEPLOYMENT_NUMBER must be a positive whole number: the number of commits deployed.');
  }

  const [major, minor, basePatch] = parts;
  const patch = basePatch + count;
  if (!Number.isSafeInteger(patch)) throw new Error('The deployment patch version is too large.');
  return `${major}.${minor}.${patch}`;
}
