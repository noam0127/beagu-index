export function admission({now=()=>Date.now(),max=10,maxWaiting=40}={}){
 const rooms=new Map();let seq=0;
 const running=()=>[...rooms.values()].filter(x=>x.status==="paired").length;
 function advance(){for(const r of rooms.values())if(["queued","paired"].includes(r.status)&&r.expiresAt<=now())r.status="expired";
  for(const r of [...rooms.values()].filter(x=>x.status==="queued").sort((a,b)=>a.seq-b.seq)){if(running()>=max)break;r.status="paired";}}
 function get(id){advance();const r=rooms.get(id);if(!r)return null;return {...r,queuePosition:r.status==="queued"?[...rooms.values()].filter(x=>x.status==="queued"&&x.seq<=r.seq).length:null};}
 function request(id,expiresAt){advance();if(rooms.has(id))return get(id);if(!Number.isFinite(expiresAt)||expiresAt<=now())return null;
  if(running()>=max&&[...rooms.values()].filter(x=>x.status==="queued").length>=maxWaiting)return null;
  rooms.set(id,{id,status:"queued",seq:++seq,expiresAt});return get(id);}
 function release(id,reason="finished"){advance();const r=rooms.get(id);if(!r||!["queued","paired"].includes(r.status)||!["finished","cancelled"].includes(reason)||reason==="finished"&&r.status!=="paired")return false;r.status=reason;advance();return true;}
 return {request,get,release,running:()=>{advance();return running();}};
}
