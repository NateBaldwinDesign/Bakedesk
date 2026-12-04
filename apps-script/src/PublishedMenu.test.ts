import { describe, expect, it } from 'vitest';
import { firestoreCheckReport, MAX_PUBLISHED_CHARS, planPublish } from './PublishedMenu';
import { publishedMenuBody } from '../../src/logic/publishedMenu';

const OK = { status: 200, text: '{}' };
const NOT_USED = { status: 403, text: 'Cloud Firestore API has not been used in project 123 before or it is disabled.' };

describe('firestoreCheckReport (spike STORE-FAST-01)', () => {
  it('says how to add the project ID when it is missing', () => {
    expect(firestoreCheckReport(null, null, null, null)).toMatch(/Script properties.*FIREBASE_PROJECT_ID/);
  });

  it('reports a clean pass', () => {
    const report = firestoreCheckReport('annathan-farms-shop', OK, null, OK);
    expect(report).toContain('can write the menu copy: yes.');
    expect(report).toContain('Anyone can read the menu copy: yes.');
  });

  it('reports a pass that needed the project header, keeping the first error', () => {
    const report = firestoreCheckReport('annathan-farms-shop', NOT_USED, OK, OK);
    expect(report).toContain('yes, with the project header');
    expect(report).toContain('First try: 403 Cloud Firestore API has not been used');
  });

  it('reports failures with their answers', () => {
    const report = firestoreCheckReport('annathan-farms-shop', NOT_USED, NOT_USED, { status: 403, text: 'Missing or insufficient permissions.' });
    expect(report).toContain('can write the menu copy: NO.');
    expect(report).toContain('Read: 403 Missing or insufficient permissions.');
  });
});

describe('planPublish (STORE-FAST-01)', () => {
  const hash = (text: string) => `h${text.length}:${text.slice(0, 12)}`;
  const now = new Date('2026-12-04T17:00:00Z');

  it('writes the menu and its fingerprint the first time', () => {
    const plan = planPublish('{"a":1}', null, hash, now);
    expect(plan).toEqual({ kind: 'write', hash: hash('{"a":1}'), body: publishedMenuBody('{"a":1}', now) });
  });

  it('skips the write when the menu has not changed', () => {
    expect(planPublish('{"a":1}', hash('{"a":1}'), hash, now)).toEqual({ kind: 'unchanged' });
  });

  it('refuses a menu too big for one Firestore document', () => {
    expect(planPublish(`"${'x'.repeat(MAX_PUBLISHED_CHARS)}"`, null, hash, now)).toEqual({ kind: 'too-big' });
  });
});
