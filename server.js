// Relikvie Aréna — authoritative game server.
// Serves the client from ./public, the account API on /api and runs every match at 30 Hz; clients only send inputs.
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {promisify} from 'node:util';
import zlib from 'node:zlib';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {WebSocketServer} from 'ws';
import * as S from './public/sim.js';
import {openDB} from './db.js';
import {createMeta,HttpError} from './meta.js';
import {createStats} from './stats.js';

const PORT=Number(process.env.PORT)||8080;
const PUB=path.join(path.dirname(fileURLToPath(import.meta.url)),'public');
const TYPES={'.woff2':'font/woff2','.woff':'font/woff','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.json':'application/json','.webp':'image/webp','.bin':'application/octet-stream','.webmanifest':'application/manifest+json; charset=utf-8'};
// Three.js and the two fonts come from npm (exact versions in package.json) and are served from here, so the game
// loads nothing from other servers: no CDN can be down or blocked, and no player's address goes to a third party.
// The version is in the address (/vendor/three@0.160.0/…), so browsers may keep these files for a year.
const NM=path.join(path.dirname(fileURLToPath(import.meta.url)),'node_modules');
const VENDOR=Object.fromEntries([['three','three'],['chakra-petch','@fontsource/chakra-petch'],['saira-condensed','@fontsource/saira-condensed']].map(([n,dir])=>{
  const root=path.join(NM,dir);let v='?';try{v=JSON.parse(readFileSync(path.join(root,'package.json'),'utf8')).version}catch{}return[`${n}@${v}`,root]}));
const VENDOR_EXT=new Set(['.js','.css','.woff2','.woff']);
// all font weights the page uses in one stylesheet; each @font-face downloads only for the characters it covers
const FONTS_CSS=(()=>{let css='';for(const [n,w] of [['chakra-petch',[400,500,600]],['saira-condensed',[300,600,800]]]){
  const key=Object.keys(VENDOR).find(k=>k.startsWith(n+'@'));
  for(const x of w)try{css+=readFileSync(path.join(VENDOR[key],x+'.css'),'utf8').replaceAll('url(./files/',`url(/vendor/${key}/files/`)}catch{}}return css})();
const END_LINGER=12000;
const MATCH_SECONDS=Number(process.env.MATCH_SECONDS)||0; // optional override of the 6-minute match, handy for testing

const db=await openDB();
const meta=createMeta(db,{admins:process.env.ADMIN_NICKS||''});
const stats=createStats(db);
console.log('Úložiště:',db.kind);

// ---------- HTTP ----------
const hits=new Map();
function limited(ip,key,max,windowMs){
  const k=ip+'|'+key,now=Date.now(),h=hits.get(k);
  if(!h||h.reset<now){hits.set(k,{n:1,reset:now+windowMs});return false}
  return ++h.n>max;
}
setInterval(()=>{const now=Date.now();for(const [k,h] of hits)if(h.reset<now)hits.delete(k)},60000).unref();
function readBody(req){return new Promise((ok,bad)=>{let size=0,chunks=[];
  req.on('data',c=>{size+=c.length;if(size>16384){bad(new HttpError(413,'Požadavek je příliš velký.'));req.destroy()}else chunks.push(c)});
  req.on('end',()=>{try{ok(chunks.length?JSON.parse(Buffer.concat(chunks)):{})}catch{bad(new HttpError(400,'Neplatný JSON.'))}})})}
const json=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};

async function api(req,res,p,url){
  const ip=req.headers['x-forwarded-for']?.split(',')[0].trim()||req.socket.remoteAddress||'?';
  if(limited(ip,'api',240,60000))throw new HttpError(429,'Příliš mnoho požadavků. Zkus to za chvíli.');
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
  const body=req.method==='POST'?await readBody(req):{};
  if(p==='/api/register'||p==='/api/login'){
    if(limited(ip,'auth',12,5*60000))throw new HttpError(429,'Příliš mnoho pokusů o přihlášení. Zkus to za pár minut.');
    return json(res,200,p==='/api/register'?await meta.register(body.nick,body.pass,body.gk,body.ref):await meta.login(body.nick,body.pass));
  }
  // Počítadlo hráčů: one anonymous visit per browser and day (see stats.js)
  if(p==='/api/hello'&&req.method==='POST'){if(!limited(ip,'hello',6,3600000))stats.visit(ip,req.headers['user-agent'],{r:body.r===1?1:0,acc:!!body.acc,mob:!!body.mob,src:typeof body.src==='string'?body.src.slice(0,40):''});return json(res,200,{ok:true})}
  if(p==='/api/shared'&&req.method==='POST'){if(!limited(ip,'shared',20,3600000))stats.shared();return json(res,200,{ok:true})}
  if(p==='/api/top')return json(res,200,meta.top());
  if(p==='/api/player')return json(res,200,meta.publicProfile(url.searchParams.get('id')||url.searchParams.get('nick')||''));
  if(p==='/api/rooms')return json(res,200,{rooms:publicRooms(),online:wss.clients.size});
  // the copy of the game on itch.io asks from another web whether the server is up (public/site.js); nothing here is private
  if(p==='/api/status')res.setHeader('Access-Control-Allow-Origin','*');
  if(p==='/api/status')return json(res,200,{ok:true,storage:db.kind,rooms:rooms.size,players:wss.clients.size,
    matches:[...rooms.values()].filter(r=>r.state==='match').length,load:{tickMs:LOAD.tickMs,lateMs:LOAD.lateMs,snapHz:30/SNAP_EVERY}});
  const prof=meta.auth(token);if(!prof)throw new HttpError(401,'Přihlášení vypršelo. Přihlas se znovu.');
  if(p==='/api/logout'){meta.logout(token);return json(res,200,{ok:true})}
  if(p==='/api/me')return json(res,200,{profile:meta.view(prof)});
  if(p==='/api/market')return json(res,200,meta.market(prof,Object.fromEntries(url.searchParams)));
  if(p==='/api/guild'){const idx=presenceIndex();return json(res,200,meta.guildView(prof,id=>statusOf(idx,id)))}
  if(p==='/api/guilds')return json(res,200,{guilds:meta.guildList(url.searchParams.get('q'))});
  if(p==='/api/report'&&req.method==='POST'){
    if(limited(ip,'report',20,3600000))throw new HttpError(429,'Příliš mnoho nahlášení. Zkus to později.');
    const r=meta.report(prof,body,chatContext(prof.id,body.target));
    if(r.auto)for(const x of socials.get(r.target)||[])note(x,meta.muteText(meta.profById(r.target)),true);
    return json(res,200,{ok:true});
  }
  if(p==='/api/mod'){
    if(req.method!=='POST')return json(res,200,{...meta.modView(prof,Object.fromEntries(url.searchParams)),stats:stats.view(wss.clients.size)});
    const r=meta.modAction(prof,body);
    if(r.notify)for(const x of socials.get(r.notify.pid)||[])note(x,r.notify.msg,true);
    if(r.kick)kickPlayer(r.kick.pid,r.kick.msg);
    return json(res,200,{...meta.modView(prof,{nick:body.lookup||''}),stats:stats.view(wss.clients.size)});
  }
  const m=p.match(/^\/api\/act\/(\w+)$/);
  if(m&&req.method==='POST'){
    if(inMatch(prof.id)&&['equip','tree','cls','skin','prof','buildLoad','tactic','masteryBranch'].includes(m[1]))throw new HttpError(409,'Během zápasu sestavu měnit nejde.');
    const gid=prof.guild,{notify,noteTo,...out}=meta.act(prof,m[1],body);
    if(notify)guildChanged([...notify,prof.id],gid,noteTo);
    return json(res,200,out);
  }
  throw new HttpError(404,'Neznámá adresa.');
}

