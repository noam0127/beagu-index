import {DUEL_ENABLED,DUEL_LOBBY_ENDPOINT} from './config.mjs';
import {mountDuelPage} from './r21/page.mjs?v=20270101-volleyfun1';
import {makeBrowserLobby,timer} from './r27/gateway-http.mjs';
function chooseDuelAvailability({enabled,origin,rtc,dependencies}){
 return enabled===true&&origin==="https://baeguindex.com"&&rtc===true&&dependencies===true;
}
function bootDuel({doc,win,enabled,mountDuelPage,makeBrowserLobby,timer,endpoint}){
 const status=doc.getElementById("duel-unavailable"),surface=doc.getElementById("duel-surface");
 if(!status||!surface)throw Error("duel_dom_missing");
 const ready=chooseDuelAvailability({enabled,origin:win.location.origin,rtc:typeof win.RTCPeerConnection==="function",dependencies:typeof win.ArcadeSchoolPicker==="function"&&typeof win.ArcadeLeaderboard==="function"});
 if(!ready){surface.hidden=true;status.hidden=false;return {ready:false};}
 try{
  const picker=new win.ArcadeSchoolPicker("#arcade-school-picker"),ranking=new win.ArcadeLeaderboard("volleyball_25",null);
  const requestLobby=makeBrowserLobby({endpoint,fetcher:win.fetch.bind(win),makeTimeout:timer});
  const instance=mountDuelPage({doc,win,picker,ranking,requestLobby,enabled:true});
  surface.hidden=false;status.hidden=true;return {ready:true,instance};
 }catch{surface.hidden=true;status.hidden=false;return {ready:false};}
}
bootDuel({doc:document,win:window,enabled:DUEL_ENABLED,mountDuelPage,makeBrowserLobby,timer,endpoint:DUEL_LOBBY_ENDPOINT});
