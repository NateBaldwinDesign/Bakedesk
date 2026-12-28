import { describe, expect, it } from 'vitest';
import { deployDispatchUrl, GITHUB_KEY, githubRepoName, siteUpdateText } from './siteDeploy';

describe('site deploy (BLOG-06)', () => {
  it('accepts only GitHub repository names', () => {
    expect(githubRepoName(' NateBaldwinDesign/Bakedesk ')).toBe('NateBaldwinDesign/Bakedesk');
    expect(githubRepoName('owner/my.repo_2')).toBe('owner/my.repo_2');
    for (const bad of ['', 'Bakedesk', 'a/b/c', 'owner/..', '-owner/repo', 'owner/repo?x=1', 'https://github.com/a/b']) {
      expect(githubRepoName(bad)).toBeNull();
    }
  });

  it('points at the deploy workflow', () => {
    expect(deployDispatchUrl('owner/repo')).toBe('https://api.github.com/repos/owner/repo/actions/workflows/deploy.yml/dispatches');
  });

  it('recognizes GitHub keys', () => {
    expect(GITHUB_KEY.test(`github_pat_${'A1_'.repeat(20)}`)).toBe(true);
    expect(GITHUB_KEY.test(`ghp_${'a'.repeat(36)}`)).toBe(true);
    expect(GITHUB_KEY.test('my password')).toBe(false);
  });

  it('tells the baker when the blog will change', () => {
    expect(siteUpdateText('started')).toMatch(/about 10 minutes/);
    expect(siteUpdateText('off')).toMatch(/next site update/);
    expect(siteUpdateText('failed')).toMatch(/Update the blog/);
  });
});
