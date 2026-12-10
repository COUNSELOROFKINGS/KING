'use strict';

const RPC = 'https://rpc.onyx.testnets.gno.land';
const realmPath = () => process.env.SHAFT_FRIEND_REALM || '';
const privateKey = () => process.env.SHAFT_PUBLISHER_KEY_HEX || '';
const configured = () => Boolean(
  process.env.SHAFT_ONCHAIN_ENABLED === '1' &&
  /^gno\.land\/r\/g1[0-9a-z]{38}\/[a-z0-9_]+$/.test(realmPath()) &&
  /^[0-9a-f]{64}$/i.test(privateKey()) &&
  /^g1[0-9a-z]{38}$/.test(process.env.SHAFT_PUBLISHER_ADDRESS || '')
);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function parseRecord(rendered, record) {
  const lines = Object.fromEntries(String(rendered).split('\n').filter(line => line.includes(': ')).map(line => {
    const offset = line.indexOf(': ');
    return [line.slice(0, offset), line.slice(offset + 2)];
  }));
  if (!lines.Race) return false;
  if (lines.Race !== record.race ||
      lines.Winner !== record.winner ||
      lines['Replay SHA-256'] !== record.sha256) {
    throw Error('Onyx record conflicts with the saved race');
  }
  return true;
}

function links(record, txHash) {
  const realm = 'https://onyx.testnets.gno.land/' + realmPath().replace(/^gno\.land\//, '') + '/' + record.race;
  return {
    state: 'confirmed',
    realm,
    txHash: txHash || null,
    txUrl: txHash ? RPC + '/tx?hash=0x' + txHash : null
  };
}

async function publish(record, onAccepted = async () => {}, previousSubmission = null) {
  if (!configured()) throw Error('Onyx publisher is not configured');
  if (!/^[0-9a-f-]{36}$/.test(record.race) || !/^[0-9a-f]{64}$/.test(record.sha256) ||
      !['Brown', 'White', 'Tie'].includes(record.winner)) throw Error('Invalid saved race');
  const {GnoJSONRPCProvider, GnoWallet, TransactionEndpoint} = require('@gnolang/gno-js-client');
  const provider = await GnoJSONRPCProvider.create(process.env.SHAFT_ONYX_RPC || RPC);
  const wallet = await GnoWallet.fromPrivateKey(Buffer.from(privateKey(), 'hex'));
  wallet.connect(provider);
  const address = await wallet.getAddress();
  if (address !== process.env.SHAFT_PUBLISHER_ADDRESS) throw Error('Publisher account does not match its configured address');
  const path = realmPath();
  const current = await provider.getRenderOutput(path, record.race);
  if (parseRecord(current, record)) {
    let confirmedHash = null;
    if (previousSubmission?.txHash) {
      try {
        const tx = await provider.getTransaction(previousSubmission.txHash);
        if (Number(tx.height) > 0 && !tx.tx_result.ResponseBase.Error) confirmedHash = tx.hash;
      } catch { /* The realm URL still proves the record. */ }
    }
    return links(record, confirmedHash);
  }
  if (previousSubmission?.txHash && Date.now() - previousSubmission.submittedAt < 300000) {
    throw Error('Previous Onyx transaction is still pending');
  }
  const receipt = await wallet.callMethod(
    path, 'Publish', [record.race, record.winner, record.sha256],
    TransactionEndpoint.BROADCAST_TX_SYNC,
    undefined, new Map([['ugnot', 500000]]),
    {gas_wanted: 8000000n, gas_fee: '8000ugnot'}
  );
  const hash = receipt.hash;
  if (!/^[0-9a-f]{64}$/i.test(hash || '')) throw Error('Onyx did not return a transaction hash');
  await onAccepted(hash);
  for (let attempt = 0; attempt < 30; attempt++) {
    await sleep(2000);
    try {
      const tx = await provider.getTransaction(hash);
      if (Number(tx.height) <= 0) continue;
      if (tx.tx_result.ResponseBase.Error) throw Error('Onyx rejected the result transaction');
      if (parseRecord(await provider.getRenderOutput(path, record.race), record)) return links(record, hash);
    } catch (error) {
      if (/rejected|conflicts/.test(String(error.message))) throw error;
      // The transaction may still be pending or the RPC may be briefly unavailable.
    }
  }
  throw Error('Onyx confirmation is pending');
}

module.exports = {configured, parseRecord, links, publish};
