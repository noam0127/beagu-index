export function bindSchool({picker,selectSchool,state,onError=()=>{},onUpdate=()=>{}}){
 if(!picker||typeof picker.get!=="function"||typeof picker.setLocked!=="function")throw Error("picker_contract");
 const prev=picker.onChange,prevRequest=picker.onRequestChange;let serial=0,disposed=false,selectedId=null,pending=false;
 const active=()=>["waiting","queued","paired"].includes(state().room?.status);
 const sync=()=>{if(!disposed)picker.setLocked(active()||pending);};
 function valid(s){return s?.eligible===true&&typeof s.school_id==="string"&&s.school_id.length>0&&s.school_id.length<=128;}
 async function changed(s){
  if(disposed)return false;
  if(active()||pending){sync();return false;}
  const ticket=++serial;selectedId=null;onUpdate(null);
  if(typeof prev==="function")prev.call(picker,s);
  if(!valid(s)){sync();return false;}
  pending=true;sync();
  try{const ok=await selectSchool(s.school_id);
   if(disposed||ticket!==serial||picker.get()?.school_id!==s.school_id)return false;
   if(ok){selectedId=s.school_id;onUpdate(selectedId);}else onError("school_unavailable");
   return !!ok;
  }catch{if(!disposed)onError("school_unavailable");return false;}
  finally{pending=false;sync();}
 }
 function changeRequest(){if(active()||pending){onError("leave_room_first");return;}if(typeof prevRequest==="function")prevRequest.call(picker);else picker.resetForChange();}
 picker.onChange=changed;picker.onRequestChange=changeRequest;
 return {sync,ready:()=>!disposed&&!pending&&selectedId!==null&&picker.get()?.school_id===selectedId,selectCurrent:()=>changed(picker.get()),dispose(){disposed=true;serial++;if(picker.onChange===changed)picker.onChange=prev;if(picker.onRequestChange===changeRequest)picker.onRequestChange=prevRequest;if(!active()&&!pending)picker.setLocked(false);}};
}
