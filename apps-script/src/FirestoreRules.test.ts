import { describe, expect, it } from 'vitest';
import { FIRESTORE_RULES, installRules, rulesFailureMessage, type RulesAnswer, type RulesRequest } from './FirestoreRules';

const API = 'https://firebaserules.googleapis.com/v1';
const RELEASE = `${API}/projects/demo-shop/releases/cloud.firestore`;

function fakeApi(answers: Record<string, RulesAnswer>) {
  const sent: RulesRequest[] = [];
  const send = (request: RulesRequest) => {
    sent.push(request);
    return answers[`${request.method} ${request.url}`] ?? { status: 500, json: { error: { message: 'unexpected' } } };
  };
  return { sent, send };
}

const live = (content: string): Record<string, RulesAnswer> => ({
  [`get ${RELEASE}`]: { status: 200, json: { rulesetName: 'projects/demo-shop/rulesets/old' } },
  [`get ${API}/projects/demo-shop/rulesets/old`]: { status: 200, json: { source: { files: [{ content }] } } },
});

describe('installRules', () => {
  it('lets only listed devices read the shop’s data, and keeps the menu public', () => {
    expect(FIRESTORE_RULES).toContain('match /storefront/current');
    expect(FIRESTORE_RULES).toContain('request.auth.uid in get(/databases/$(database)/documents/devices/main).data');
    expect(FIRESTORE_RULES).not.toMatch(/allow (write|create|update|delete)/);
    expect(FIRESTORE_RULES).toContain('match /invoices/{token} {\n      allow get: if true;');
    expect(FIRESTORE_RULES).not.toMatch(/allow (read|list)[^;]*;[^}]*invoices|invoices[^}]*allow (read|list)/);
  });

  it('changes nothing when the rules are already live', () => {
    const api = fakeApi(live(FIRESTORE_RULES));
    expect(installRules('demo-shop', api.send)).toBe('unchanged');
    expect(api.sent.map((request) => request.method)).toEqual(['get', 'get']);
  });

  it('saves and turns on new rules, naming the project on every call', () => {
    const api = fakeApi({
      ...live('old rules'),
      [`post ${API}/projects/demo-shop/rulesets`]: { status: 200, json: { name: 'projects/demo-shop/rulesets/new' } },
      [`patch ${RELEASE}`]: { status: 200, json: {} },
    });
    expect(installRules('demo-shop', api.send)).toBe('installed');
    expect(api.sent.every((request) => request.headers['X-Goog-User-Project'] === 'demo-shop')).toBe(true);
    expect(api.sent[2]?.body).toEqual({ source: { files: [{ name: 'firestore.rules', content: FIRESTORE_RULES }] } });
    expect(api.sent[3]?.body).toEqual({
      release: { name: 'projects/demo-shop/releases/cloud.firestore', rulesetName: 'projects/demo-shop/rulesets/new' },
    });
  });

  it('makes the first release when the project has no rules yet', () => {
    const api = fakeApi({
      [`get ${RELEASE}`]: { status: 404, json: {} },
      [`post ${API}/projects/demo-shop/rulesets`]: { status: 200, json: { name: 'projects/demo-shop/rulesets/new' } },
      [`post ${API}/projects/demo-shop/releases`]: { status: 200, json: {} },
    });
    expect(installRules('demo-shop', api.send)).toBe('installed');
  });

  it('says which step failed, with Google’s message', () => {
    const api = fakeApi({
      [`get ${RELEASE}`]: { status: 403, json: { error: { message: 'The caller does not have permission' } } },
    });
    expect(() => installRules('demo-shop', api.send)).toThrow(
      'Reading the current rules failed (403): The caller does not have permission',
    );
  });
});

describe('rulesFailureMessage', () => {
  it('tells the baker to replace appsscript.json when the Firebase permission is missing', () => {
    expect(rulesFailureMessage('Reading the current rules failed (403): Request had insufficient authentication scopes.')).toContain(
      'replace appsscript.json',
    );
  });

  it('adds no fix it can’t be sure of', () => {
    expect(rulesFailureMessage('Saving the rules failed (500): boom')).toBe(
      'Installing the Firestore rules failed: Saving the rules failed (500): boom.',
    );
  });
});
