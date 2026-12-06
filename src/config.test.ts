import { describe, expect, it } from 'vitest';
import { readSiteConfig } from './config';

const ID = `AKfycb${'a'.repeat(60)}`;
const CLIENT = '123456789-abc123def.apps.googleusercontent.com';

describe('readSiteConfig', () => {
  it('reads the shop from its web app link and keeps a valid client ID', () => {
    expect(
      readSiteConfig({ VITE_SHOP_URL: `https://script.google.com/macros/s/${ID}/exec`, VITE_GOOGLE_CLIENT_ID: ` ${CLIENT}\n` }),
    ).toEqual({ shopId: ID, googleClientId: CLIENT, firebaseProjectId: null, firebaseApiKey: null });
  });

  it('keeps a valid Firebase web key and drops anything else', () => {
    const key = `AIza${'B'.repeat(35)}`;
    expect(readSiteConfig({ VITE_FIREBASE_API_KEY: ` ${key}\n` }).firebaseApiKey).toBe(key);
    expect(readSiteConfig({ VITE_FIREBASE_API_KEY: 'AIza&key=other' }).firebaseApiKey).toBeNull();
  });

  it('keeps a valid Firebase project ID and drops anything else', () => {
    expect(readSiteConfig({ VITE_FIREBASE_PROJECT_ID: ' bakedesk-374e2\n' }).firebaseProjectId).toBe('bakedesk-374e2');
    expect(readSiteConfig({ VITE_FIREBASE_PROJECT_ID: 'evil.example/x' }).firebaseProjectId).toBeNull();
  });

  it('accepts a bare shop ID', () => {
    expect(readSiteConfig({ VITE_SHOP_URL: ID }).shopId).toBe(ID);
  });

  it.each([
    ['nothing set', {}],
    ['empty values', { VITE_SHOP_URL: '', VITE_GOOGLE_CLIENT_ID: '' }],
    ['another host and a made-up client', { VITE_SHOP_URL: `https://evil.example/macros/s/${ID}/exec`, VITE_GOOGLE_CLIENT_ID: 'my-client' }],
    ['the test deployment and the old placeholder', { VITE_SHOP_URL: `https://script.google.com/macros/s/${ID}/dev`, VITE_GOOGLE_CLIENT_ID: '{{GOOGLE_CLIENT_ID}}' }],
  ])('treats %s as not set up', (_name, env) => {
    expect(readSiteConfig(env)).toEqual({ shopId: null, googleClientId: null, firebaseProjectId: null, firebaseApiKey: null });
  });
});
