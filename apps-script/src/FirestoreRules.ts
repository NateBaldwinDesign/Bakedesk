/**
 * The Firestore rules the shop installs in the baker's Firebase project (FB-04, D-168), and the steps to install
 * them through the Firebase Rules API. Pure: Google.ts passes in the function that sends each request.
 */

/**
 * Anyone may read the published menu and the blog's published posts (BLOG-02), and anyone holding an order link may
 * read that one order page copy (FB-07); nobody may list the copies. Only devices listed in `devices/main` (by the shop script, after an owner
 * sign-in) may read the shop's data. Nothing in a browser may write; the shop script's own access isn't limited by rules.
 */
export const FIRESTORE_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /storefront/current {
      allow get: if true;
    }
    match /invoices/{token} {
      allow get: if true;
    }
    match /blog/current {
      allow get: if true;
    }
    match /blogPosts/{slug} {
      allow get: if true;
    }
    match /shops/main/{document=**} {
      allow read: if request.auth != null
        && request.auth.uid in get(/databases/$(database)/documents/devices/main).data;
    }
  }
}
`;

export interface RulesRequest {
  method: 'get' | 'post' | 'patch';
  url: string;
  headers: Record<string, string>;
  body?: unknown;
}

export interface RulesAnswer {
  status: number;
  json: unknown;
}

const API = 'https://firebaserules.googleapis.com/v1';

const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;

/** The first file's text in a ruleset answer, or null. */
function rulesText(ruleset: unknown): string | null {
  const files = field(field(ruleset, 'source'), 'files');
  const content = Array.isArray(files) ? field(files[0], 'content') : undefined;
  return typeof content === 'string' ? content : null;
}

function check(answer: RulesAnswer, step: string): void {
  if (answer.status !== 200) {
    const message = field(field(answer.json, 'error'), 'message');
    throw new Error(`${step} failed (${answer.status})${typeof message === 'string' ? `: ${message}` : ''}`);
  }
}

/** Installs `rules` unless they're already the live ones. Throws with the step that failed. */
export function installRules(
  projectId: string,
  send: (request: RulesRequest) => RulesAnswer,
  rules: string = FIRESTORE_RULES,
): 'unchanged' | 'installed' {
  // The Rules API bills the call to a project; without this header it picks Google's, which refuses.
  const headers = { 'X-Goog-User-Project': projectId };
  const project = `${API}/projects/${projectId}`;
  const releaseName = `projects/${projectId}/releases/cloud.firestore`;

  const release = send({ method: 'get', url: `${API}/${releaseName}`, headers });
  const exists = release.status === 200;
  if (!exists && release.status !== 404) check(release, 'Reading the current rules');
  const liveName = field(release.json, 'rulesetName');
  if (exists && typeof liveName === 'string') {
    const live = send({ method: 'get', url: `${API}/${liveName}`, headers });
    check(live, 'Reading the current rules');
    if (rulesText(live.json) === rules) return 'unchanged';
  }

  const made = send({
    method: 'post',
    url: `${project}/rulesets`,
    headers,
    body: { source: { files: [{ name: 'firestore.rules', content: rules }] } },
  });
  check(made, 'Saving the new rules');
  const rulesetName = field(made.json, 'name');
  if (typeof rulesetName !== 'string') throw new Error('Saving the new rules failed: no ruleset name came back');

  const installed = exists
    ? send({ method: 'patch', url: `${API}/${releaseName}`, headers, body: { release: { name: releaseName, rulesetName } } })
    : send({ method: 'post', url: `${project}/releases`, headers, body: { name: releaseName, rulesetName } });
  check(installed, 'Turning on the new rules');
  return 'installed';
}

/** Turns a failed rules install into the line for showProblems, with the fix when we know it. */
export function rulesFailureMessage(detail: string): string {
  const fix = /insufficient authentication scopes/i.test(detail)
    ? ' Fix: replace appsscript.json with the new copy (it adds the Firebase permission), save, and run authorize again.'
    : '';
  return `Installing the Firestore rules failed: ${detail.replace(/\.$/, '')}.${fix}`;
}
