'use strict';

const {hashReplay} = require('./friend-replay.cjs');

const enabled = () => Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
const key = id => 'shaft:v1:result:' + id;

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
  if (room.recorded) return;
  if (!enabled()) return;
  const value = JSON.stringify(completedRace(room));
  // First writer wins. A retry reads and compares the immutable record.
  const stored = await command('SET', key(room.id), value, 'NX');
  if (stored !== 'OK') {
    const existing = await command('GET', key(room.id));
    if (existing !== value) throw Error('Conflicting result for this race');
  }
  room.recorded = true;
}

async function getCompleted(id) {
  if (!enabled()) return null;
  const value = await command('GET', key(id));
  return value ? JSON.parse(value) : null;
}

module.exports = {completedRace, saveCompleted, getCompleted};
