'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {completedRace, saveCompleted, getCompleted, getPublication} = require('./friend-results-store.cjs');

const id = '123e4567-e89b-42d3-a456-426614174000';
function room() {
  return {
    id, result: 'Brown', scored: true, start: 100, recorded: false,
    names: {Brown: 'alice', White: 'bob'},
    horses: {Brown: {finish: 1100}, White: {finish: 1200}},
    moves: [{ms: 400, side: 'Brown', action: 'burst'}]
  };
}

test('completed result uses the canonical replay hash', () => {
  const value = completedRace(room());
  assert.equal(value.race, id);
  assert.equal(value.finishMillis.Brown, 1000);
  assert.match(value.sha256, /^[0-9a-f]{64}$/);
  assert.throws(() => completedRace({...room(), scored: false}), /verified/);
});

test('atomic first write wins, retry requeues, conflicting result is rejected', async () => {
  const priorURL = process.env.UPSTASH_REDIS_REST_URL;
  const priorToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const priorFetch = global.fetch;
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.invalid';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test';
  let stored = null;
  const queued = new Set();
  global.fetch = async (_url, options) => {
    const args = JSON.parse(options.body);
    if (args[0] === 'EVAL') {
      const value = args[6];
      if (stored !== null && stored !== value) return {ok: true, json: async () => ({result: 0})};
      stored = value;
      queued.add(id);
      return {ok: true, json: async () => ({result: 1})};
    }
    if (args[0] === 'GET') return {ok: true, json: async () => ({result: args[1].includes('publication:') ? null : stored})};
    throw Error('Unexpected command');
  };
  try {
    const first = room();
    await saveCompleted(first);
    assert.equal(first.recorded, true);
    assert.deepEqual(await getCompleted(id), completedRace(first));
    const retried = room();
    await saveCompleted(retried);
    assert.equal(retried.recorded, true);
    assert.equal(queued.size, 1);
    const changed = room();
    changed.result = 'White';
    await assert.rejects(saveCompleted(changed), /Conflicting result/);
    assert.equal(changed.recorded, false);
    assert.deepEqual(await getPublication(id), {state: 'unavailable'});
  } finally {
    global.fetch = priorFetch;
    if (priorURL === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = priorURL;
    if (priorToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = priorToken;
  }
});
