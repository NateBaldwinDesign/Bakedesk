/**
 * Starting a site deploy from the shop script (BLOG-06, D-233): after a change readers can see, the script asks GitHub
 * to run the "Verify and deploy" workflow, which rebuilds the blog from Firestore.
 */

/** `started`: GitHub is rebuilding the site. `off`: no GitHub key is saved. `failed`: GitHub said no. */
export const SITE_UPDATES = ['started', 'off', 'failed'] as const;
export type SiteUpdate = (typeof SITE_UPDATES)[number];

/** The script property that holds the GitHub key (Apps Script, Project Settings, Script properties). */
export const GITHUB_KEY_PROPERTY = 'GITHUB_DEPLOY_KEY';

/** A GitHub key: fine-grained (`github_pat_...`) or classic (`ghp_...`). */
export const GITHUB_KEY = /^(github_pat_[A-Za-z0-9_]{20,255}|ghp_[A-Za-z0-9]{36})$/;

const REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;

/** `owner/name` when `text` is a GitHub repository name, else null. */
export function githubRepoName(text: string): string | null {
  const name = text.trim();
  return REPO.test(name) && !name.includes('..') ? name : null;
}

/** GitHub's "run this workflow" address for the deploy workflow (`.github/workflows/deploy.yml`). */
export const deployDispatchUrl = (repo: string): string => `https://api.github.com/repos/${repo}/actions/workflows/deploy.yml/dispatches`;

/** What the baker reads after a save that changes the blog. */
export function siteUpdateText(update: SiteUpdate): string {
  switch (update) {
    case 'started':
      return 'The blog updates in about 10 minutes.';
    case 'off':
      return 'It shows on the blog after the next site update.';
    case 'failed':
      return 'The blog couldn’t start updating. Try Update the blog on the Posts page.';
  }
}
