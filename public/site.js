// Relikvie Aréna — where the game runs. Normally this page comes from the game's own server.
// The copy for another web (itch.io, made by nastroje/itch.mjs) names that server in <meta name="game-server">. It is only
// a stand-in for the time the server sleeps: its first script opens the live game as soon as the server answers, and
// until then the copy offers the tutorial and matches against bots, which need no server.
const srv=(document.querySelector('meta[name="game-server"]')?.content||'').replace(/\/+$/,'');
export const AWAY=/^https?:\/\/[^/\s]+$/.test(srv);
// the address players share and invite to
export const HOME=AWAY?srv:location.origin;
export const HOST=HOME.replace(/^https?:\/\//,'');
// reloads the stand-in copy so that it opens the live game (the first script of its page reads #live)
export const goLive=()=>{location.hash='live';location.reload()};
// is the server up? a sleeping one on a free plan holds the request for up to a minute, or refuses it for a while
export async function awake(ms=20000){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(HOME+'/api/status',{cache:'no-store',signal:c.signal});return r.ok&&!!(await r.json()).ok}catch{return false}finally{clearTimeout(t)}
}
