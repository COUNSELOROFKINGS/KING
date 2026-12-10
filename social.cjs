'use strict';
const {randomUUID,createHash}=require('node:crypto');
const clean=s=>String(s||'').trim().replace(/^@/,'').toLowerCase();
const valid=s=>/^[a-z0-9_]{3,20}$/.test(s);
const key=s=>'shaft:v1:'+s;
const digest=t=>createHash('sha256').update(t).digest('hex');
const enabled=()=>!!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
async function redis(...args){
  const res=await fetch(process.env.UPSTASH_REDIS_REST_URL,{method:'POST',headers:{Authorization:'Bearer '+process.env.UPSTASH_REDIS_REST_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(5000)});
  if(!res.ok)throw Error('storage');const data=await res.json();if(data.error)throw Error('storage');return data.result;
}
module.exports=async function social(req,res,url,reply,rooms,makeRoom,saveRoom){
  try{
    if(!enabled())return reply(res,200,{enabled:false});
    const cookie=(req.headers.cookie||'').match(/(?:^|; )shaft_player=([a-f0-9-]{36})/);
    const user=cookie && await redis('GET',key('session:'+digest(cookie[1])));
    const action=url.pathname.slice('/social/'.length);
    if(action==='me'&&req.method==='GET')return reply(res,200,{enabled:true,user});
    if(action==='register'&&req.method==='POST'){
      if(user)return reply(res,200,{user});
      const name=clean(url.searchParams.get('name'));if(!valid(name))return reply(res,400,{error:'Use 3–20 letters, numbers or underscores.'});
      const token=randomUUID();
      const ok=await redis('EVAL',"if redis.call('exists',KEYS[1])==1 then return 0 end redis.call('set',KEYS[1],'1');redis.call('set',KEYS[2],ARGV[1]);return 1",2,key('name:'+name),key('session:'+digest(token)),name);
      if(!ok)return reply(res,409,{error:'That username is taken.'});
      res.setHeader('Set-Cookie','shaft_player='+token+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000'+(process.env.RENDER?' ; Secure':''));
      return reply(res,201,{user:name});
    }
    if(!user)return reply(res,401,{error:'Choose a username first.'});
    if(action==='send'&&req.method==='POST'){
      const to=clean(url.searchParams.get('to'));if(!valid(to)||to===user||!await redis('EXISTS',key('name:'+to)))return reply(res,400,{error:'Choose another registered player.'});
      const id=randomUUID(),expiry=Date.now()+86400000;
      const entry=JSON.stringify({id,from:user,to,status:'pending'});
      const ok=await redis('EVAL',`for i=1,2 do redis.call('zremrangebyscore',KEYS[i],'-inf',ARGV[1]);if redis.call('zcard',KEYS[i])>=40 then return 0 end end
if not redis.call('set',KEYS[4],ARGV[3],'EX',86400,'NX') then return 0 end
redis.call('set',KEYS[3],ARGV[4],'EX',86400);for i=1,2 do redis.call('zadd',KEYS[i],ARGV[2],ARGV[3]);redis.call('expire',KEYS[i],86400) end;return 1`,4,key('list:'+user),key('list:'+to),key('invite:'+id),key('pair:'+user+':'+to),Date.now(),expiry,id,entry);
      return reply(res,ok?201:409,ok?{sent:true}:{error:'An invitation is already pending or the inbox is full.'});
    }
    if(action==='list'&&req.method==='GET'){
      const ids=await redis('ZRANGEBYSCORE',key('list:'+user),Date.now(),'+inf');
      const rows=ids.length?await redis('MGET',...ids.map(id=>key('invite:'+id))):[];
      return reply(res,200,{invites:rows.filter(Boolean).map(s=>JSON.parse(s)).map(i=>({...i,status:i.status==='accepted'&&!rooms.has(i.id)?'closed':i.status}))});
    }
    const id=url.searchParams.get('id');if(!/^[a-f0-9-]{36}$/.test(id||''))return reply(res,400,{error:'Invalid invitation.'});
    const raw=await redis('GET',key('invite:'+id)),i=raw&&JSON.parse(raw);
    if(!i||![i.to,i.from].includes(user))return reply(res,404,{error:'Invitation expired.'});
    if(req.method==='POST'&&['accept','decline'].includes(action)&&i.to===user&&i.status==='pending'){
      if(action==='accept'&&rooms.size>=500)return reply(res,503,{error:'All rooms are busy.'});
      i.status=action==='accept'?'accepted':'declined';
      // Keep the invite pending until its room is durable.
      let room;
      if(i.status==='accepted'){
        room=makeRoom(id);room.keys.White=randomUUID();
        room.names={Brown:i.from,White:i.to};room.named=true;
        try {await saveRoom(room);} catch(error){rooms.delete(id);throw error;}
      }
      const ok=await redis('EVAL',"if redis.call('get',KEYS[1])~=ARGV[1] then return 0 end redis.call('set',KEYS[1],ARGV[2],'KEEPTTL');redis.call('del',KEYS[2]);return 1",2,key('invite:'+id),key('pair:'+i.from+':'+i.to),raw,JSON.stringify(i));
      if(!ok&&room)rooms.delete(id);
      return reply(res,200,{updated:!!ok});
    }
    if(action==='seat'&&req.method==='GET'&&i.status==='accepted'&&rooms.has(id)){
      const side=i.from===user?'Brown':'White';return reply(res,200,{id,side,token:rooms.get(id).keys[side]});
    }
    return reply(res,409,{error:'This invitation is no longer available.'});
  }catch{return reply(res,503,{error:'The challenge inbox is temporarily unavailable. Try again.'});}
};