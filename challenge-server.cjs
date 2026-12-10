const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {completedRace, saveCompleted, getCompleted, getPublication, processPending} = require('./friend-results-store.cjs');
const shareCard = Buffer.from(fs.readFileSync(path.join(__dirname, 'share-card.png.b64'), 'utf8'), 'base64');
const leaderboard = require('./leaderboard-store.cjs');
const roomStore = require('./room-store.cjs');
const rooms = new Map();
const boardFile = process.env.SHAFT_BOARD_FILE || path.join(__dirname,'shaft-scores.json');
let scores = fs.existsSync(boardFile) ? JSON.parse(fs.readFileSync(boardFile,'utf8')) : [];
async function scoreRace(room) {
  if (!room.result || room.scored) return;
  const replay = replayMatch(room.moves);
  if(replay.result!==room.result || sides.some(side=>{
    const live=room.horses[side].finish, recorded=replay.horses[side].finish;
    return live===null ? recorded!==null : recorded===null || Math.round(live-room.start)!==Math.round(recorded-replay.start);
  })) throw Error('Replay does not match live finish');
  const entries = sides.filter(side=>room.horses[side].finish!==null).map(side=>({
    rider:room.names[side] || (side+' rider'), horse:side,
    ms:Math.round(room.horses[side].finish-room.start), race:room.id
  }));
  if(leaderboard.enabled()){
    await leaderboard.record(room.id,entries);
  }else{
    const next=scores.concat(entries).sort((a,b)=>a.ms-b.ms).slice(0,10);
    fs.writeFileSync(boardFile+'.tmp', JSON.stringify(next));
    fs.renameSync(boardFile+'.tmp',boardFile);
    scores=next;
  }
  room.scored=true;
}
const sides = ['Brown','White'];
const now = () => Date.now();
function horse() {
  return {position:0, bursts:1, sprintUntil:0, miningUntil:0, mined:false, finish:null};
}
function advance(room, time) {
  if (!room.start || room.result) return;
  // Integrate fixed steps so polling frequency cannot affect the outcome.
  while (room.tick + 25 <= time && !room.result) {
    room.tick += 25;
    for (const side of sides) {
      const h = room.horses[side];
      if (room.tick < h.miningUntil || h.finish !== null) continue;
      const rocky = h.position >= 55 && h.position < 75;
      const speed = (rocky ? 3.8 : 5) + (room.tick < h.sprintUntil ? (rocky ? 6 : 4) : 0);
      const before = h.position;
      h.position = Math.min(100, before + speed * .025);
      if (h.position === 100) h.finish = room.tick - 25 + (100-before)/speed*1000;
    }
    const {Brown:b, White:w} = room.horses;
    if (b.finish !== null || w.finish !== null)
      room.result = b.finish === w.finish ? 'Tie' : w.finish === null || (b.finish !== null && b.finish < w.finish) ? 'Brown' : 'White';
  }
}
function applyMove(room,time,side,action) {
    const h=room.horses[side];
    if(!room.start || time<room.start || room.result || time<h.miningUntil) return false;
    if(action==='burst' && h.bursts>0 && time>=h.sprintUntil){h.bursts--;h.sprintUntil=time+2000;}
    else if(action==='mine' && !h.mined && h.position>=25 && h.position<=55){h.mined=true;h.miningUntil=time+1000;h.bursts++;}
    else return false;
    return true;
}
function replayMatch(moves) {
  // Use a fixed nonzero origin because zero denotes a waiting room.
  const race={start:1,tick:1,horses:{Brown:horse(),White:horse()},result:null};
  let previous=0;
  for(const {ms,side,action} of moves){
    if(!Number.isInteger(ms)||ms<previous||ms>60000||!sides.includes(side))throw Error('Invalid move log');
    advance(race,1+ms);
    if(!applyMove(race,1+ms,side,action))throw Error('Illegal replay move');
    previous=ms;
  }
  advance(race,60001);
  return race;
}
function reply(res, code, body) {
  res.writeHead(code, {'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
}
const social=require('./social.cjs');
function restoreRoom(saved){
  if(!saved || !saved.keys?.Brown || !Array.isArray(saved.moves) || !saved.ready || !saved.names)throw Error('Invalid saved room');
  const room={...saved,horses:{Brown:horse(),White:horse()},tick:saved.start||0,result:null};
  if(saved.start){
    for(const {ms,side,action} of saved.moves){
      if(!Number.isInteger(ms)||ms<0||ms>60000||!sides.includes(side))throw Error('Invalid saved move');
      advance(room,saved.start+ms);
      if(!applyMove(room,saved.start+ms,side,action))throw Error('Invalid saved action');
    }
    advance(room,now());
  }
  return room;
}
function makeRoom(id=randomUUID()){
  const room={id,moves:[],names:{},created:now(),keys:{Brown:randomUUID()},ready:{},horses:{Brown:horse(),White:horse()},start:0,tick:0,result:null};
  rooms.set(id,room);
  return room;
}
const server = http.createServer(async (req,res) => {
  const url = new URL(req.url,'http://localhost');
  if (url.pathname === '/share-card.png' && (req.method === 'GET' || req.method === 'HEAD')) {
    res.writeHead(200, {'Content-Type':'image/png', 'Content-Length':shareCard.length, 'Cache-Control':'public, max-age=86400'});
    return res.end(req.method === 'HEAD' ? undefined : shareCard);
  }
  if(req.method==='GET' && url.pathname==='/setup-onyx') {
    const safe=value=>JSON.stringify(value).replace(/</g,'\\u003c');
    const realm=fs.readFileSync(path.join(__dirname,'friendresults','friendresults.gno'),'utf8');
    const moduleFile=fs.readFileSync(path.join(__dirname,'friendresults','gnomod.toml'),'utf8');
    const realmPath=moduleFile.match(/^module = "([^"]+)"/m)?.[1];
    if(!realmPath)return reply(res,503,{error:'Realm setup is unavailable.'});
    const page=fs.readFileSync(path.join(__dirname,'Setup-Onyx.html'),'utf8')
      .replace('__REALM_PATH__',safe(realmPath))
      .replace('__GNO_SOURCE__',safe(realm))
      .replace('__GNO_MODULE__',safe(moduleFile));
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    return res.end(page);
  }
  if(req.method==='GET' && url.pathname==='/api/onchain-publisher') {
    const key=process.env.SHAFT_PUBLISHER_KEY_HEX || '';
    if(!/^[0-9a-f]{64}$/i.test(key))return reply(res,200,{ready:false});
    try {
      const {GnoWallet}=require('@gnolang/gno-js-client');
      const wallet=await GnoWallet.fromPrivateKey(Buffer.from(key,'hex'));
      return reply(res,200,{ready:true,address:await wallet.getAddress()});
    } catch {return reply(res,503,{ready:false,error:'Game signer could not be loaded.'});}
  }
  if(req.method==='GET' && url.pathname==='/api/leaderboard') {
    try {
      const board=leaderboard.enabled()?await leaderboard.top():scores;
      return reply(res,200,board.map(({rider,horse,ms})=>({rider,horse,ms})));
    }catch{return reply(res,503,{error:'Leaderboard is temporarily unavailable.'});}
  }
  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    return fs.createReadStream(path.join(__dirname,'Shaft-Race.html')).pipe(res);
  }
  if(req.headers.origin && req.headers.origin !== 'http://'+req.headers.host && req.headers.origin !== 'https://'+req.headers.host) return reply(res,403,{error:'Wrong origin.'});
  if(url.pathname.startsWith('/social/'))return social(req,res,url,reply,rooms,makeRoom,roomStore.save);
  const resultPath=url.pathname.match(/^\/api\/results\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/);
  if(req.method==='GET' && resultPath){
    try {
      const result=await getCompleted(resultPath[1]);
      if(!result)return reply(res,404,{error:'Result unavailable.'});
      return reply(res,200,{result,publication:await getPublication(resultPath[1])});
    }
    catch {return reply(res,503,{error:'Result storage is temporarily unavailable.'});}
  }
  const time=now();
  if(req.method==='POST' && url.pathname==='/rooms'){
    if(rooms.size>=500) return reply(res,503,{error:'All rooms are busy.'});
    const room=makeRoom();
    try {await roomStore.save(room);} catch {rooms.delete(room.id);return reply(res,503,{error:'Room storage is temporarily unavailable.'});}
    return reply(res,201,{id:room.id,token:room.keys.Brown,side:'Brown'});
  }
  const match=url.pathname.match(/^\/rooms\/([a-f0-9-]+)\/(join|state|ready|burst|mine)$/);
  const room=match && rooms.get(match[1]);
  if(!room) return reply(res,404,{error:'This room has closed. Create another race.'});
  const action=match[2];
  if(action==='join' && req.method==='POST'){
    if(room.keys.White) return reply(res,409,{error:'Both horses already have riders.'});
    room.keys.White=randomUUID();
    try {await roomStore.save(room);} catch {delete room.keys.White;return reply(res,503,{error:'Room storage is temporarily unavailable.'});}
    return reply(res,200,{id:match[1],token:room.keys.White,side:'White'});
  }
  const side=sides.find(s=>room.keys[s] && req.headers.authorization==='Bearer '+room.keys[s]);
  if(!side) return reply(res,403,{error:'Join the room first.'});
  advance(room,time);
  try {
    await scoreRace(room);
    if(room.result){
      const wasRecorded=!!room.recorded;
      await saveCompleted(room);
      // Start publication as soon as the immutable result is queued.
      if(!wasRecorded && room.recorded)setImmediate(publishTick);
    }
  } catch {return reply(res,503,{error:'Saving the finish. Please try again.'});}
  let changed=false;
  if(action==='ready' && req.method==='POST'){
    changed=true;
    if (!room.named && !room.ready[side]) room.names[side]=(url.searchParams.get('rider')||'').trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,20);
    room.ready[side]=true;
    if(!room.start && sides.every(s=>room.ready[s])) room.tick=room.start=time+3000;
  }else if(['burst','mine'].includes(action) && req.method==='POST'){
    if(!applyMove(room,time,side,action)) return reply(res,409,{error:'That move is unavailable.'});
    room.moves.push({ms:time-room.start,side,action});
    changed=true;
  }else if(action!=='state'||req.method!=='GET') return reply(res,405,{error:'Unsupported request.'});
  if(changed)try {await roomStore.save(room);} catch {return reply(res,503,{error:'Room storage is temporarily unavailable. Please try again.'});}
  reply(res,200,{horses:room.horses,joined:!!room.keys.White,ready:room.ready,countdown:room.start?Math.max(0,Math.ceil((room.start-time)/1000)):null,result:room.result,winnerName:room.names[room.result] || undefined,replay:room.result?completedRace(room):undefined,time});
});
setInterval(()=>{for(const [id,r] of rooms)if(now()-r.created>30*60*1000)rooms.delete(id);},60000).unref();
let publishing=false;
const publishTick=async()=>{
  if(publishing)return;
  publishing=true;
  try {await processPending();} catch { /* Retry on the next tick. */ }
  finally {publishing=false;}
};
setInterval(publishTick,10000).unref();
async function start(){
  for(const saved of await roomStore.loadActive()){
    const room=restoreRoom(saved);
    rooms.set(room.id,room);
  }
  server.listen(Number(process.env.PORT || 18464),process.env.HOST || '127.0.0.1');
  setImmediate(publishTick);
}
if(require.main===module)start().catch(error=>{console.error('Could not restore challenge rooms:',error);process.exitCode=1;});
module.exports={start,restoreRoom,advance,applyMove,horse,makeRoom,rooms};
