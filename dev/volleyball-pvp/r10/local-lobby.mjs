export function localLobby({now=()=>Date.now(),token,schools,maxGames=10,maxWaiting=40}){
 const sessions=new Map(),rooms=new Map(),links=new Map();
 let order=0;
 const err=code=>({ok:false,code}),ok=x=>({ok:true,...x});
 const active=s=>s.room&&rooms.get(s.room);
 const live=r=>r&&["waiting","queued","paired"].includes(r.status);
 function close(r,status){r.status=status;r.rev++;for(const k of r.players){const s=sessions.get(k);if(s?.room===r.id)s.room=null;}if(r.players.length===1||r.mode==="friend")for(const [k,l] of links)if(l.room===r.id)links.delete(k);r.inbox=[[],[]];}
 function advance(){const t=now();for(const r of rooms.values())if(live(r)&&(r.exp<=t||r.players.some(k=>!sessions.has(k)||sessions.get(k).exp<=t)))close(r,"expired");for(const [k,l] of links)if(l.exp<=t)links.delete(k);let count=[...rooms.values()].filter(r=>r.status==="paired").length;for(const r of [...rooms.values()].filter(r=>r.status==="queued").sort((a,b)=>a.order-b.order)){if(count>=maxGames)break;r.status="paired";r.rev++;r.exp=Math.min(t+25*60000,...r.players.map(k=>sessions.get(k).exp));count++;}}
 function view(r,k,extra={}){const i=r.players.indexOf(k);return ok({roomId:r.id,role:i===0?"host":"guest",mode:r.mode,status:r.status,revision:r.rev,target:25,mySchool:r.names[i],opponentSchool:r.names[1-i]??null,createdAt:r.created,expiresAt:r.exp,queuePosition:r.status==="queued"?[...rooms.values()].filter(x=>x.status==="queued"&&x.order<=r.order).length:null,...extra});}
 function create(k,s,mode){if([...rooms.values()].filter(r=>["waiting","queued"].includes(r.status)).length>=maxWaiting)return err("capacity");const id=token(24),r={id,mode,status:"waiting",rev:1,players:[k],names:[s.school],created:now(),exp:Math.min(now()+600000,s.exp),inbox:[[],[]]};rooms.set(id,r);s.room=id;if(mode==="friend"){const invite=token(24);links.set(invite,{room:id,mode,exp:r.exp});return view(r,k,{invite});}return view(r,k);}
 function pair(r,k,s){r.players.push(k);r.names.push(s.school);s.room=r.id;r.status="queued";r.order=++order;r.rev++;r.exp=Math.min(r.exp,s.exp);if(r.mode==="friend")for(const [i,l] of links)if(l.room===r.id)links.delete(i);advance();return view(r,k);}
 function random(k,s){const r=active(s);if(live(r))return r.mode==="random"?view(r,k):err("already_in_room");const w=[...rooms.values()].find(r=>r.mode==="random"&&r.status==="waiting");return w?pair(w,k,s):create(k,s,"random");}
 let issued={minute:-1,n:0};
 return (a,b={},k)=>{
  advance();const t=now(),minute=Math.floor(t/60000);
  if(a==="session"){if(issued.minute!==minute)issued={minute,n:0};if(++issued.n>60)return err("rate_limited");const tokenValue=token(32);sessions.set(tokenValue,{exp:t+1800000,room:null,school:null,minute,n:0});return ok({token:tokenValue});}
  const s=sessions.get(k);if(!s||s.exp<=t)return err("invalid_session");if(s.minute!==minute){s.minute=minute;s.n=0;}if(++s.n>60)return err("rate_limited");
  const r=active(s);
  if(a==="school"){if(live(r))return err("school_locked");const name=schools.get(b.schoolId);if(!name)return err("school_unavailable");s.school=name;return ok({schoolName:name});}
  if(a==="resume")return live(r)?view(r,k):ok({room:null,schoolName:s.school});
  if(!s.school)return err("school_required");
  if(a==="random")return random(k,s);
  if(a==="friend")return live(r)?err("already_in_room"):create(k,s,"friend");
  if(a==="join"){const l=links.get(b.invite);if(!l)return err("invite_unavailable");if(l.mode==="random")return random(k,s);const target=rooms.get(l.room);if(!target||target.status!=="waiting")return err("invite_unavailable");if(live(r))return err("already_in_room");return pair(target,k,s);}
  if(!live(r)||r.id!==b.roomId)return err("room_unavailable");
  if(a==="recruit"){if(r.mode!=="random"||r.status!=="waiting"||t-r.created<15000)return err("invalid_transition");for(const [i,l] of links)if(l.room===r.id)links.delete(i);const invite=token(24);links.set(invite,{room:r.id,mode:"random",exp:r.exp});return view(r,k,{invite});}
  if(a==="cancel"||a==="finish"){if(a==="finish"&&r.status!=="paired")return err("invalid_transition");close(r,a==="finish"?"finished":"cancelled");advance();return view(r,k);}
  if(r.status!=="paired")return err("invalid_transition");
  const i=r.players.indexOf(k);
  if(a==="signal_poll"){if(!Number.isSafeInteger(b.after)||b.after<0||b.after>64)return err("bad_request");return ok({messages:r.inbox[i].filter(x=>x.id>b.after)});}
  if(a==="signal_send"){const m=b.message;let msg;
   if(m?.kind==="ice"&&typeof m.candidate?.candidate==="string"&&m.candidate.candidate.length<=4096){const c=m.candidate;if(c.sdpMid!=null&&(typeof c.sdpMid!=="string"||c.sdpMid.length>128)||c.sdpMLineIndex!=null&&(!Number.isInteger(c.sdpMLineIndex)||c.sdpMLineIndex<0||c.sdpMLineIndex>64))return err("bad_request");msg={kind:"ice",candidate:{candidate:c.candidate,sdpMid:c.sdpMid??null,sdpMLineIndex:c.sdpMLineIndex??null}};}
   else if(m?.kind===(i===0?"offer":"answer")&&m.description?.type===m.kind&&typeof m.description.sdp==="string"&&m.description.sdp.length<=65536)msg={kind:m.kind,description:{type:m.kind,sdp:m.description.sdp}};
   else return err("bad_request");
   const q=r.inbox[1-i];if(q.length>=64)return err("queue_full");q.push({id:q.length+1,message:msg});return ok({id:q.length});
  }return err("bad_request");
 };
}
