import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MUTE_KEY,
  isMuted,
  play,
  playLater,
  preloadSounds,
  setMuted,
  subscribeSound,
} from './sound.ts';

const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
};

const setStorage = (value: unknown) => {
  Object.defineProperty(globalThis, 'localStorage', {
    value,
    configurable: true,
    writable: true,
  });
};

void test('sound is on by default; the mute setting is kept in localStorage', () => {
  const store = memoryStorage();
  setStorage(store);
  assert.equal(isMuted(), false);
  let told = 0;
  const stop = subscribeSound(() => told++);
  setMuted(true);
  assert.equal(isMuted(), true);
  assert.equal(store.data.get(MUTE_KEY), 'off');
  setMuted(false);
  assert.equal(isMuted(), false);
  assert.equal(store.data.has(MUTE_KEY), false);
  stop();
  setMuted(true);
  assert.equal(told, 2);
  setMuted(false);
});

void test('blocked storage: sound stays on, and muting still lasts the visit', () => {
  setStorage({
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  });
  assert.equal(isMuted(), false);
  assert.doesNotThrow(() => setMuted(true));
  assert.equal(isMuted(), true);
  assert.doesNotThrow(() => setMuted(false));
  assert.equal(isMuted(), false);
});

void test('play never throws when audio is unavailable', async () => {
  setStorage(memoryStorage());
  // Before any tap nothing plays, and nothing throws.
  for (const name of [
    'stamp',
    'coin',
    'paper',
    'crumple',
    'bell',
    'punch',
  ] as const) {
    assert.doesNotThrow(() => play(name));
  }
  // A page whose audio is broken: the takes fail to load and AudioContext throws.
  const handlers: (() => void)[] = [];
  const set = (key: string, value: unknown) =>
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true,
    });
  set('window', {
    addEventListener: (_: string, h: () => void) => handlers.push(h),
    removeEventListener: () => undefined,
  });
  set('fetch', () => Promise.reject(new Error('blocked')));
  set('AudioContext', function AudioContext() {
    throw new Error('no audio');
  });
  assert.doesNotThrow(() => preloadSounds());
  assert.ok(handlers.length > 0);
  for (const h of handlers) assert.doesNotThrow(() => h());
  for (const name of [
    'stamp',
    'coin',
    'paper',
    'crumple',
    'bell',
    'punch',
  ] as const) {
    assert.doesNotThrow(() => play(name));
    assert.doesNotThrow(() => play(name));
  }
  assert.doesNotThrow(() => playLater('coin', 0));
  setStorage(undefined);
  assert.doesNotThrow(() => play('bell'));
  await new Promise((r) => setTimeout(r, 10));
});
