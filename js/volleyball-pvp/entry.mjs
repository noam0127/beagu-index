import {DUEL_ENABLED} from './config.mjs';
function schoolRoute(id){return /^[A-Z0-9]{7}$/.test(id||"")?"teacher-volleyball-duel.html?school_id="+encodeURIComponent(id):"teacher-volleyball-duel.html";}
const link=document.getElementById("beagu-duel-entry");
if(link&&DUEL_ENABLED===true&&location.origin==="https://baeguindex.com"&&typeof window.RTCPeerConnection==="function"){
 link.hidden=false;link.addEventListener("click",()=>{link.href=schoolRoute(document.getElementById("arcade-school-picker")?.dataset.schoolId);});
}
