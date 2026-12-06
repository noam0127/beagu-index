function durableLobby({now=()=>Date.now(),token,digest,schools,state,maxGames=10,maxWaiting=40}){
 const sessions=new Map(state.sessions),rooms=new Map(state.rooms.map(([k,r])=>[k,{...r,...(r.votes?{votes:new Set(r.votes)}:{})}])),links=new Map(state.links);
 let order=state.order;const lease=45000,rematchWindow=30000;
 const err=code=>({ok:false,code}),ok=x=>({ok:true,...x});
 const active=s=>s.room&&rooms.get(s.room);
 const live=r=>r&&["waiting","queued","paired"].includes(r.status);
 function close(r,status){r.status=status;r.rev++;r.closedAt=now();if(status==="finished"){r.rematchUntil=now()+rematchWindow;r.votes=new Set();r.declined=false;for(const k of r.players){const s=sessions.get(k);if(s)s.last=r.id;}}for(const k of r.players){const s=sessions.get(k);if(s?.room===r.id){s.room=null;if(status!=="finished")s.last=r.id;}}if(r.players.length===1||r.mode==="friend")for(const [k,l] of links)if(l.room===r.id)links.delete(k);r.inbox=[[],[]];r.signalSeq=[0,0];}
 function advance(){const t=now();for(const r of rooms.values()){if(r.status==="finished"&&r.rematchUntil<=t&&!r.next&&!r.declined){r.declined=true;r.rev++;}if(!live(r)&&r.closedAt+600000<=t)rooms.delete(r.id);}for(const [k,s] of sessions)if(s.exp<=t)sessions.delete(k);for(const r of rooms.values())if(live(r)&&(r.exp<=t||r.players.some(k=>!sessions.has(k)||sessions.get(k).exp<=t||sessions.get(k).seen+lease<=t)))close(r,"expired");for(const [k,l] of links)if(l.exp<=t)links.delete(k);let count=[...rooms.values()].filter(r=>r.status==="paired").length;for(const r of [...rooms.values()].filter(r=>r.status==="queued").sort((a,b)=>a.order-b.order)){if(count>=maxGames)break;r.status="paired";r.rev++;r.exp=Math.min(t+25*60000,...r.players.map(k=>sessions.get(k).exp));count++;}}
 function view(r,k,extra={}){const i=r.players.indexOf(k);return ok({roomId:r.id,role:i===0?"host":"guest",mode:r.mode,status:r.status,revision:r.rev,target:25,mySchool:r.names[i],opponentSchool:r.names[1-i]??null,createdAt:r.created,expiresAt:r.exp,rematch:r.status==="finished"?{until:r.rematchUntil,mine:r.votes?.has(k)||false,other:r.votes?.has(r.players[1-i])||false,closed:!!r.declined,opponentGone:!sessions.has(r.players[1-i])||sessions.get(r.players[1-i]).seen+lease<=now()}:null,queuePosition:r.status==="queued"?[...rooms.values()].filter(x=>x.status==="queued"&&x.order<=r.order).length:null,...extra});}
 function create(k,s,mode){if([...rooms.values()].filter(r=>["waiting","queued"].includes(r.status)).length>=maxWaiting)return err("capacity");const id=token(24),r={id,mode,status:"waiting",rev:1,players:[k],names:[s.school],created:now(),exp:Math.min(now()+600000,s.exp),inbox:[[],[]],signalSeq:[0,0]};if(rooms.has(id))throw Error('room_collision');rooms.set(id,r);s.room=id;if(mode==="friend"){const invite=token(24);links.set(digest(invite),{room:id,mode,exp:r.exp});return view(r,k,{invite});}return view(r,k);}
 function pair(r,k,s){r.players.push(k);r.names.push(s.school);s.room=r.id;r.status="queued";r.order=++order;r.rev++;r.exp=Math.min(r.exp,s.exp);if(r.mode==="friend")for(const [i,l] of links)if(l.room===r.id)links.delete(i);advance();return view(r,k);}
 function random(k,s){const r=active(s);if(live(r))return r.mode==="random"?view(r,k):err("already_in_room");const w=[...rooms.values()].find(r=>r.mode==="random"&&r.status==="waiting");return w?pair(w,k,s):create(k,s,"random");}
 function abandon(s,k){const old=rooms.get(s.last);if(old?.status==="finished"&&!old.next&&!old.declined){old.declined=true;old.votes.clear();old.rev++;}s.last=null;}
 function rematch(r,k,s,a){
  if(!r||r.status!=="finished"||!r.players.includes(k))return err("room_unavailable");
  if(r.next){const next=rooms.get(r.next);return live(next)&&next.players.includes(k)&&s.room===next.id?view(next,k):err("rematch_closed");}
  if(s.last!==r.id||live(active(s)))return err("rematch_closed");
  if(a==="rematch_cancel"){r.declined=true;r.votes.clear();r.rev++;return view(r,k);}
  const otherKey=r.players.find(x=>x!==k),other=sessions.get(otherKey);
  if(r.declined||now()>=r.rematchUntil||!other||other.exp<=now()||other.seen+lease<=now()||other.last!==r.id||live(active(other))){r.declined=true;r.rev++;return view(r,k);}
  if(a==="rematch_withdraw"){r.votes.delete(k);r.rev++;return view(r,k);}
  if(!r.votes.has(k)){r.votes.add(k);r.rev++;}
  if(r.votes.size<2)return view(r,k);
  if([...rooms.values()].filter(x=>["waiting","queued"].includes(x.status)).length>=maxWaiting){r.declined=true;r.rev++;return view(r,k,{notice:"capacity"});}
  const id=token(24),next={id,mode:r.mode,status:"queued",rev:1,players:[...r.players],names:[...r.names],created:now(),exp:Math.min(now()+600000,s.exp,other.exp),inbox:[[],[]],signalSeq:[0,0],order:++order};
  if(rooms.has(id))throw Error('room_collision');rooms.set(id,next);r.next=id;r.rev++;for(const player of next.players){const ss=sessions.get(player);ss.room=id;ss.last=null;}advance();return view(next,k);
 }
 let issued={...state.issued};
 function run(a,b={},k){
  advance();const t=now(),minute=Math.floor(t/60000);
  if(a==="session"){if(issued.minute!==minute)issued={minute,n:0};if(++issued.n>60)return err("rate_limited");if(sessions.size>=160)return err("capacity");const tokenValue=token(32),key=digest(tokenValue);if(sessions.has(key))throw Error("token_collision");sessions.set(key,{exp:t+1800000,room:null,last:null,school:null,seen:t,minute,n:0});return ok({token:tokenValue});}
  k=digest(k);const s=sessions.get(k);if(!s||s.exp<=t)return err("invalid_session");if(s.minute!==minute){s.minute=minute;s.n=0;}if(++s.n>60)return err("rate_limited");s.seen=t;
  const r=active(s);
  if(a==="school"){if(live(r))return err("school_locked");const name=schools.get(b.schoolId);if(!name)return err("school_unavailable");abandon(s,k);s.school=name;return ok({schoolName:name});}
  if(a==="resume"){const last=rooms.get(s.last);return live(r)?view(r,k):last&&["finished","expired","cancelled"].includes(last.status)?view(last,k):ok({room:null,schoolName:s.school});}
  if(["rematch","rematch_cancel","rematch_withdraw"].includes(a))return rematch(rooms.get(b.roomId),k,s,a);
  if(a==="home"){if(live(r))close(r,"cancelled");abandon(s,k);advance();return ok({room:null,schoolName:s.school});}
  if(!s.school)return err("school_required");
  if(a==="random"){if(!live(r))abandon(s,k);return random(k,s);}
  if(a==="friend"){if(live(r))return err("already_in_room");abandon(s,k);return create(k,s,"friend");}
  if(a==="join"){const l=links.get(digest(b.invite));if(!l)return err("invite_unavailable");if(l.mode==="random"){if(!live(r))abandon(s,k);return random(k,s);}const target=rooms.get(l.room);if(!target||target.status!=="waiting")return err("invite_unavailable");if(live(r))return err("already_in_room");abandon(s,k);return pair(target,k,s);}
  if(a==="finish"){const done=rooms.get(b.roomId);if(done?.status==="finished"&&done.players.includes(k)&&s.last===done.id&&!live(r))return view(done,k);}
  if(!live(r)||r.id!==b.roomId)return err("room_unavailable");
  if(a==="recruit"){if(r.mode!=="random"||r.status!=="waiting"||t-r.created<15000)return err("invalid_transition");for(const [i,l] of links)if(l.room===r.id)links.delete(i);const invite=token(24);links.set(digest(invite),{room:r.id,mode:"random",exp:r.exp});return view(r,k,{invite});}
  if(a==="cancel"||a==="finish"){if(a==="finish"&&r.status!=="paired")return err("invalid_transition");close(r,a==="finish"?"finished":"cancelled");advance();return view(r,k);}
  if(r.status!=="paired")return err("invalid_transition");
  const i=r.players.indexOf(k);
  if(a==="signal_poll"){if(!Number.isSafeInteger(b.after)||b.after<0||b.after>64)return err("bad_request");if(b.after>r.signalSeq[i])return err('bad_request');r.inbox[i]=r.inbox[i].filter(x=>x.id>b.after);return ok({messages:r.inbox[i]});}
  if(a==="signal_send"){const m=b.message;let msg;
   if(m?.kind==="ice"&&typeof m.candidate?.candidate==="string"&&m.candidate.candidate.length<=4096){const c=m.candidate;if(c.sdpMid!=null&&(typeof c.sdpMid!=="string"||c.sdpMid.length>128)||c.sdpMLineIndex!=null&&(!Number.isInteger(c.sdpMLineIndex)||c.sdpMLineIndex<0||c.sdpMLineIndex>64))return err("bad_request");msg={kind:"ice",candidate:{candidate:c.candidate,sdpMid:c.sdpMid??null,sdpMLineIndex:c.sdpMLineIndex??null}};}
   else if(m?.kind===(i===0?"offer":"answer")&&m.description?.type===m.kind&&typeof m.description.sdp==="string"&&m.description.sdp.length<=65536)msg={kind:m.kind,description:{type:m.kind,sdp:m.description.sdp}};
   else return err("bad_request");
   const q=r.inbox[1-i];if(r.signalSeq[1-i]>=64)return err("queue_full");if(q.reduce((n,x)=>n+JSON.stringify(x).length,0)+JSON.stringify(msg).length>160000)return err("queue_full");const seq=++r.signalSeq[1-i];q.push({id:seq,message:msg});return ok({id:seq});
  }return err("bad_request");
 }
 return {run,snapshot:()=>({version:1,order,issued,sessions:[...sessions],rooms:[...rooms].map(([k,r])=>[k,{...r,...(r.votes?{votes:[...r.votes]}:{})}]),links:[...links],nonces:state.nonces})};
}

