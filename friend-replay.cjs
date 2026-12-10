'use strict';

const {createHash} = require('node:crypto');

// Encoding v1 is UTF-8 JSON with these keys in this exact order.
function encodeReplay(raceId, moves) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(raceId)) {
    throw new Error('Invalid race ID');
  }
  if (!Array.isArray(moves) || moves.length > 6) throw new Error('Invalid move list');
  let previous = 0;
  const canonicalMoves = moves.map(move => {
    if (!Number.isInteger(move.ms) || move.ms < previous || move.ms > 60000 ||
        !['Brown', 'White'].includes(move.side) || !['burst', 'mine'].includes(move.action)) {
      throw new Error('Invalid move');
    }
    previous = move.ms;
    return {ms: move.ms, side: move.side, action: move.action};
  });
  return JSON.stringify({version: 1, race: raceId, moves: canonicalMoves});
}

function hashReplay(raceId, moves) {
  return createHash('sha256').update(encodeReplay(raceId, moves), 'utf8').digest('hex');
}

module.exports = {encodeReplay, hashReplay};
