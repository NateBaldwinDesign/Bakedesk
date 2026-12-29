import { describe, expect, it } from 'vitest';
import { deploymentVersion } from './deployment-version';

describe('deploymentVersion', () => {
  it('keeps the package version for local builds', () => {
    expect(deploymentVersion('0.1.0')).toBe('0.1.0');
  });

  it('advances the patch with each workflow run, including manual deployments', () => {
    expect(deploymentVersion('0.1.0', '41')).toBe('0.1.41');
    expect(deploymentVersion('0.1.0', '42')).toBe('0.1.42');
    expect(deploymentVersion('0.1.0', '42')).toBe('0.1.42');
    expect(deploymentVersion('0.1.3', '42')).toBe('0.1.45');
  });

  it('preserves deliberate minor and major releases', () => {
    expect(deploymentVersion('0.2.0', '43')).toBe('0.2.43');
    expect(deploymentVersion('1.0.0', '44')).toBe('1.0.44');
  });

  it.each(['', '01.2.3', '1.02.3', '1.2.03', '1.2', 'v1.2.3', '1.2.3-beta.1', '1.2.3+build', '1.2.3\n', '9007199254740992.0.0'])(
    'rejects invalid or non-stable base version %j',
    (version) => {
      expect(() => deploymentVersion(version, '1')).toThrow('package.json version');
    },
  );

  it.each(['', '0', '-1', '1.5', '01', ' 2', '2\n', 'NaN', '9007199254740992'])(
    'fails the build instead of silently reusing a version for invalid deployment number %j',
    (number) => {
      expect(() => deploymentVersion('0.1.0', number)).toThrow('BAKEDESK_DEPLOYMENT_NUMBER');
    },
  );

  it('rejects patch overflow', () => {
    expect(() => deploymentVersion('0.1.9007199254740991', '1')).toThrow('patch');
  });
});
