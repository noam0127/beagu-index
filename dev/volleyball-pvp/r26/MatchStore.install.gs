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
function dispatchSheet({lock,store,clock,digest,request}){
 if(!lock.tryLock(1500))return {ok:false,code:"busy"};
 try{
 const t=clock(),s=verifyState(store.read());
 if(Math.abs(t-request.ts)>30000)return {ok:false,code:"request_expired"};
 const seen=s.nonces.filter(x=>x[1]>=t-60000);
 if(seen.some(x=>x[0]===request.nonce))return {ok:false,code:"request_replayed"};
 if(seen.length>=1500)return {ok:false,code:"busy"};
 s.nonces=[...seen,[request.nonce,t]];
 let i=0;const pool=request.random24.slice();
 const token=n=>{const raw=n===32?request.random32:pool[i++];if(typeof raw!=="string"||raw.length!==n*2||!/^[a-f0-9]+$/.test(raw))throw Error("random_unavailable");return raw;};
 const schools=new Map(request.action==="school"?[[request.body.schoolId,request.body.schoolName]]:[]);
 const lobby=durableLobby({now:()=>t,token,digest,schools,state:s});
 const answer=lobby.run(request.action,request.body,request.token),next=verifyState(lobby.snapshot());
 store.write(next); // return success only after complete durable commit
 return answer;
 }catch(e){return {ok:false,code:"unavailable"};}finally{lock.releaseLock();}
}
function parseTrustedRequest(raw,{clock,verify}){
 if(typeof raw!=="string"||raw.length>100000)throw Error("bad_request");
 const envelope=JSON.parse(raw);if(typeof envelope.payload!=="string"||typeof envelope.mac!=="string"||!/^[a-f0-9]{64}$/.test(envelope.mac)||!verify(envelope.payload,envelope.mac))throw Error("request_denied");
 const q=JSON.parse(envelope.payload),a=q.action,b=q.body;
 if(!["session","school","random","friend","join","resume","recruit","cancel","finish","signal_send","signal_poll","home","rematch","rematch_cancel","rematch_withdraw"].includes(a)||!b||typeof b!=="object"||Array.isArray(b)||!Number.isSafeInteger(q.ts)||Math.abs(clock()-q.ts)>30000||!/^[a-f0-9]{48}$/.test(q.nonce||"")||!Array.isArray(q.random24)||q.random24.length!==2||!q.random24.every(x=>/^[a-f0-9]{48}$/.test(x))||!/^[a-f0-9]{64}$/.test(q.random32||"")||(a!=="session"&&!/^[a-f0-9]{64}$/.test(q.token||"")))throw Error("bad_request");
 if(a==="school"&&(!/^[A-Z0-9]{7}$/.test(b.schoolId||"")||typeof b.schoolName!=="string"||!b.schoolName||b.schoolName.length>120))throw Error("school_unavailable");
 return q;
}
function sheetStore({readCells,atomicWrite,encode,decode}){
 const marker="BEAGU_PVP_R24_V1",size=20000,width=64;
 return {read(){const c=readCells();if(!Array.isArray(c)||c.length!==width+1||c[0]!==marker)throw Error("sheet_not_initialized");const raw=c.slice(1).join("");if(!raw||raw.length>size*width)throw Error("state_invalid");return verifyState(JSON.parse(decode(raw)));},write(s){const raw=encode(JSON.stringify(verifyState(s)));if(typeof raw!=="string"||!raw||raw.length>size*width)throw Error("state_capacity");const values=Array.from({length:width+1},(_,i)=>i===0?marker:raw.slice((i-1)*size,i*size));atomicWrite(values);}};
}
// R24 candidate only. Do not install in survey scripts. Requires Advanced Sheets service.
function pvpHex_(bytes){return bytes.map(b=>((b+256)%256).toString(16).padStart(2,"0")).join("");}
function pvpDigest_(value){return pvpHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value),Utilities.Charset.UTF_8));}
function pvpMac_(value,key){return pvpHex_(Utilities.computeHmacSha256Signature(value,key,Utilities.Charset.UTF_8));}
function pvpEqual_(a,b){if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
function pvpConfig_(){const p=PropertiesService.getScriptProperties(),id=p.getProperty("PVP_SPREADSHEET_ID"),sheet=p.getProperty("PVP_SHEET_ID"),secret=p.getProperty("PVP_GATEWAY_SECRET"),deny=p.getProperty("PVP_EXCLUDED_SHEET_IDS");if(p.getProperty("PVP_ENABLED")!=="true"||!id||!/^\d+$/.test(sheet||"")||!secret||secret.length<32||!deny||deny.split(",").map(s=>s.trim()).includes(id))throw Error("disabled");return {id,sheet:Number(sheet),secret};}
function pvpStore_(cfg){return sheetStore({readCells(){const sh=SpreadsheetApp.openById(cfg.id).getSheets().find(s=>s.getSheetId()===cfg.sheet);if(!sh||sh.getName()!=="PVP_R24_PRIVATE")throw Error("wrong_sheet");return sh.getRange(1,1,1,65).getValues()[0];},atomicWrite(values){Sheets.Spreadsheets.batchUpdate({requests:[{updateCells:{start:{sheetId:cfg.sheet,rowIndex:0,columnIndex:0},rows:[{values:values.map(stringValue=>({userEnteredValue:{stringValue}}))}],fields:"userEnteredValue"}}]},cfg.id);},encode(s){return Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(s,"application/json")).getBytes());},decode(s){return Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(s),"application/gzip")).getDataAsString("UTF-8");}});}
function doPost(e){let answer={ok:false,code:"unavailable"};try{const cfg=pvpConfig_(),q=parseTrustedRequest(e?.postData?.contents,{clock:Date.now,verify:(s,mac)=>pvpEqual_(pvpMac_(s,cfg.secret),mac)});answer=dispatchSheet({lock:LockService.getScriptLock(),store:pvpStore_(cfg),clock:Date.now,digest:pvpDigest_,request:q});}catch(e){}return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return ContentService.createTextOutput('{"ok":false,"code":"request_denied"}').setMimeType(ContentService.MimeType.JSON);}
// Manual setup only in a separately authorized private spreadsheet. No doPost initialization.
// Prepare marker + compressed empty snapshot offline, then enter into the dedicated row.
function pvpInitialRow_(){const v=Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(emptyState()),"application/json")).getBytes());return ["BEAGU_PVP_R24_V1",v,...Array(63).fill("")];}

