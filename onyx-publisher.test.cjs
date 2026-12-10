'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {configured, parseRecord, links} = require('./onyx-publisher.cjs');
const record = {
  race: '123e4567-e89b-42d3-a456-426614174000',
  winner: 'Brown',
  sha256: 'a'.repeat(64)
};
const rendered = '# Shaft Race\n\nRace: ' + record.race +
  '\n\nWinner: Brown\n\nReplay SHA-256: ' + record.sha256 +
  '\n\nPublished by the game operator.';

test('on-chain render must match all saved fields', () => {
  assert.equal(parseRecord('Race result unavailable.', record), false);
  assert.equal(parseRecord(rendered, record), true);
  assert.throws(() => parseRecord(rendered, {...record, winner: 'White'}), /conflicts/);
  assert.throws(() => parseRecord(rendered, {...record, sha256: 'b'.repeat(64)}), /conflicts/);
});

test('links use configured realm and confirmed transaction hash only', () => {
  const old = process.env.SHAFT_FRIEND_REALM;
  process.env.SHAFT_FRIEND_REALM = 'gno.land/r/g1y9ta807kpnks25eddvjzfpd9jlycgty0xxj99p/friendresults';
  try {
    const withHash = links(record, 'B'.repeat(64));
    assert.equal(withHash.realm, 'https://onyx.testnets.gno.land/r/g1y9ta807kpnks25eddvjzfpd9jlycgty0xxj99p/friendresults:'+record.race);
    assert.equal(withHash.txUrl, 'https://rpc.onyx.testnets.gno.land/tx?hash=0x'+'B'.repeat(64));
    assert.equal(links(record, null).txUrl, null);
  } finally {
    if (old === undefined) delete process.env.SHAFT_FRIEND_REALM;
    else process.env.SHAFT_FRIEND_REALM = old;
  }
});

test('publisher remains disabled without all required configuration', () => {
  const old = process.env.SHAFT_ONCHAIN_ENABLED;
  delete process.env.SHAFT_ONCHAIN_ENABLED;
  try { assert.equal(configured(), false); }
  finally { if (old === undefined) delete process.env.SHAFT_ONCHAIN_ENABLED; else process.env.SHAFT_ONCHAIN_ENABLED = old; }
});
