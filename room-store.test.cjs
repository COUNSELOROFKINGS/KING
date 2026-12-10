'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const roomStore=require('./room-store.cjs');
const {restoreRoom,advance,applyMove,horse}=require('./challenge-server.cjs');
test('a saved active race resumes at the same position after restart',async()=>{
  const previous={url:process.env.UPSTASH_REDIS_REST_URL,token:process.env.UPSTASH_REDIS_REST_TOKEN,fetch:global.fetch};
  process.env.UPSTASH_REDIS_REST_URL='https://example.invalid';
  process.env.UPSTASH_REDIS_REST_TOKEN='test';
  const saved=new Map(),active=new Map();
  global.fetch=async (_url,options)=>{
    const [command,...args]=JSON.parse(options.body);
    let result;
    if(command==='EVAL'){
      const [,,roomKey,index,data,ttl,expiry,id]=args;
      saved.set(roomKey,data);active.set(id,Number(expiry));result=1;
    }else if(command==='ZRANGEBYSCORE')result=[...active].filter(([,expiry])=>expiry>=Number(args[1])).map(([id])=>id);
    else if(command==='MGET')result=args.map(key=>saved.get(key)||null);
    return {ok:true,json:async()=>({result})};
  };
  try{
    const current=Date.now(),start=current-5000;
    const original={id:'e8e46d16-0acd-4236-b2eb-8d7dc3b6c7d2',created:current-9000,
      keys:{Brown:'brown-token',White:'white-token'},ready:{Brown:true,White:true},
      names:{Brown:'alice',White:'bob'},named:true,start,tick:start,moves:[],
      horses:{Brown:horse(),White:horse()},result:null};
    advance(original,start+1000);
    assert.equal(applyMove(original,start+1000,'Brown','burst'),true);
    original.moves.push({ms:1000,side:'Brown',action:'burst'});
    advance(original,start+3000);
    assert.equal(applyMove(original,start+3000,'White','burst'),true);
    original.moves.push({ms:3000,side:'White',action:'burst'});
    await roomStore.save(original);
    const rows=await roomStore.loadActive();
    assert.equal(rows.length,1);
    const resumed=restoreRoom(rows[0]);
    advance(original,resumed.tick);
    assert.deepEqual(resumed.keys,original.keys);
    assert.deepEqual(resumed.names,original.names);
    assert.equal(resumed.named,true);
    assert.deepEqual(resumed.moves,original.moves);
    for(const side of ['Brown','White'])
      assert.ok(Math.abs(resumed.horses[side].position-original.horses[side].position)<0.001);
  }finally{
    global.fetch=previous.fetch;
    if(previous.url===undefined)delete process.env.UPSTASH_REDIS_REST_URL;else process.env.UPSTASH_REDIS_REST_URL=previous.url;
    if(previous.token===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;else process.env.UPSTASH_REDIS_REST_TOKEN=previous.token;
  }
});