function r26SetupConfig({boundId,expectedId,sheets,excluded,enabled,read}){
 if(enabled==="true")throw Error("must_remain_disabled");
 if(typeof boundId!=="string"||!boundId||boundId!==expectedId)throw Error("wrong_spreadsheet");
 if(!Array.isArray(sheets)||sheets.length!==1||sheets[0].id!==0||sheets[0].name!=="PVP_R24_PRIVATE"||sheets[0].columns!==65)throw Error("wrong_sheet");
 const deny=String(excluded||"").split(",").map(x=>x.trim()).filter(Boolean);
 if(!deny.length||deny.includes(boundId)||deny.some(x=>!/^[A-Za-z0-9_-]+$/.test(x)))throw Error("invalid_exclusions");
 const state=read();
 if(state.version!==1||state.order!==0||!Array.isArray(state.sessions)||state.sessions.length||!Array.isArray(state.rooms)||state.rooms.length||!Array.isArray(state.links)||state.links.length||!Array.isArray(state.nonces)||state.nonces.length||state.issued?.minute!==-1||state.issued?.n!==0)throw Error("initial_state_required");
 return {PVP_ENABLED:"false",PVP_SPREADSHEET_ID:boundId,PVP_SHEET_ID:"0",PVP_EXCLUDED_SHEET_IDS:[...new Set(deny)].join(",")};
}

// R26 installation helpers: run only in the bound script editor.
// These never write match data, set a gateway secret, or activate a web app.
function R26Setup(){
 const ss=SpreadsheetApp.getActiveSpreadsheet();
 if(!ss)throw Error("bound_spreadsheet_required");
 const ui=SpreadsheetApp.getUi(),p=PropertiesService.getScriptProperties();
 if(p.getProperty("PVP_ENABLED")==="true")throw Error("must_remain_disabled");
 const id=ui.prompt("매칭 전용 파일 확인","현재 매칭 전용 스프레드시트 URL의 /d/ 뒤 파일 ID를 입력하세요.",ui.ButtonSet.OK_CANCEL);
 if(id.getSelectedButton()!==ui.Button.OK)return;
 const ex=ui.prompt("조사자료 접근 차단","기존 조사 응답 스프레드시트의 파일 ID를 쉼표로 구분해 입력하세요. 매칭 시트 ID를 넣지 마세요.",ui.ButtonSet.OK_CANCEL);
 if(ex.getSelectedButton()!==ui.Button.OK)return;
 const lock=LockService.getScriptLock();if(!lock.tryLock(1500))throw Error("busy");
 try{
 const cfg=r26SetupConfig({boundId:ss.getId(),expectedId:id.getResponseText().trim(),sheets:ss.getSheets().map(s=>({id:s.getSheetId(),name:s.getName(),columns:s.getMaxColumns()})),excluded:ex.getResponseText(),enabled:p.getProperty("PVP_ENABLED"),read:()=>pvpStore_({id:ss.getId(),sheet:0}).read()});
 p.setProperties(cfg,false);
 console.log(JSON.stringify({ok:true,enabled:false,sessions:0,rooms:0,links:0}));
 }finally{lock.releaseLock();}
}
function r26BoundConfig_(){
 const p=PropertiesService.getScriptProperties(),ss=SpreadsheetApp.getActiveSpreadsheet(),id=p.getProperty("PVP_SPREADSHEET_ID"),deny=p.getProperty("PVP_EXCLUDED_SHEET_IDS");
 if(p.getProperty("PVP_ENABLED")!=="false"||!ss||ss.getId()!==id||p.getProperty("PVP_SHEET_ID")!=="0"||!deny||deny.split(",").map(x=>x.trim()).includes(id))throw Error("disabled_bound_config_required");
 return {id,sheet:0};
}
function R26Read(){
 const cfg=r26BoundConfig_(),lock=LockService.getScriptLock(),start=Date.now();
 if(!lock.tryLock(1500)){console.log(JSON.stringify({ok:false,code:"busy",start,end:Date.now()}));return;}
 try{const s=pvpStore_(cfg).read();console.log(JSON.stringify({ok:true,version:s.version,sessions:s.sessions.length,rooms:s.rooms.length,links:s.links.length,start,end:Date.now()}));}
 finally{lock.releaseLock();}
}
function R26Hold(){
 r26BoundConfig_();const lock=LockService.getScriptLock();
 if(!lock.tryLock(1500)){console.log(JSON.stringify({ok:false,code:"busy",at:Date.now()}));return;}
 try{console.log(JSON.stringify({phase:"locked",at:Date.now()}));Utilities.sleep(12000);}
 finally{lock.releaseLock();console.log(JSON.stringify({phase:"released",at:Date.now()}));}
}
