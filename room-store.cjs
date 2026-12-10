'use strict';
const enabled=()=>!!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
const prefix='shaft:v1:room:';
const index='shaft:v1:rooms:active';
const lifetime=30*60*1000;
async function redis(...args){
  const response=await fetch(process.env.UPSTASH_REDIS_REST_URL,{
    method:'POST',
    headers:{Authorization:'Bearer '+process.env.UPSTASH_REDIS_REST_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify(args),
    signal:AbortSignal.timeout(5000)
  });
  if(!response.ok)throw Error('Room storage unavailable');
  const data=await response.json();
  if(data.error)throw Error('Room storage unavailable');
  return data.result;
}
async function save(room){
  if(!enabled())return;
  const expiry=room.created+lifetime;
  const ttl=Math.max(1,Math.ceil((expiry-Date.now())/1000));
  const data=JSON.stringify({
    id:room.id,created:room.created,keys:room.keys,ready:room.ready,
    names:room.names,named:!!room.named,start:room.start,moves:room.moves
  });
  await redis('EVAL',`redis.call('set',KEYS[1],ARGV[1],'EX',ARGV[2])
redis.call('zadd',KEYS[2],ARGV[3],ARGV[4])
redis.call('zremrangebyscore',KEYS[2],'-inf',ARGV[5])
return 1`,2,prefix+room.id,index,data,ttl,expiry,room.id,Date.now());
}
async function loadActive(){
  if(!enabled())return [];
  const ids=await redis('ZRANGEBYSCORE',index,Date.now(),'+inf');
  if(!ids.length)return [];
  const records=[];
  for(let start=0;start<ids.length;start+=100){
    const rows=await redis('MGET',...ids.slice(start,start+100).map(id=>prefix+id));
    for(const row of rows)if(row){
      const record=JSON.parse(row);
      if(record && record.created+lifetime>Date.now() && /^[a-f0-9-]{36}$/.test(record.id))records.push(record);
    }
  }
  return records;
}
module.exports={enabled,save,loadActive};
