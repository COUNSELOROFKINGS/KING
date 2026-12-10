'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const store=require('./leaderboard-store.cjs');

test('leaderboard uses an atomic race guard and reads ordered scores',async()=>{
  const before={url:process.env.UPSTASH_REDIS_REST_URL,token:process.env.UPSTASH_REDIS_REST_TOKEN,fetch:global.fetch};
  process.env.UPSTASH_REDIS_REST_URL='https://redis.example.test';
  process.env.UPSTASH_REDIS_REST_TOKEN='test-token';
  const calls=[];
  global.fetch=async (_url,options)=>{
    const args=JSON.parse(options.body);
    calls.push(args);
    if(args[0]==='ZRANGE')return {ok:true,json:async()=>({result:[
      JSON.stringify({rider:'alice',horse:'Brown',ms:15000,race:'00000000-0000-0000-0000-000000000001'})
    ]})};
    return {ok:true,json:async()=>({result:1})};
  };
  try{
    const race='00000000-0000-0000-0000-000000000001';
    assert.equal(await store.record(race,[{rider:'alice',horse:'Brown',ms:15000,race}]),true);
    assert.equal(calls[0][0],'EVAL');
    assert.match(calls[0][1],/exists.*KEYS\[2\]/);
    assert.equal(calls[0][2],2);
    assert.equal(calls[0][3],'shaft:v1:leaderboard:top');
    assert.equal(calls[0][4],'shaft:v1:leaderboard:race:'+race);
    assert.deepEqual(await store.top(),[{rider:'alice',horse:'Brown',ms:15000,race}]);
    assert.deepEqual(calls[1],['ZRANGE','shaft:v1:leaderboard:top',0,9]);
    await assert.rejects(store.record(race,[{rider:'alice',horse:'Brown',ms:-1,race}]));
  }finally{
    global.fetch=before.fetch;
    if(before.url===undefined)delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL=before.url;
    if(before.token===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN=before.token;
  }
});
