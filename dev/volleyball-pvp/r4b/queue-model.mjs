export function queueModel({schools,now,token}){
 const selected=new Map(),rooms=new Map(),active=new Map(),links=new Map();
 const fail=code=>({ok:false,code});
 function close(r,status){r.status=status;for(const a of r.actors)if(active.get(a)===r.id)active.delete(a);if(r.mode==="friend"||r.actors.length===1)for(const [k,l] of links)if(l.room===r.id)links.delete(k);}
 function sweep(){for(const r of rooms.values())if(["waiting","paired"].includes(r.status)&&r.exp<=now())close(r,"expired");for(const [k,l] of links)if(l.exp<=now())links.delete(k);}
 function view(r,a){return {ok:true,id:r.id,mode:r.mode,status:r.status,target:25,mySchool:r.names[r.actors.indexOf(a)],opponentSchool:r.names[r.actors.findIndex(x=>x!==a)]??null};}
 function newRoom(a,mode){const r={id:token(),mode,status:"waiting",actors:[a],names:[selected.get(a)],created:now(),exp:now()+600000};rooms.set(r.id,r);active.set(a,r.id);if(mode==="friend"){const k=token();links.set(k,{mode,room:r.id,owner:a,exp:r.exp});return {...view(r,a),invite:k};}return view(r,a);}
 function pair(r,a){r.actors.push(a);r.names.push(selected.get(a));r.status="paired";active.set(a,r.id);if(r.mode==="friend")for(const [k,l] of links)if(l.room===r.id)links.delete(k);return view(r,a);}
 function random(a){const r=rooms.get(active.get(a));if(r)return r.mode==="random"?view(r,a):fail("already_in_room");const waiting=[...rooms.values()].find(x=>x.mode==="random"&&x.status==="waiting");return waiting?pair(waiting,a):newRoom(a,"random");}
 function act(a,op,b={}){
  sweep();if(typeof a!=="string"||!a)return fail("invalid_session");
  if(op==="school"){if(active.has(a))return fail("school_locked");const s=schools.get(b.schoolId);if(!s?.eligible)return fail("school_unavailable");selected.set(a,s.name);return {ok:true,name:s.name};}
  if(!selected.has(a))return fail("school_required");
  const r=rooms.get(active.get(a));
  if(op==="random")return random(a);
  if(op==="friend")return r?fail("already_in_room"):newRoom(a,"friend");
  if(op==="join"){const l=links.get(b.invite);if(!l)return fail("invite_unavailable");if(l.owner===a)return fail("self_invite");if(l.mode==="random")return random(a);if(r)return fail("already_in_room");const f=rooms.get(l.room);return f?.status==="waiting"?pair(f,a):fail("invite_unavailable");}
  if(op==="resume")return r?view(r,a):{ok:true,room:null};
  if(!r||r.id!==b.roomId)return fail("room_unavailable");
  if(op==="recruit"){if(r.mode!=="random"||r.actors[0]!==a||r.status!=="waiting"||now()-r.created<15000)return fail("invalid_transition");for(const [k,l] of links)if(l.room===r.id)links.delete(k);const k=token();links.set(k,{mode:"random",owner:a,room:r.id,exp:r.exp});return {...view(r,a),invite:k};}
  if(op==="cancel"){close(r,"cancelled");return view(r,a);}
  return fail("bad_request");
 }
 return {act};
}
