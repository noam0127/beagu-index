export function recruitment({room,invite,origin="https://baeguindex.com",now=Date.now(),waitingSince,delay=15000}){
  if(!room||room.mode!=="random"||room.role!=="host"||room.status!=="waiting"||room.target!==25||!Number.isFinite(room.expiresAt)||room.expiresAt<=now||!Number.isFinite(waitingSince)||now-waitingSince<delay)return null;
  if(typeof invite!=="string"||!/^[0-9a-f]{48}$/.test(invite))return {action:"request_recruit_invite",roomId:room.roomId};
  if(origin!=="https://baeguindex.com")return null;
  const link=origin+"/teacher-volleyball.html#invite="+invite;
  return {action:"copy_recruitment",link,message:"🏐 선생님 배구 1:1 대결하실 선생님!\n25점 선취 · 승리 포인트 2배 예정\n참가 링크: "+link};
}
