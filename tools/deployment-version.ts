/** Workflow run numbers never reset when package.json starts a new minor or major release. */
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

  const runNumber = Number(deploymentNumber);
  if (!Number.isSafeInteger(runNumber) || runNumber < 1 || String(runNumber) !== deploymentNumber) {
    throw new Error('BAKEDESK_DEPLOYMENT_NUMBER must be a positive whole workflow run number.');
  }

  const [major, minor, basePatch] = parts;
  const patch = basePatch + runNumber;
  if (!Number.isSafeInteger(patch)) throw new Error('The deployment patch version is too large.');
  return `${major}.${minor}.${patch}`;
}
