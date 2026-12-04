export function recovery({controller,onState=()=>{}}){
 let busy=false;
 return async function leaveAndRecover(){
  if(busy)return false;busy=true;onState("recovering");
  try{
   const s=controller.state(),r=s.room;
   if(r&&["waiting","queued","paired"].includes(r.status)){
    const ok=await controller.run("cancel",{roomId:r.roomId});if(!ok){onState("cancel_unconfirmed");return false;}
   }
   controller.dispose();
   if(!await controller.run("resume")||controller.state().room&&["waiting","queued","paired"].includes(controller.state().room.status)){onState("recovery_unconfirmed");return false;}
   onState("choose_new_match");return true;
  }catch{onState("recovery_unconfirmed");return false;}finally{busy=false;}
 };
}
