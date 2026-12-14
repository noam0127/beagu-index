(()=>{"use strict";
const el=id=>document.getElementById(id),section=el("adminInflowSection");if(!section)return;
const period=el("inflowPeriod"),reload=el("inflowReload"),status=el("inflowStatus"),summary=el("inflowTotals"),groups=el("inflowGroups"),details=el("inflowRows");
let mounted=false,seq=0,busy=false,controller=null;
if(typeof SUPABASE_URL!=="string")return;
const endpoint=SUPABASE_URL+"/functions/v1/beagu-link-inflow-v1";
const codePattern=/^d(?:00[1-9]|0[1-5][0-9]|06[0-9])$/;
const labels={"game-volley":"선생님배구","game-run":"험난한 교직생활 (웹)","game-other":"기타 내부 게임","ext-run09":"험난한 교직생활 0.9 원작","ext-run10":"험난한 교직생활 1.0 원작","ext-game":"기타 외부 게임","other":"기타 / 출처 미지정"};
const yearKeys=["2023","2024","2025","2026","mixed","unknown"];
const names={"2023":"2023년 구글 자료","2024":"2024년 구글 자료","2025":"2025년 구글 자료","2026":"2026년 구글 자료",mixed:"복수 연도",unknown:"연도 미확인",internal:"내부 게임",external:"외부 원작 게임",other:"기타 / 출처 미지정"};
const count=v=>Number.isSafeInteger(v)&&v>=0;
function row(parent,values){const tr=document.createElement("tr");for(const v of values){const td=document.createElement("td");td.textContent=String(v);tr.append(td);}parent.append(tr);}
function clear(){summary.textContent="—";groups.replaceChildren();details.replaceChildren();el("inflowSubmissions").textContent="미확인";}
function render(d,map){
 if(d?.period!==period.value||d.submission_status!=="not_attributed"||d.survey_submissions!==null||!Array.isArray(d.rows)||d.rows.length>76||map?.schema!==1)throw Error("invalid response");
 const years=map.documentYears;if(!years||Object.keys(years).length!==69||!Array.from({length:69},(_,i)=>"d"+String(i+1).padStart(3,"0")).every(k=>yearKeys.includes(years[k])))throw Error("invalid mapping");
 const totals=Object.fromEntries([...yearKeys,"internal","external","other"].map(k=>[k,[0,0]])),seen=new Set(),rows=[];
 let clicks=0,connections=0;
 for(const x of d.rows){
   if(!x||typeof x.source!=="string"||seen.has(x.source)||!count(x.clicks)||!count(x.survey_connections)||x.survey_connections>x.clicks)throw Error("invalid row");
   const isDoc=codePattern.test(x.source);if(!isDoc&&!Object.hasOwn(labels,x.source))throw Error("invalid source");
   seen.add(x.source);const k=isDoc?years[x.source]:x.source.startsWith("game-")?"internal":x.source.startsWith("ext-")?"external":"other";
   totals[k][0]+=x.clicks;totals[k][1]+=x.survey_connections;clicks+=x.clicks;connections+=x.survey_connections;
   rows.push([isDoc?x.source+" · "+names[k]:labels[x.source],x.clicks,x.survey_connections]);
 }
 if(!count(clicks)||!count(connections))throw Error("overflow");
 clear();summary.textContent=clicks.toLocaleString("ko-KR")+"건 · 설문 연결 "+connections.toLocaleString("ko-KR")+"건";
 for(const [k,v] of Object.entries(totals))row(groups,[names[k],...v]);
 for(const x of rows.sort((a,b)=>b[1]-a[1]))row(details,x);
 el("inflowSubmissions").textContent="출처별 실제 제출 확인 불가 · 기존 전체 조사 응답 통계와 별도";
}
async function load(){if(!mounted||busy)return;const n=++seq;busy=true;reload.disabled=period.disabled=true;clear();status.textContent="불러오는 중";controller=new AbortController();const timer=setTimeout(()=>controller?.abort(),12000);
 try{const {data,error}=await supabaseClient.auth.getSession();if(!mounted||n!==seq)return;if(error||!data?.session?.access_token)throw Error("session");
 const [r,m]=await Promise.all([fetch(endpoint,{method:"POST",cache:"no-store",credentials:"omit",headers:{"Content-Type":"application/json",apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({action:"admin_read",period:period.value}),signal:controller.signal}),fetch("/data/link-inflow-source-years-v1.json",{cache:"no-store",credentials:"omit",signal:controller.signal})]);if(!r.ok||!m.ok)throw Error("unavailable");const [d,map]=await Promise.all([r.json(),m.json()]);if(!mounted||n!==seq)return;render(d,map);status.textContent="집계 확인 · 연결 요청 기준 (고유 방문자 아님)";
 }catch{if(mounted&&n===seq){clear();status.textContent="유입 통계 확인 불가 · 기존 운영 통계는 유지됩니다.";}}finally{clearTimeout(timer);if(mounted&&n===seq){busy=false;reload.disabled=period.disabled=false;controller=null;}}}
function reset(){mounted=false;++seq;controller?.abort();controller=null;busy=false;section.hidden=true;clear();status.textContent="관리자 인증 후 표시됩니다.";reload.disabled=period.disabled=true;}
window.BeaguLinkInflowAdmin={mount(role){reset();if(!["owner","admin"].includes(role))return;mounted=true;section.hidden=false;void load();},reset};
reload.addEventListener("click",()=>void load());period.addEventListener("change",()=>void load());reset();
})();
