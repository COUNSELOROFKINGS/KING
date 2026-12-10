'use strict';

const {randomUUID} = require('node:crypto');
const {hashReplay} = require('./friend-replay.cjs');
const publisher = require('./onyx-publisher.cjs');

const enabled = () => Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
const key = id => 'shaft:v1:result:' + id;
const stateKey = id => 'shaft:v1:publication:' + id;
const queueKey = 'shaft:v1:publication:queue';
const lockKey = id => 'shaft:v1:publication:lock:' + id;

async function command(...args) {
  const response = await fetch(process.env.UPSTASH_REDIS_REST_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.UPSTASH_REDIS_REST_TOKEN,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw Error('Result storage unavailable');
  const data = await response.json();
  if (data.error) throw Error('Result storage unavailable');
  return data.result;
}

function completedRace(room) {
  if (!room.result || !room.scored) throw Error('Race has not been verified');
  const moves = room.moves.map(({ms, side, action}) => ({ms, side, action}));
  return {
    version: 1,
    race: room.id,
    winner: room.result,
    riders: {Brown: room.names.Brown || null, White: room.names.White || null},
    finishMillis: Object.fromEntries(['Brown', 'White'].map(side => [
      side, room.horses[side].finish === null ? null : Math.round(room.horses[side].finish - room.start)
    ])),
    moves,
    sha256: hashReplay(room.id, moves)
  };
}

async function saveCompleted(room) {
  if (room.recorded || !enabled()) return;
  const value = JSON.stringify(completedRace(room));
  // Store the result and enqueue it atomically, preserving the first immutable result.
  const saved = await command('EVAL', `
local old=redis.call('get',KEYS[1])
if old and old~=ARGV[1] then return 0 end
if not old then redis.call('set',KEYS[1],ARGV[1]) end
if redis.call('exists',KEYS[3])==0 then redis.call('zadd',KEYS[2],ARGV[2],ARGV[3]) end
return 1`, 3, key(room.id), queueKey, stateKey(room.id), value, Date.now(), room.id);
  if (saved !== 1) throw Error('Conflicting result for this race');
  room.recorded = true;
}

async function getCompleted(id) {
  if (!enabled()) return null;
  const value = await command('GET', key(id));
  return value ? JSON.parse(value) : null;
}

async function getPublication(id) {
  if (!enabled()) return {state: 'unavailable'};
  const value = await command('GET', stateKey(id));
  if (!value) return {state: publisher.configured() ? 'queued' : 'unavailable'};
  const status=JSON.parse(value);
  // Gnoweb separates the realm path from Render(path) with a colon.
  if(status.state==='confirmed' && typeof status.realm==='string' &&
     status.realm.endsWith('/'+id)) status.realm=status.realm.slice(0,-id.length-1)+':'+id;
  return status;
}

async function processPending() {
  if (!enabled() || !publisher.configured()) return;
  const ids = await command('ZRANGEBYSCORE', queueKey, '-inf', Date.now(), 'LIMIT', 0, 1);
  const id = ids && ids[0];
  if (!id) return;
  const token = randomUUID();
  const claimed = await command('SET', lockKey(id), token, 'NX', 'EX', 120);
  if (claimed !== 'OK') return;
  try {
    const record = await getCompleted(id);
    if (!record) throw Error('Queued race is missing');
    const prior = await command('GET', stateKey(id));
    const priorState = prior && JSON.parse(prior);
    if (priorState?.state === 'confirmed') {
      await command('ZREM', queueKey, id);
      return;
    }
    const receipt = await publisher.publish(record, async hash => {
      await command('SET', stateKey(id), JSON.stringify({state: 'submitted', txHash: hash, submittedAt: Date.now()}));
    }, priorState);
    await command('SET', stateKey(id), JSON.stringify(receipt));
    await command('ZREM', queueKey, id);
  } catch (error) {
    // Keep the submitted hash for safe retry. Never expose a raw 64-byte hex key in diagnostics.
    const detail=String(error?.message || 'Unknown publisher error').replace(/\b[0-9a-f]{64}\b/gi,'[redacted]').slice(0,180);
    try {
      const current=await command('GET',stateKey(id));
      const state=current?JSON.parse(current):{state:'queued'};
      await command('SET',stateKey(id),JSON.stringify({...state,lastError:detail}));
    } catch { /* Retry remains queued even if the status write fails. */ }
    console.warn('Onyx publication retry for '+id+': '+detail);
    // The next attempt checks the realm before sending, including when the previous call timed out.
    await command('ZADD', queueKey, Date.now() + 30000, id);
  } finally {
    await command('EVAL', "if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) end return 0", 1, lockKey(id), token);
  }
}

module.exports = {completedRace, saveCompleted, getCompleted, getPublication, processPending};
