// Editor-only helpers. Never deploy as an HTTP endpoint. No state writes.
// R24 MatchStore.gs must be in the same dedicated script project.
// PVP_ENABLED must remain false during preparation.
function pvpR25ReadOnly_(){
 const p=PropertiesService.getScriptProperties();
 if(p.getProperty("PVP_ENABLED")==="true")throw Error("must_remain_disabled");
 const id=p.getProperty("PVP_SPREADSHEET_ID"),rawSheet=p.getProperty("PVP_SHEET_ID"),deny=p.getProperty("PVP_EXCLUDED_SHEET_IDS");
 if(!id||!/^\d+$/.test(rawSheet||"")||!deny||deny.split(",").map(s=>s.trim()).includes(id))throw Error("invalid_target");
 const lock=LockService.getScriptLock();
 if(!lock.tryLock(1500))return {ok:false,code:"busy"};
 try{const state=pvpStore_({id,sheet:Number(rawSheet)}).read();return {ok:true,version:state.version,sessions:state.sessions.length,rooms:state.rooms.length,links:state.links.length};}
 finally{lock.releaseLock();}
}
function pvpR25HoldTest_(){
 if(PropertiesService.getScriptProperties().getProperty("PVP_ENABLED")==="true")throw Error("must_remain_disabled");
 const lock=LockService.getScriptLock();
 if(!lock.tryLock(1500))return {ok:false,code:"busy"};
 try{Utilities.sleep(8000);return {ok:true};}finally{lock.releaseLock();}
}
