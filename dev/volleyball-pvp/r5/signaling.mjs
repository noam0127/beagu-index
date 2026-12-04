export function signaling({member,now=()=>Date.now(),limit=60}){
 const buckets=new Map(),queues=new Map(),ordinal=new Map();
 const denied=code=>({ok:false,code});
 return function request(actor,room,op,data={}){
  const m=member(actor,room);if(!m||m.room!==room||m.actor!==actor||!["host","guest"].includes(m.role)||!["paired","ready"].includes(m.status)||m.expiresAt<=now())return denied("forbidden");
  if(!["send","poll","clear"].includes(op))return denied("bad_request");
  const key=room+":"+actor,min=Math.floor(now()/60000),b=buckets.get(key);
  const count=b?.min===min?b.count+1:1;buckets.set(key,{min,count});if(count>limit)return denied("rate_limited");
  const other=m.role==="host"?"guest":"host", own=room+":"+m.role, dest=room+":"+other;
  if(op==="clear"){return denied("unsupported");}
  if(op==="poll"){
   const after=data.after??0;if(!Number.isSafeInteger(after)||after<0)return denied("bad_request");
   return {ok:true,messages:(queues.get(own)||[]).filter(x=>x.id>after).map(x=>({id:x.id,message:x.message}))};
  }
  const msg=data.message;let clean;
  if(msg?.kind==="ice"&&typeof msg.candidate?.candidate==="string"&&msg.candidate.candidate.length<=4096){
   const c=msg.candidate; if(c.sdpMid!=null&&(typeof c.sdpMid!=="string"||c.sdpMid.length>128)||c.sdpMLineIndex!=null&&(!Number.isInteger(c.sdpMLineIndex)||c.sdpMLineIndex<0||c.sdpMLineIndex>64))return denied("bad_request");
   clean={kind:"ice",candidate:{candidate:c.candidate,sdpMid:c.sdpMid??null,sdpMLineIndex:c.sdpMLineIndex??null}};
  }else if(msg?.kind===(m.role==="host"?"offer":"answer")&&msg.description?.type===msg.kind&&typeof msg.description.sdp==="string"&&msg.description.sdp.length<=65536){
   clean={kind:msg.kind,description:{type:msg.kind,sdp:msg.description.sdp}};
  }else return denied("bad_request");
  const q=queues.get(dest)||[];if(q.length>=64)return denied("queue_full");
  const id=(ordinal.get(dest)||0)+1;ordinal.set(dest,id);q.push({id,message:clean});queues.set(dest,q);return {ok:true,id};
 };
}