const server=http.createServer(async(req,res)=>{
  // a malformed address (e.g. /%E0) must not throw: an unhandled rejection here would take the whole server down
  let url,p;try{url=new URL(req.url,'http://x');p=decodeURIComponent(url.pathname)}catch{res.writeHead(400);return res.end()}
  if(p.startsWith('/api/')){try{await api(req,res,p,url)}catch(e){if(!(e instanceof HttpError))console.error(e);json(res,e.status||500,{error:e instanceof HttpError?e.message:'Chyba serveru.'})}return}
  if(p==='/healthz'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('ok')}
  if(p==='/')p='/index.html';
  let f,vendor=false;
  if(p.startsWith('/vendor/')){
    vendor=true;const [,,pkg,...rest]=p.split('/'),root=Object.hasOwn(VENDOR,pkg)?VENDOR[pkg]:null;
    // the copies in public/vendor come first (they are part of the upload); node_modules is only a fallback
    const pf=path.normalize(path.join(PUB,p));
    if(pf.startsWith(PUB+path.sep)&&await stat(pf).then(s=>s.isFile(),()=>false))f=pf;
    else if(p==='/vendor/fonts.css')f='fonts.css';
    else{if(!root||!VENDOR_EXT.has(path.extname(p))){res.writeHead(404);return res.end()}
      f=path.normalize(path.join(root,...rest));if(!f.startsWith(root+path.sep)){res.writeHead(403);return res.end()}}
  }else{f=path.normalize(path.join(PUB,p));
    if(!f.startsWith(PUB+path.sep)){res.writeHead(403);return res.end()}}
  if(p.includes('\0')){res.writeHead(400);return res.end()}
  try{const fontsCss=f==='fonts.css',st=fontsCss?{mtimeMs:0}:await stat(f);if(!fontsCss&&!st.isFile())throw 0;
    let key=p,make=fontsCss?()=>FONTS_CSS:()=>readFile(f);
    // the share preview needs absolute addresses: PUBLIC_URL when set, otherwise the address this request came to
    if(p==='/index.html'){const host=String(req.headers['x-forwarded-host']||req.headers.host||''),proto=String(req.headers['x-forwarded-proto']||'').split(',')[0]==='https'||process.env.RENDER?'https':'http';
      const origin=(process.env.PUBLIC_URL||'').replace(/\/+$/,'')||(/^[a-z0-9.:-]{1,100}$/i.test(host)?`${proto}://${host}`:'');
      // a link with ?lang=en gets the English preview (the page itself switches language in the browser)
      const en=url.searchParams.get('lang')==='en';key=`${p}|${origin}|${en?'en':''}`;
      make=async()=>{const html=(await readFile(f,'utf8')).replaceAll('%ORIGIN%',origin);return en?englishMeta(html,origin):html}}
    const a=await asset(key,st.mtimeMs,TYPES[path.extname(fontsCss?'fonts.css':f)]||'application/octet-stream',make);
    const h={'Content-Type':a.type,'Cache-Control':vendor&&p!=='/vendor/fonts.css'?'public, max-age=31536000, immutable':'no-cache','ETag':a.etag,'Vary':'Accept-Encoding'};
    if(String(req.headers['if-none-match']||'').split(',').some(t=>t.trim()===a.etag)){res.writeHead(304,h);return res.end()}
    const ae=String(req.headers['accept-encoding']||'');let body=a.raw;
    if(a.br&&/\bbr\b/.test(ae)){body=a.br;h['Content-Encoding']='br'}else if(a.gz&&/\bgzip\b/.test(ae)){body=a.gz;h['Content-Encoding']='gzip'}
    h['Content-Length']=body.length;res.writeHead(200,h);res.end(req.method==='HEAD'?undefined:body)}
  catch{res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Nenalezeno')}
});

// ---------- rooms ----------
// messages over 512 bytes (snapshots, rosters) are compressed; level 1 keeps the CPU cost low on a small server
const wss=new WebSocketServer({server,path:'/ws',maxPayload:4096,perMessageDeflate:{threshold:512,zlibDeflateOptions:{level:1,memLevel:7},concurrencyLimit:10}});
const rooms=new Map();
let nextCid=1;

const cleanName=s=>String(s||'').replace(/[<>&"'`\u0000-\u001f]/g,'').trim().slice(0,16)||'Host';
const send=(c,m)=>{if(c.ws.readyState===1)c.ws.send(typeof m==='string'?m:JSON.stringify(m))};
const humans=room=>[...room.clients.values()];
const maxPlayers=room=>S.MODES[room.mode].max;
const QUICK_WAIT=20000; // a quick-play room starts on its own after this, the rest is filled with bots
const RANKED_WAIT=12000; // a ranked room with an opponent starts this long after the last player joined (at once when full)
// Static files are compressed once, big ones only lightly: the best brotli level takes two seconds per hero model on a
// fast computer and minutes on a small server, and players would wait for the models all that time (brotli and gzip, off the main thread so matches keep their 30 Hz) and kept in
// memory until the file changes. The ETag lets a returning player's browser keep its copy: Cache-Control no-cache
// still asks every time, so a new deploy reaches everyone at once, but the answer is an empty 304 when nothing changed.
const brotli=promisify(zlib.brotliCompress),gzip=promisify(zlib.gzip);
const ASSETS=new Map(),PACK=/^text\/|^application\/(json|manifest|octet-stream)|svg/;
function asset(key,mtime,type,make){
  const hit=ASSETS.get(key);if(hit&&hit.mtime===mtime)return hit.p;
  const p=(async()=>{let raw=await make();if(typeof raw==='string')raw=Buffer.from(raw);
    const a={type,raw,etag:'W/"'+createHash('sha1').update(raw).digest('base64url').slice(0,22)+'"'};
    if(PACK.test(type)&&raw.length>1024)[a.br,a.gz]=await Promise.all([brotli(raw,{params:{[zlib.constants.BROTLI_PARAM_QUALITY]:raw.length>60000?5:9,[zlib.constants.BROTLI_PARAM_SIZE_HINT]:raw.length}}),gzip(raw,{level:6})]);
    return a})();
  p.catch(()=>ASSETS.delete(key));
  if(ASSETS.size>300)ASSETS.clear(); // index.html is kept per site address; a flood of made-up Host headers must not grow this
  ASSETS.set(key,{mtime,p});return p;
}
function englishMeta(html,origin){
  const set=(attr,name,v)=>{html=html.replace(new RegExp(`(<meta ${attr}="${name}" content=")[^"]*(")`),`$1${v}$2`)};
  html=html.replace('<html lang="cs">','<html lang="en">');
  set('name','description','Neon 3v3 arena brawler with co-op boss fights, ranked play, clans and a season pass. Free in your browser.');
  set('property','og:title','Relikvie Aréna · free neon 3v3 arena in your browser');
  set('property','og:description','Five heroes, multi-level arenas, bosses and ranked play. Play right away as a guest, no install, even on mobile.');
  set('property','og:url',origin+'/?lang=en');set('property','og:image',origin+'/og-en.png');
  set('property','og:image:alt','Relikvie Aréna: a neon arena with a relic on top');set('property','og:locale','en_US');
  return html;
}
function publicRooms(){
  return [...rooms.values()].filter(r=>r.pub&&!r.solo&&!r.mission).map(r=>({code:r.code,mode:r.mode,map:r.map,boss:r.boss,diff:r.diff,state:r.state,
    players:r.clients.size,max:maxPlayers(r),host:r.clients.get(r.host)?.name||'',quick:!!r.quick,ranked:!!r.ranked,custom:S.isCustom(r.rules,r.mode)||r.rules?.bots===false})).sort((a,b)=>(a.state==='lobby'?0:1)-(b.state==='lobby'?0:1)||b.players-a.players).slice(0,30);
}
function inMatch(pid){for(const r of rooms.values())if(r.match&&r.match.state!=='end')for(const c of r.clients.values())if(c.profile?.id===pid&&c.unitId)return true;return false}
function newCode(){const A='ABCDEFGHJKLMNPQRSTUVWXYZ';let c;do{c=Array.from({length:4},()=>A[Math.floor(Math.random()*A.length)]).join('')}while(rooms.has(c));return c}
function teamCounts(room){const n=[0,0];for(const c of room.clients.values())n[c.team]++;return n}
// ranked matches cap ability mastery so rating depends on play, not on grinding
const loadOf=c=>c.profile?meta.loadoutFor(c.profile,c.cls,c.room?.ranked?S.MASTERY.rankedCap:undefined):null;

function lobbyMsg(room,c){
  return{type:'lobby',code:room.code,you:c.cid,host:room.host,state:room.state,diff:room.diff,mode:room.mode,map:room.map,boss:room.boss,solo:!!room.solo,mission:room.mission||null,
    pub:!!room.pub,ranked:!!room.ranked,quick:!!room.quick,rk:c.rk,rules:room.rules||null,vote:canVote(room)?{counts:voteCounts(room),mine:room.votes?.get(c.cid)||null}:null,
    autoIn:room.quick&&room.state==='lobby'&&!(room.ranked&&room.clients.size<2)?Math.max(0,Math.ceil((room.autoAt-Date.now())/1000)):0,
    players:humans(room).map(x=>({cid:x.cid,pid:x.profile?.id||null,name:x.name,cls:x.cls,team:x.team,off:x.gone?1:0,lv:x.profile?.level||0,tag:x.profile?meta.tagOf(x.profile.id):null,rt:room.ranked?x.profile?.ranked?.rating??null:null}))};
}
// ---------- map vote ----------
// In a quick-play room everyone votes for the next map while the countdown runs; the most votes win, a tie is drawn.
const canVote=room=>!!(room.quick&&!room.ranked&&room.state==='lobby'&&S.MODES[room.mode].maps.length>1);
function voteCounts(room){const n={};for(const k of S.MODES[room.mode].maps)n[k]=0;for(const [cid,k] of room.votes||[])if(room.clients.has(cid)&&k in n)n[k]++;return n}
function applyVote(room){
  if(!canVote(room)||!room.votes?.size)return;
  const n=voteCounts(room),max=Math.max(...Object.values(n));if(!max)return;
  const top=Object.keys(n).filter(k=>n[k]===max);room.map=top.includes(room.map)?room.map:top[Math.floor(Math.random()*top.length)];
}
function broadcastLobby(room){for(const c of room.clients.values())send(c,lobbyMsg(room,c))}
function broadcast(room,m){const s=JSON.stringify(m);for(const c of room.clients.values())send(c,s);for(const c of room.specs||[])send(c,s)}
// ---------- spectators ----------
// A friend can watch a running (not ranked) match: no unit, the snapshots of the hero they follow, at most 8 per room.
const SPEC_MAX=8;
function endSpectate(c,msg){const r=c.specRoom;if(!r)return;r.specs?.delete(c);c.specRoom=null;c.specTarget=0;if(msg)send(c,{type:'specEnd',msg})}
function specInfo(r,c){const heroes=r.match.units.filter(u=>u.kind==='hero').map(u=>({i:u.id,n:u.name,t:u.team,h:u.ctrl==='human'?1:0}));
  return{type:'specStart',code:r.code,mode:r.mode,target:c.specTarget,heroes}}
function sendRoster(room){room.rosterVer=room.match.rosterVer;broadcast(room,{type:'roster',units:S.roster(room.match),info:S.matchInfo(room.match)})}

// ---------- friends, presence and chat ----------
// The hub keeps a second, "social" connection open for as long as the player is signed in. It carries the friend list
// with live status, world chat, private messages and invites. Room chat goes over the game connection.
const socials=new Map(); // profile id -> Set of social connections
const worldLog=[];        // last world chat messages, sent to everyone who connects
const dmLog=new Map();    // "idA|idB" -> last private messages of two friends (kept while the server runs)
const WORLD_KEEP=60,DM_KEEP=40,ROOM_KEEP=30;
const dmKey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
function roomOf(pid){for(const r of rooms.values())for(const c of r.clients.values())if(c.profile?.id===pid)return r;return null}
function presenceIndex(){const idx=new Map();for(const r of rooms.values())for(const c of r.clients.values())if(c.profile)idx.set(c.profile.id,r);return idx}
function statusOf(idx,pid){
  const r=idx.get(pid);
  if(r){const open=!r.solo&&!r.ranked&&r.clients.size<maxPlayers(r)&&!(r.match&&r.match.state==='end');
    return{st:r.state==='match'?'match':'lobby',mode:r.mode,mission:r.mission||null,ranked:!!r.ranked,solo:!!r.solo,code:open?r.code:null,n:r.clients.size,max:maxPlayers(r),
      watch:!!(r.state==='match'&&!r.ranked&&r.match&&r.match.state!=='end'&&(r.specs?.size||0)<SPEC_MAX)}}
  return{st:socials.get(pid)?.size?'online':'offline'};
}
function pushFriends(pid,idx=presenceIndex()){
  const set=socials.get(pid),p=set?.size&&meta.profById(pid);if(!p)return;
  const s=JSON.stringify({type:'friends',...meta.friendsView(p,id=>statusOf(idx,id))});
  for(const c of set)if(c.lastFriends!==s){c.lastFriends=s;send(c,s)}
}
// status changes (joining a room, a match starting, going offline) reach friends within two seconds
setInterval(()=>{const idx=presenceIndex();for(const pid of socials.keys())pushFriends(pid,idx)},2000).unref();
const note=(c,msg,bad)=>send(c,{type:'note',msg,bad:!!bad});
// at most 5 messages in 6 s per connection, and the same text not twice in a row within 4 s
function chatOk(c,text){
  const now=Date.now();c.chatT=(c.chatT||[]).filter(t=>now-t<6000);
  if(c.chatT.length>=5){note(c,'Píšeš moc rychle, chvíli počkej.',true);return false}
  if(c.lastText===text&&now-c.lastTextAt<4000)return false;
  c.chatT.push(now);c.lastText=text;c.lastTextAt=now;return true;
}
const pushLog=(arr,m,keep)=>{arr.push(m);if(arr.length>keep)arr.shift()};
// guild chat lives in memory per guild; a guild change tells the affected players to refresh their Klan screen and chat tab
const guildLog=new Map(),GUILD_KEEP=60;
function guildInfo(pid){const p=meta.profById(pid),gid=p?.guild||null;return{type:'guildHist',gid,tag:gid?meta.tagOf(pid):null,list:gid?(guildLog.get(gid)||[]).filter(x=>!meta.blocks(p,{id:x.pid})):[]}}
function guildChanged(pids,oldGid,noteTo){
  if(oldGid&&!meta.guildMembers(oldGid).length)guildLog.delete(oldGid);
  for(const pid of new Set(pids)){const set=socials.get(pid);if(!set)continue;const info=guildInfo(pid);
    for(const x of set){send(x,{type:'guildUpd'});send(x,info);if(noteTo?.pid===pid)note(x,noteTo.msg)}}
}
function onSocial(c,m){
  const p=c.profile;
  switch(m.type){
    case 'fr':{
      let ids;try{ids=meta.friendOp(p,String(m.op||''),typeof m.arg==='string'?m.arg.slice(0,40):'')}catch(e){if(!(e instanceof HttpError))throw e;return note(c,e.message,true)}
      const idx=presenceIndex();for(const id of ids)pushFriends(id,idx);
      const o=ids[1]&&meta.profById(ids[1]);
      if(m.op==='add'&&o){if(p.social.friends.includes(o.id))note(c,`${o.nick} je teď tvůj přítel.`);else{note(c,`Žádost odeslána hráči ${o.nick}.`);
        for(const x of socials.get(o.id)||[])if(o.social.inReq.includes(p.id))send(x,{type:'note',msg:`${p.nick} ti poslal žádost o přátelství.`})}}
      if(m.op==='accept'&&o)for(const x of socials.get(o.id)||[])send(x,{type:'note',msg:`${p.nick} přijal tvou žádost o přátelství.`});
      break}
    case 'say':{
      if(chatBlocked(c))return;
      const text=S.cleanChat(m.text);if(!text)return;
      const o=m.ch==='dm'?meta.profById(m.to):null;
      if(m.ch==='dm'&&(!o||!meta.isFriend(p,o)))return note(c,'Soukromé zprávy jdou posílat jen přátelům.',true);
      if(!chatOk(c,text))return;
      if(m.ch==='world'){
        const msg={type:'chat',ch:'world',from:p.nick,pid:p.id,lv:p.level,tag:meta.tagOf(p.id),text,t:Date.now()};pushLog(worldLog,msg,WORLD_KEEP);
        const s=JSON.stringify(msg);for(const set of socials.values())for(const x of set)if(!meta.blocks(x.profile,p))send(x,s);
      }else if(m.ch==='guild'){
        const gid=p.guild,ids=meta.guildMembers(gid);if(!ids.includes(p.id))return note(c,'Nejsi v žádném klanu.',true);
        const msg={type:'chat',ch:'guild',from:p.nick,pid:p.id,lv:p.level,text,t:Date.now()};
        if(!guildLog.has(gid))guildLog.set(gid,[]);pushLog(guildLog.get(gid),msg,GUILD_KEEP);
        const s=JSON.stringify(msg);for(const id of ids)for(const x of socials.get(id)||[])if(!meta.blocks(x.profile,p))send(x,s);
      }else if(m.ch==='dm'){
        const msg={type:'chat',ch:'dm',from:p.nick,pid:p.id,text,t:Date.now()},k=dmKey(p.id,o.id);
        if(!dmLog.has(k))dmLog.set(k,[]);pushLog(dmLog.get(k),msg,DM_KEEP);
        for(const x of socials.get(p.id)||[])send(x,{...msg,with:o.id});
        if(!meta.blocks(o,p))for(const x of socials.get(o.id)||[])send(x,{...msg,with:p.id});
        if(!socials.get(o.id)?.size)note(c,`${o.nick} není online. Zprávu uvidí, až se připojí.`);
      }
      break}
    case 'invite':{
      const o=meta.profById(m.to);if(!o||!meta.isFriend(p,o))return note(c,'Zvát můžeš jen přátele.',true);
      const r=roomOf(p.id);
      if(!r)return note(c,'Nejdřív založ místnost nebo se do nějaké připoj.',true);
      if(r.solo||r.ranked)return note(c,r.ranked?'Do hodnocené hry zvát nejde.':'Do sólo hry zvát nejde.',true);
      if(r.clients.size>=maxPlayers(r))return note(c,'Místnost je plná.',true);
      if(!socials.get(o.id)?.size)return note(c,`${o.nick} není online.`,true);
      const now=Date.now();c.invT??={};if(now-(c.invT[o.id]||0)<5000)return;c.invT[o.id]=now;
      if(!meta.blocks(o,p))for(const x of socials.get(o.id))send(x,{type:'invite',from:p.nick,pid:p.id,code:r.code,mode:r.mode,mission:r.mission||null,state:r.state});
      note(c,`Pozvánka odeslána hráči ${o.nick}.`);break}
  }
}
// ---------- moderation ----------
// the reported player's recent messages: world chat, the room either of them is in, their guild, and private ones to the reporter
function chatContext(reporter,target){
  const o=meta.findPlayer(target),tid=o?.id;if(!tid)return[];
  const out=[...worldLog.filter(m=>m.pid===tid)];
  for(const r of rooms.values())if(r.chat)out.push(...r.chat.filter(m=>m.pid===tid).map(m=>({...m,ch:'room'})));
  if(o.guild)out.push(...(guildLog.get(o.guild)||[]).filter(m=>m.pid===tid));
  out.push(...(dmLog.get(dmKey(reporter,tid))||[]).filter(m=>m.pid===tid).map(m=>({...m,ch:'dm'})));
  return out.sort((a,b)=>a.t-b.t).slice(-15);
}
// a banned player is disconnected everywhere: hub connection and game
function kickPlayer(pid,msg){
  dropHeld(pid);
  for(const ws of wss.clients){const c=ws.client;if(!c||c.profile?.id!==pid)continue;c.kicked=true;send(c,{type:'error',msg});send(c,{type:'note',msg,bad:true});setTimeout(()=>{try{ws.close(4003,'ban')}catch{}},200)}
}
function chatBlocked(c){const until=c.profile&&meta.muted(c.profile);if(until){note(c,meta.muteText(c.profile),true);return true}return false}
function roomSay(c,m){
  const room=c.room;if(!room||room.solo)return;
  if(chatBlocked(c))return;
  const text=S.cleanChat(m.text);if(!text||!chatOk(c,text))return;
  const team=!!m.team&&S.MODES[room.mode].pvp;
  const msg={type:'chat',ch:'room',from:c.name,pid:c.profile?.id||null,tag:c.profile?meta.tagOf(c.profile.id):null,cid:c.cid,tm:c.team,team,text,t:Date.now()};
  if(!team)pushLog(room.chat??=[],msg,ROOM_KEEP);
  const s=JSON.stringify(msg);
  for(const x of room.clients.values())if((!team||x.team===c.team)&&!meta.blocks(x.profile,c.profile))send(x,s);
}

function startMatch(room){
  applyVote(room);room.votes?.clear();
  const pvp=S.MODES[room.mode].pvp;
  if(room.ranked){
    // balanced teams: from the highest rating down, each player goes to the side with the lower rating total that still has room
    const size=S.teamSize(room.mode),sum=[0,0],n=[0,0];
    for(const c of humans(room).sort((a,b)=>(b.profile?.ranked?.rating??0)-(a.profile?.ranked?.rating??0))){
      const r=c.profile?.ranked?.rating??S.RATING_START,t=n[0]>=size?1:n[1]>=size?0:sum[0]<=sum[1]?0:1;c.team=t;n[t]++;sum[t]+=r}
  }else if(pvp){const n=teamCounts(room);for(const c of humans(room)){if(n[c.team]>S.teamSize(room.mode)){n[c.team]--;c.team=1-c.team;n[c.team]++}}}
  else for(const c of humans(room))c.team=0;
  room.rankedEntries=room.ranked?humans(room).filter(c=>c.profile).map(c=>({pid:c.profile.id,team:c.team,cid:c.cid})):null;
  const ms=room.mission==='echo'?{...S.echoOfWeek(S.weekKey()),mode:'boss'}:S.missionById(room.mission);
  const custom=!ms&&S.isCustom(room.rules,room.mode),rv=S.ruleValues(room.mode,ms?null:room.rules);
  const M=S.createMatch(ms?{mode:ms.mode,map:ms.map,boss:ms.boss,last:ms.waves,waveBoss:ms.waveBoss,mods:ms.mods,mission:room.mission,diff:room.diff}
    :{mode:room.mode,map:room.map,diff:room.diff,boss:room.boss,...(custom?{win:rv.win,time:rv.time,custom:true}:{})});
  if(MATCH_SECONDS&&!M.D.waves&&!(custom&&room.rules.time!=='std'))M.timeLeft=MATCH_SECONDS;
  const names=[...S.BOT_NAMES].sort(()=>Math.random()-.5);
  for(const team of pvp?[0,1]:[0]){
    const hs=humans(room).filter(c=>c.team===team),size=S.teamSize(room.mode);
    for(const c of hs){const u=S.addUnit(M,c.cls,team,'human',c.name,loadOf(c));u.joinedAt=0;c.unitId=u.id}
    const used=hs.map(c=>c.cls);
    // bots take random classes the team does not have yet (unless the room plays without bots)
    if(rv.bots)for(let i=hs.length;i<size;i++){const free=S.CLASS_KEYS.filter(x=>!used.includes(x)),pool=free.length?free:S.CLASS_KEYS,k=pool[Math.floor(Math.random()*pool.length)];used.push(k);S.addUnit(M,k,team,'bot',names.pop())}
  }
  S.startMatch(M);stats.match(M.mode,humans(room).length);
  room.match=M;room.state='match';room.endSent=false;room.tick=0;
  broadcastLobby(room);sendRoster(room);
}
function joinMatch(room,c){
  // a late joiner replaces a bot hero on the weaker team
  const M=room.match,pvp=M.D.pvp,n=teamCounts(room);n[c.team]--;
  const order=pvp?(n[0]<=n[1]?[0,1]:[1,0]):[0];
  for(const team of order){const b=M.units.find(x=>x.kind==='hero'&&x.ctrl==='bot'&&x.team===team);
    if(b){b.remove=true;const u=S.addUnit(M,c.cls,team,'human',c.name,loadOf(c));u.joinedAt=M.time;c.team=team;c.unitId=u.id;
      // Eliminace: taking over a bot that already fell this round means waiting for the next one
      if(M.elim&&b.dead){u.dead=true;u.hp=0;u.respawn=1e9}
      return true}}
  // without bots a late joiner takes a free seat on the smaller team; in Eliminace they wait for the next round
  if(room.rules?.bots===false){const size=S.teamSize(room.mode),cnt=t=>M.units.filter(x=>x.kind==='hero'&&x.team===t&&!x.remove).length;
    const team=order.filter(t=>cnt(t)<size).sort((a,b)=>cnt(a)-cnt(b))[0];
    if(team!=null){const u=S.addUnit(M,c.cls,team,'human',c.name,loadOf(c));u.joinedAt=M.time;c.team=team;c.unitId=u.id;
      if(M.elim&&M.elim.state==='fight'&&M.elim.t0>=0){u.dead=true;u.hp=0;u.respawn=1e9}
      return true}}
  return false;
}
function leave(c){
  const room=c.room;if(!room)return;
  room.clients.delete(c.cid);c.room=null;
  if(room.match){const u=room.match.units.find(x=>x.id===c.unitId);if(u){u.ctrl='bot';u.name=c.name+' (bot)';u.queue=[];u.bag=[];room.match.rosterVer++}}
  c.unitId=0;
  if(!room.clients.size){for(const s of [...room.specs||[]])endSpectate(s,'Hráči zápas opustili.');rooms.delete(room.code);return}
  if(room.host===c.cid)room.host=room.clients.keys().next().value;
  broadcastLobby(room);
}
// ---------- coming back after a dropped connection ----------
// When the connection of a player in a running match drops (Wi-Fi to mobile data, a tunnel, a reload), the seat is held
// for REJOIN_MS: a bot plays the hero meanwhile and the player returns with the rejoin key from the lobby message.
// Starting something else, leaving on purpose, the end of the match or a ban give the seat up.
const REJOIN_MS=(Number(process.env.REJOIN_SECONDS)||60)*1000;
function hold(c){
  const room=c.room,M=room?.match,u=M&&M.state!=='end'&&M.units.find(x=>x.id===c.unitId&&x.ctrl==='human');
  if(!u)return false;
  c.gone=Date.now();u.ctrl='bot';u.queue=[];u.bag=[];u.name=c.name+' (odpojen)';M.rosterVer++;
  broadcastLobby(room);return true;
}
function resume(c,m){
  const r=rooms.get(String(m.code||'').toUpperCase().trim()),rk=typeof m.rk==='string'?m.rk:'';
  const old=rk&&r&&[...r.clients.values()].find(x=>x.rk===rk),M=r?.match;
  const u=old&&M&&M.state!=='end'&&M.units.find(x=>x.id===old.unitId&&x.kind==='hero');
  if(!u)return send(c,{type:'resumeFail',msg:'Do zápasu se už vrátit nejde: skončil, nebo se server restartoval.'});
  // the old socket may still look open (half dead after a network switch): it is detached first, so its close changes nothing
  Object.assign(c,{cid:old.cid,name:old.name,cls:old.cls,team:old.team,profile:old.profile,unitId:old.unitId,rk:old.rk,room:r,gone:0});
  if(old!==c){old.room=null;old.unitId=0;old.gone=0;try{old.ws.terminate()}catch{}}
  r.clients.set(c.cid,c);
  u.ctrl='human';u.name=c.name;u.queue=[];M.rosterVer++;
  send(c,lobbyMsg(r,c));
  if(r.chat?.length)send(c,{type:'chatHist',list:r.chat.filter(x=>!meta.blocks(c.profile,{id:x.pid}))});
  send(c,{type:'roster',units:S.roster(M),info:S.matchInfo(M)});
  broadcastLobby(r);
}
// a held seat ends after REJOIN_MS, or as soon as the match is over and the room is back in the lobby
setInterval(()=>{const now=Date.now();
  for(const r of [...rooms.values()])for(const c of [...r.clients.values()])if(c.gone&&(now-c.gone>REJOIN_MS||r.state!=='match'))leave(c);
},1000).unref();
// starting something new gives up a held seat of the same account elsewhere
function dropHeld(pid){if(!pid)return;for(const r of [...rooms.values()])for(const c of [...r.clients.values()])if(c.gone&&c.profile?.id===pid)leave(c)}
function finishMatch(room){
  const M=room.match;room.endSent=true;
  const stats=S.stats(M),pvp=M.D.pvp,mvp=[...stats].sort((a,b)=>S.mvpScore(b,pvp)-S.mvpScore(a,pvp))[0]?.i||0;
  broadcast(room,{type:'end',winner:M.winner,score:M.score,stats,wave:M.wave,mode:M.mode,log:M.log,mvp});
  // ranked: everyone who started is rated, including those who left (they lose); present = still controlling their hero
  let rk=null;
  if(room.rankedEntries){
    const present=e=>{const c=room.clients.get(e.cid);return!!(c&&c.profile?.id===e.pid&&M.units.some(x=>x.id===c.unitId&&x.ctrl==='human'))};
    rk=meta.rankedResult(M,room.rankedEntries.map(e=>({...e,present:present(e)})));room.rankedEntries=null;
  }
  // a player whose connection dropped shortly before the end still gets the rewards into the account
  for(const c of room.clients.values()){
    const u=M.units.find(x=>x.id===c.unitId&&(x.ctrl==='human'||c.gone));if(!u)continue;
    if(!c.profile){
      // a guest's rewards go to the profile kept for their browser key (none in ranked play, which guests cannot join)
      const gp=!room.ranked&&meta.guestProfile(c.gk,true);if(!gp){send(c,{type:'rewards',guest:true});continue}
      const r=meta.rewardsFor(M,u,gp,M.loot.filter(L=>L.owner===u.id).map(L=>L.item),u.id===mvp,null);
      send(c,{type:'rewards',...r,guest:true,pend:meta.guestSummary(gp)});continue}
    const loot=M.loot.filter(L=>L.owner===u.id).map(L=>L.item);
    const mine=rk&&!rk.none?rk[c.profile.id]||null:null;
    const r=meta.rewardsFor(M,u,c.profile,loot,u.id===mvp,mine?mine.delta:null);
    send(c,{type:'rewards',...r,ranked:mine,rankedNone:rk?.none||null,profile:meta.view(c.profile)});
  }
  // everyone with an account who played this match lands in the others' "recent players" list
  const played=[...room.clients.values()].filter(c=>c.profile&&M.units.some(x=>x.id===c.unitId&&(x.ctrl==='human'||c.gone))).map(c=>({pid:c.profile.id,team:c.team}));
  if(played.length>1){meta.coPlayers(played,M.mission?'campaign':M.mode);const idx=presenceIndex();for(const e of played)pushFriends(e.pid,idx)}
  setTimeout(()=>{if(room.match!==M)return;room.match=null;room.state='lobby';room.autoAt=Date.now()+QUICK_WAIT;for(const c of room.clients.values())c.unitId=0;
    for(const c of [...room.specs||[]])endSpectate(c,'Zápas skončil.');broadcastLobby(room)},room.solo?4000:END_LINGER);
}

wss.on('connection',(ws)=>{
  // a client is dropped after 10 s without a pong, so a short network hiccup on mobile does not kick the player
  const c={ws,cid:nextCid++,name:'Host',cls:'striker',team:0,room:null,unitId:0,alive:true,missed:0,msgs:0,profile:null};ws.client=c;stats.online(wss.clients.size);
  ws.on('pong',()=>c.alive=true);
  // an oversized or malformed frame raises an 'error' on the socket; without a handler it would take the whole server down
  ws.on('error',()=>{try{ws.terminate()}catch{}});
  ws.on('message',(buf)=>{
    if(++c.msgs>120)return; // per-second budget, reset by the heartbeat
    let m;try{m=JSON.parse(buf)}catch{return}
    if(!m||typeof m!=='object')return;
    // a thrown error in one message must not crash the server for everyone
    try{onMessage(c,m)}catch(e){console.error('Chyba při zpracování zprávy',m.type,e)}
  });
  ws.on('close',()=>{if(c.kicked||!hold(c))leave(c);endSpectate(c);if(c.social){const set=socials.get(c.profile.id);set?.delete(c);if(set&&!set.size)socials.delete(c.profile.id)}});
  c.hb=setInterval(()=>{if(!c.alive){if(++c.missed>=10){ws.terminate();return}}else c.missed=0;c.alive=false;c.msgs=0;try{ws.ping()}catch{}},1000);
  ws.on('close',()=>clearInterval(c.hb));
});

function onMessage(c,m){
    const room=c.room;
    if(c.social)return onSocial(c,m);
    switch(m.type){
      case 'social':{
        // the hub's social connection: one per tab, signed in only, never joins a room
        if(room)return;
        const p=meta.auth(m.token);if(!p)return send(c,{type:'social',ok:false});
        c.social=true;c.profile=p;c.name=p.nick;
        if(!socials.has(p.id))socials.set(p.id,new Set());socials.get(p.id).add(c);
        const dms={};for(const [k,list] of dmLog){const [a,b]=k.split('|'),o=a===p.id?b:b===p.id?a:null;if(o&&p.social.friends.includes(o))dms[o]=list}
        send(c,{type:'social',ok:true,me:p.id,world:worldLog.filter(x=>!meta.blocks(p,{id:x.pid})),dms});
        send(c,guildInfo(p.id));pushFriends(p.id);break}
      case 'say':if(m.ch==='room')roomSay(c,m);break;
      case 'spectate':{
        if(room)leave(c);endSpectate(c);
        c.profile=meta.auth(m.token);if(!c.profile)return send(c,{type:'error',msg:'Sledovat zápasy můžou jen přihlášení hráči.'});
        const f=meta.profById(m.friend);if(!f||!meta.isFriend(c.profile,f))return send(c,{type:'error',msg:'Sledovat můžeš jen přátele.'});
        const r=roomOf(f.id),fc=r&&[...r.clients.values()].find(x=>x.profile?.id===f.id);
        if(!r||!r.match||r.state!=='match'||r.match.state==='end'||!fc?.unitId)return send(c,{type:'error',msg:`${f.nick} teď nehraje žádný zápas.`});
        if(r.ranked)return send(c,{type:'error',msg:'Hodnocené zápasy sledovat nejde.'});
        r.specs??=new Set();if(r.specs.size>=SPEC_MAX)return send(c,{type:'error',msg:'Zápas už sleduje moc diváků.'});
        r.specs.add(c);c.specRoom=r;c.specTarget=fc.unitId;c.name=c.profile.nick;
        send(c,specInfo(r,c));send(c,{type:'roster',units:S.roster(r.match),info:S.matchInfo(r.match)});
        break}
      case 'specTarget':{
        const r=c.specRoom;if(!r?.match)break;const u=r.match.units.find(x=>x.id===(m.target|0)&&x.kind==='hero');if(!u)break;
        c.specTarget=u.id;send(c,specInfo(r,c));break}
      case 'resume':if(room)leave(c);endSpectate(c);resume(c,m);break;
      case 'hello':{
        if(room)leave(c);endSpectate(c);
        c.profile=meta.auth(m.token);dropHeld(c.profile?.id);c.rk=randomBytes(12).toString('hex');
        c.name=c.profile?c.profile.nick:cleanName(m.name)+' (host)';c.gk=c.profile?null:typeof m.gk==='string'?m.gk:null;
        c.cls=S.CLASSES[m.cls]?m.cls:(c.profile?.cls||'striker');
        if(c.profile&&c.profile.cls!==c.cls){c.profile.cls=c.cls;db.touch()}
        let r;
        if(m.ranked){
          // ranked queue: only accounts, only lobby rooms (no late joins), the closest average rating first
          if(!c.profile)return send(c,{type:'error',msg:'Hodnocená hra je jen pro hráče s účtem.'});
          const mode=S.RANKED_MODES.includes(m.mode)?m.mode:'duel',my=c.profile.ranked?.rating??S.RATING_START;
          const avg=x=>{const rs=humans(x).map(h=>h.profile?.ranked?.rating??S.RATING_START);return rs.reduce((a,b)=>a+b,0)/(rs.length||1)};
          r=[...rooms.values()].filter(x=>x.ranked&&x.mode===mode&&x.state==='lobby'&&x.clients.size<maxPlayers(x)&&!humans(x).some(h=>h.profile?.id===c.profile.id))
            .sort((a,b)=>Math.abs(avg(a)-my)-Math.abs(avg(b)-my)||b.clients.size-a.clients.size)[0];
          if(!r){r={code:newCode(),host:c.cid,clients:new Map(),state:'lobby',diff:'normal',mode,mission:null,map:S.MODES[mode].maps[Math.floor(Math.random()*S.MODES[mode].maps.length)],
            boss:'collector',match:null,solo:false,pub:true,quick:true,ranked:true,autoAt:Date.now()+RANKED_WAIT};rooms.set(r.code,r)}
        }else if(m.quick){
          // quick play: the fullest open public room of this mode, otherwise a new public one that starts by itself
          const mode=S.MODES[m.mode]?m.mode:'arena';
          r=[...rooms.values()].filter(x=>x.pub&&x.quick&&!x.ranked&&!x.solo&&x.mode===mode&&x.clients.size<maxPlayers(x)&&!(x.match&&x.match.state==='end'))
            .sort((a,b)=>(a.state==='lobby'?0:1)-(b.state==='lobby'?0:1)||b.clients.size-a.clients.size)[0];
          if(!r){r={code:newCode(),host:c.cid,clients:new Map(),state:'lobby',diff:S.DIFF[m.diff]?m.diff:'normal',mode,mission:null,map:S.MODES[mode].maps[Math.floor(Math.random()*S.MODES[mode].maps.length)],
            boss:S.BOSS_KEYS[Math.floor(Math.random()*S.BOSS_KEYS.length)],match:null,solo:false,pub:true,quick:true,autoAt:Date.now()+QUICK_WAIT};rooms.set(r.code,r)}
        }else if(m.create){
          let mode=S.MODES[m.mode]?m.mode:'arena',mission=null,map=m.map,boss=m.boss;
          if(m.mission){const err=meta.canStartMission(c.profile,m.mission);if(err)return send(c,{type:'error',msg:err});
            mission=m.mission;const ms=mission==='echo'?{...S.echoOfWeek(S.weekKey()),mode:'boss'}:S.missionById(mission);mode=ms.mode;map=ms.map;boss=ms.boss||ms.waveBoss}
          r={code:newCode(),host:c.cid,clients:new Map(),state:'lobby',diff:S.DIFF[m.diff]?m.diff:'normal',mode,mission,
            map:S.MODES[mode].maps.includes(map)?map:S.MODES[mode].maps[0],boss:S.BOSSES[boss]?boss:'collector',match:null,solo:!!m.solo,pub:!!m.pub&&!m.solo&&!mission,
            rules:mission||m.solo?null:{win:'std',time:'std',bots:true}};
          rooms.set(r.code,r);
        }else{r=rooms.get(String(m.room||'').toUpperCase().trim());
          if(!r)return send(c,{type:'error',msg:'Místnost s tímto kódem neexistuje.'});
          if(r.solo)return send(c,{type:'error',msg:'Do sólo hry se připojit nejde.'});
          if(r.ranked){if(!c.profile)return send(c,{type:'error',msg:'Hodnocená hra je jen pro hráče s účtem.'});
            if(r.state!=='lobby')return send(c,{type:'error',msg:'Hodnocený zápas už běží, připojit se nejde.'});
            if(humans(r).some(h=>h.profile?.id===c.profile.id))return send(c,{type:'error',msg:'Tímto účtem už v místnosti jsi.'})}
          if(r.clients.size>=maxPlayers(r))return send(c,{type:'error',msg:`Místnost je plná (${maxPlayers(r)} hráčů).`})}
        const n=teamCounts(r);c.team=S.MODES[r.mode].pvp&&n[1]<n[0]?1:0;
        r.clients.set(c.cid,c);c.room=r;
        if(r.chat?.length)send(c,{type:'chatHist',list:r.chat.filter(x=>!meta.blocks(c.profile,{id:x.pid}))});
        if(r.ranked&&r.clients.size>=2)r.autoAt=Date.now()+RANKED_WAIT;
        if(r.state==='match'&&r.match&&r.match.state!=='end'){if(joinMatch(r,c)){broadcastLobby(r);sendRoster(r)}}
        else if(r.solo)startMatch(r);
        else broadcastLobby(r);
        break}
      case 'vote':{
        if(!room||!canVote(room)||typeof m.map!=='string'||!S.MODES[room.mode].maps.includes(m.map))break;
        // a repeated click changes nothing and sends nothing; changing the vote is limited to once a second
        const V=room.votes??=new Map(),now=Date.now();if(V.get(c.cid)===m.map||now-(c.voteT||0)<1000)break;
        c.voteT=now;V.set(c.cid,m.map);broadcastLobby(room);break}
      case 'cls':if(room&&room.state==='lobby'&&S.CLASSES[m.cls]){c.cls=m.cls;if(c.profile){c.profile.cls=m.cls;db.touch()}broadcastLobby(room)}break;
      case 'team':if(room&&room.state==='lobby'&&!room.ranked&&S.MODES[room.mode].pvp&&(m.team===0||m.team===1)&&teamCounts(room)[m.team]<S.teamSize(room.mode)){c.team=m.team;broadcastLobby(room)}break;
      case 'cfg':{
        if(!room||room.host!==c.cid||room.state!=='lobby'||room.ranked)break;
        if(room.mission||room.quick){if(S.DIFF[m.diff])room.diff=m.diff;broadcastLobby(room);break}
        if(S.MODES[m.mode]&&m.mode!==room.mode){
          if(room.clients.size>S.MODES[m.mode].max){send(c,{type:'error',msg:`Režim ${S.MODES[m.mode].name} je nejvýš pro ${S.MODES[m.mode].max} hráče.`});break}
          room.mode=m.mode;if(!S.MODES[m.mode].maps.includes(room.map))room.map=S.MODES[m.mode].maps[0];
          if(!S.MODES[m.mode].pvp)for(const x of room.clients.values())x.team=0;
        }
        if(S.MODES[room.mode].maps.includes(m.map))room.map=m.map;
        if(S.BOSSES[m.boss])room.boss=m.boss;
        if(S.DIFF[m.diff])room.diff=m.diff;
        const R=m.rules;
        if(room.rules&&R&&typeof R==='object'){if(Object.hasOwn(S.RULES.win,R.win))room.rules.win=R.win;if(Object.hasOwn(S.RULES.time,R.time))room.rules.time=R.time;
          if(typeof R.bots==='boolean')room.rules.bots=R.bots}
        broadcastLobby(room);break}
      case 'start':{
        if(!(room&&(room.host===c.cid||room.quick)&&room.state==='lobby'&&!(room.ranked&&room.clients.size<2)))break;
        // without bots both PvP teams need a player, otherwise the match would be won against nobody
        if(room.rules?.bots===false&&S.MODES[room.mode].pvp&&teamCounts(room).some(n=>!n)){
          send(c,{type:'error',msg:'Bez botů musí mít každý tým aspoň jednoho hráče. Přesuňte se do týmů, nebo zapněte doplnění boty.'});break}
        startMatch(room);break}
      case 'input':{
        if(!room||!room.match)return;
        const u=room.match.units.find(x=>x.id===c.unitId);if(!u||u.ctrl!=='human')return;
        const num=(v,l)=>Number.isFinite(+v)?Math.max(-l,Math.min(l,+v)):0;
        S.queueInput(u,{seq:num(m.seq,1e9)|0,mx:num(m.mx,1),mz:num(m.mz,1),ax:num(m.ax,60),az:num(m.az,60),atk:!!m.atk,fm:!!m.fm,vt:num(m.vt,1e6),
          cast:Array.isArray(m.cast)?m.cast.slice(0,4).map(x=>x|0).filter(x=>x>=0&&x<=6):[]});
        break}
      case 'sig':{
        // pings and quick messages; the simulation validates the kind and rate-limits them
        if(!room||!room.match)break;const u=room.match.units.find(x=>x.id===c.unitId);if(!u||u.ctrl!=='human')break;
        const num=v=>Number.isFinite(+v)?Math.max(-60,Math.min(60,+v)):0;S.signal(room.match,u,String(m.k||'').slice(0,12),num(m.x),num(m.z));break}
      case 'ping':send(c,{type:'pong',t:m.t});break;
      case 'leave':leave(c);endSpectate(c);send(c,{type:'left'});break;
    }
}

// fixed-step loop for every running match
// The simulation runs 30 times a second; players get a snapshot every SNAP_EVERY ticks (15 per second) with the
// events of the skipped tick included. The client interpolates on server time, so this stays smooth and halves
// the traffic and the serialisation work on a small server.
const SNAP_EVERY=Math.max(1,Number(process.env.SNAP_EVERY)||2);
// load metrics for /api/status: work per tick and how late the loop runs (a starved CPU shows up here first)
const LOAD={tickMs:0,lateMs:0,ticks:0,work:0,late:0,since:performance.now()};
let last=performance.now(),acc=0;
setInterval(()=>{
  const now=performance.now(),gap=now-last;acc+=Math.min(250,gap);last=now;LOAD.late=Math.max(LOAD.late,gap-1000/60);
  const w0=performance.now();
  while(acc>=S.TICK*1000){acc-=S.TICK*1000;LOAD.ticks++;
    for(const room of rooms.values()){
      const M=room.match;if(room.state!=='match'||!M)continue;
      try{
        S.step(M);room.tick++;
        if(M.rosterVer!==room.rosterVer)sendRoster(room);
        room.evq=room.evq?room.evq.concat(M.events):M.events;M.events=[];
        if(room.tick%SNAP_EVERY===0||M.state==='end'){
        const ev=room.evq;room.evq=null;
        for(const c of room.clients.values())send(c,S.snapshotFor(M,c.unitId,ev));
        // spectators see what the followed hero sees (fog, invisibility and team pings included)
        if(room.specs)for(const c of room.specs){if(!M.units.some(u=>u.id===c.specTarget)){const h=M.units.find(u=>u.kind==='hero');if(h){c.specTarget=h.id;send(c,specInfo(room,c))}}send(c,S.snapshotFor(M,c.specTarget,ev))}
        }
        if(room.tick%30===0)broadcast(room,{type:'stats',stats:S.stats(M)});
        if(M.state==='end'&&!room.endSent)finishMatch(room);
      }catch(e){
        // a bug in one match ends only that match (as a draw, without rewards), the others keep running
        console.error('Chyba v zápase',room.code,M.mode,e);
        if(M.state!=='end'){M.state='end';M.winner=-1}
        if(!room.endSent){room.endSent=true;broadcast(room,{type:'error',msg:'Zápas skončil kvůli chybě serveru.'});
          setTimeout(()=>{if(room.match!==M)return;room.match=null;room.state='lobby';room.autoAt=Date.now()+QUICK_WAIT;for(const c of room.clients.values())c.unitId=0;broadcastLobby(room)},2000)}
      }
    }
  }
  LOAD.work+=performance.now()-w0;
  if(now-LOAD.since>=5000){LOAD.tickMs=+(LOAD.work/Math.max(1,LOAD.ticks)).toFixed(3);LOAD.lateMs=Math.round(LOAD.late);
    if(LOAD.late>150)console.warn(`Server nestíhá: smyčka se opozdila o ${LOAD.lateMs} ms (${rooms.size} místností)`);
    LOAD.work=0;LOAD.ticks=0;LOAD.late=0;LOAD.since=now}
},1000/60);

// quick-play rooms count down in the lobby and start on their own
setInterval(()=>{const now=Date.now();
  for(const r of rooms.values())if(r.quick&&r.state==='lobby'&&r.clients.size){
    // a ranked room waits for at least one opponent; with bots alone the match would not count
    if(r.ranked&&r.clients.size<2){broadcastLobby(r);continue}
    if(now>=r.autoAt||r.clients.size>=maxPlayers(r))startMatch(r);else broadcastLobby(r)}
},1000).unref();

server.listen(PORT,()=>console.log(`Relikvie Aréna běží na http://localhost:${PORT}`));

process.on('unhandledRejection',e=>console.error('Neošetřená chyba:',e));

// hosts stop the old instance with SIGTERM on every deploy; save data and close sockets cleanly
for(const sig of ['SIGTERM','SIGINT'])process.on(sig,async()=>{
  for(const c of wss.clients)c.close(1012,'Server se restartuje');
  await db.flush();
  server.close(()=>process.exit(0));
  setTimeout(()=>process.exit(0),3000).unref();
});
