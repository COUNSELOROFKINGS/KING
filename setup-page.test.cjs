'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {Script} = require('node:vm');

test('deployment page renders source and its browser script parses', async () => {
  const port = 19000 + Math.floor(Math.random() * 10000);
  const child = spawn(process.execPath, ['challenge-server.cjs'], {
    env: {...process.env, HOST: '127.0.0.1', PORT: String(port)},
    stdio: 'ignore'
  });
  try {
    let response;
    for (let i = 0; i < 30; i++) {
      if (child.exitCode !== null) throw Error('Server exited before responding');
      try {response = await fetch('http://127.0.0.1:' + port + '/setup-onyx');break;}
      catch {await new Promise(resolve => setTimeout(resolve, 100));}
    }
    assert.ok(response, 'server did not start');
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /gno\.land\/r\/g1y9ta807kpnks25eddvjzfpd9jlycgty0xxj99p\/friendresults/);
    assert.match(html, /func SetPublisher/);
    assert.doesNotMatch(html, /__GNO_SOURCE__|__REALM_PATH__/);
    new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
  } finally {
    child.kill();
  }
});