function emptyState(){return {version:1,order:0,issued:{minute:-1,n:0},sessions:[],rooms:[],links:[],nonces:[]};}
function verifyState(s){
 if(!s||s.version!==1||!Number.isSafeInteger(s.order)||s.order<0||!s.issued||!Array.isArray(s.sessions)||!Array.isArray(s.rooms)||!Array.isArray(s.links)||!Array.isArray(s.nonces)||s.sessions.length>160||s.rooms.length>500||s.links.length>500||s.nonces.length>1500)throw Error("state_invalid");
 const keys=new Set(),actors=new Set();let games=0,waiting=0;
 for(const [id,r] of s.rooms){if(keys.has(id)||r.id!==id||!Array.isArray(r.players)||r.players.length<1||r.players.length>2||new Set(r.players).size!==r.players.length||!["waiting","queued","paired","finished","cancelled","expired"].includes(r.status)||!Array.isArray(r.inbox)||r.inbox.length!==2||!Array.isArray(r.signalSeq)||r.signalSeq.length!==2)throw Error("room_invalid");keys.add(id);if(r.status==="paired")games++;if(["waiting","queued"].includes(r.status))waiting++;if(["waiting","queued","paired"].includes(r.status)){if(r.players.length!==(r.status==="waiting"?1:2))throw Error("member_invalid");for(const k of r.players){if(actors.has(k))throw Error("duplicate_actor");actors.add(k);}}}
 if(games>10||waiting>40)throw Error("capacity_invalid");return s;
}

