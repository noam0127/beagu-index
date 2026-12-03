// Independent in-memory reference model. NOT a production service.
export function createLobby({now=()=>Date.now(), token=()=>Array.from(globalThis.crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,"0")).join("")}={}){
  const rooms=new Map(), invites=new Map(), active=new Map();
  const fail=code=>({ok:false,code});
  const ttl=10*60*1000;
  function close(r,status){r.status=status;invites.delete(r.invite);for(const p of [r.host,r.guest])if(p&&active.get(p.id)===r.id)active.delete(p.id);}
  function expire(r){if(r&&["waiting","paired","ready"].includes(r.status)&&now()>=r.expiresAt)close(r,"expired");return r;}
  function roomFor(actor){return expire(rooms.get(active.get(actor)));}
  function validActor(actor){return typeof actor==="string"&&actor.length>0&&actor.length<=128;}
  function view(r,actor){return {ok:true,roomId:r.id,status:r.status,role:r.host.id===actor?"host":"guest",target:25,mode:"friend",expiresAt:r.expiresAt,hostReady:r.host.ready,guestReady:!!r.guest?.ready};}
  function create(actor){
    if(!validActor(actor))return fail("invalid_session");
    const old=roomFor(actor);if(old&&active.has(actor))return fail("already_in_room");
    const id=token(),invite=token();if(typeof id!=="string"||typeof invite!=="string"||!/^[a-f0-9]{48}$/.test(id)||!/^[a-f0-9]{48}$/.test(invite)||id===invite||rooms.has(id)||invites.has(invite)||rooms.has(invite)||invites.has(id))return fail("token_error");
    const r={id,invite,status:"waiting",host:{id:actor,ready:false},guest:null,expiresAt:now()+ttl};
    rooms.set(id,r);invites.set(invite,id);active.set(actor,id);return {...view(r,actor),invite};
  }
  function join(actor,invite){
    if(!validActor(actor))return fail("invalid_session");
    const r=expire(rooms.get(invites.get(invite)));
    if(!r||r.status!=="waiting")return fail("invite_unavailable");
    if(r.host.id===actor)return fail("self_invite");
    roomFor(actor);if(active.has(actor))return fail("already_in_room");
    r.guest={id:actor,ready:false};r.status="paired";invites.delete(invite);active.set(actor,r.id);return view(r,actor);
  }
  function member(actor,id){
    if(!validActor(actor))return null;
    const r=expire(rooms.get(id));return r&&(r.host.id===actor||r.guest?.id===actor)?r:null;
  }
  function status(actor,id){const r=member(actor,id);return r?view(r,actor):fail("room_unavailable");}
  function ready(actor,id,value){
    const r=member(actor,id);if(!r||!["paired","ready"].includes(r.status)||typeof value!=="boolean")return fail("not_readyable");
    (r.host.id===actor?r.host:r.guest).ready=value;r.status=r.host.ready&&r.guest.ready?"ready":"paired";return view(r,actor);
  }
  function cancel(actor,id){const r=member(actor,id);if(!r||!["waiting","paired","ready"].includes(r.status))return fail("not_cancellable");close(r,"cancelled");return view(r,actor);}
  function sweep(){let removed=0;for(const [id,r] of rooms){expire(r);if(["expired","cancelled"].includes(r.status)&&now()>=r.expiresAt+ttl){rooms.delete(id);removed++;}}return removed;}
  return Object.freeze({create,join,status,ready,cancel,sweep});
}
