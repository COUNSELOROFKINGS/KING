'use strict';

const prefix='shaft:v1:leaderboard';
const boardKey=prefix+':top';
const raceKey=id=>prefix+':race:'+id;
const enabled=()=>Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

async function command(...args) {
  const res=await fetch(process.env.UPSTASH_REDIS_REST_URL,{
    method:'POST',
    headers:{Authorization:'Bearer '+process.env.UPSTASH_REDIS_REST_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify(args),
    signal:AbortSignal.timeout(5000)
  });
  if(!res.ok)throw Error('Leaderboard storage unavailable');
  const data=await res.json();
  if(data.error)throw Error('Leaderboard storage unavailable');
  return data.result;
}

async function record(race,entries) {
  if(!enabled())return false;
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(race) ||
     !Array.isArray(entries) || entries.length<1 || entries.length>2 ||
     entries.some(e=>e.race!==race||!['Brown','White'].includes(e.horse)||
       !Number.isInteger(e.ms)||e.ms<0||e.ms>60000))throw Error('Invalid leaderboard result');
  const args=entries.map(e=>[e.ms,JSON.stringify(e)]).flat();
  // One atomic operation per race. A repeated finish cannot double-score.
  await command('EVAL',`
if redis.call('exists',KEYS[2])==1 then return 0 end
redis.call('set',KEYS[2],'1')
for i=1,#ARGV,2 do redis.call('zadd',KEYS[1],ARGV[i],ARGV[i+1]) end
redis.call('zremrangebyrank',KEYS[1],10,-1)
return 1`,2,boardKey,raceKey(race),...args);
  return true;
}

async function top() {
  if(!enabled())return null;
  const rows=await command('ZRANGE',boardKey,0,9);
  return rows.map(value=>JSON.parse(value));
}

module.exports={enabled,record,top};