async function casLobby({read,commit,clock,randomHex,hash,resolveSchool,wait},q){
 const bad=code=>({ok:false,code});
 const allowed=["session","school","random","friend","join","resume","recruit","cancel","finish","signal_send","signal_poll","home","rematch","rematch_cancel","rematch_withdraw"];
 if(!q||typeof q!=="object"||Array.isArray(q)||!allowed.includes(q.action))return bad("bad_request");
 const a=q.action,b=q.body??{};
 if(!b||typeof b!=="object"||Array.isArray(b))return bad("bad_request");
 if(a!=="session"&&!/^[a-f0-9]{64}$/.test(q.token||""))return bad("invalid_session");
 let clean={},schools=new Map();
 if(a==="school"){if(!/^[A-Z0-9]{7}$/.test(b.schoolId||""))return bad("school_unavailable");const s=await resolveSchool(b.schoolId);if(s?.eligible!==true||s.school_id!==b.schoolId||typeof s.school_name!=="string"||!s.school_name||s.school_name.length>120)return bad("school_unavailable");clean={schoolId:s.school_id};schools.set(s.school_id,s.school_name);}
 if(a==="join"){if(!/^[a-f0-9]{48}$/.test(b.invite||""))return bad("invite_unavailable");clean={invite:b.invite};}
 if(["recruit","cancel","finish","rematch","rematch_cancel","rematch_withdraw","signal_send","signal_poll"].includes(a)){if(!/^[a-f0-9]{48}$/.test(b.roomId||""))return bad("bad_request");clean={roomId:b.roomId,...(a==="signal_send"?{message:b.message}:a==="signal_poll"?{after:b.after}:{})};}
 const pool=[randomHex(24),randomHex(24)],fresh=randomHex(32);
 const values=[...pool,fresh,...(a==="session"?[]:[q.token]),...(a==="join"?[b.invite]:[])],hashed=new Map(await Promise.all(values.map(async v=>[v,await hash(v)])));
 for(let attempt=0;attempt<5;attempt++){
  const row=await read();if(!row||!Number.isSafeInteger(row.revision)||row.revision<0)return bad("unavailable");
  const state=verifyState(row.state);let cursor=0;
  const lobby=durableLobby({state,schools,now:clock,token:n=>n===32?fresh:pool[cursor++],digest:v=>{if(!hashed.has(v))throw Error("invalid_digest");return hashed.get(v);}});
  const result=lobby.run(a,clean,q.token),next=verifyState(lobby.snapshot());
  if(result.ok&&["random","resume"].includes(a)){let activeGames=0,waitingPlayers=0;for(const [,room] of next.rooms){if(room.status==="paired")activeGames++;else if(room.mode==="random"&&["waiting","queued"].includes(room.status))waitingPlayers+=room.players.length;}result.lobbyCounts={activeGames,waitingPlayers};}
  if(JSON.stringify(next).length>2000000)return bad("capacity");
  if(await commit(row.revision,next))return result;
  await wait(8+attempt*12);
 }
 return bad("busy");
}
export {casLobby};
