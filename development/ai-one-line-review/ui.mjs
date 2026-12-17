// Integration adapter: caller must supply verified session and protected server endpoint.
export function createReviewUI({document:doc,getBatch,upgradeUrl="levels.html"}){
  if(!doc||typeof getBatch!=="function")throw Error("INVALID_REVIEW_UI_CONFIG");
  const entries=new Set(),idPattern=/^[A-Z0-9]{7}$/;
  let session="",level=0,epoch=0;
  const authorized=()=>Number.isInteger(level)&&level>=2&&/^[a-f0-9]{64}$/.test(session);
  function el(tag,cls,text){const n=doc.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;}
  function render(node,state,text){
    if(!node)return;
    node.dataset.state=state;
    node.replaceChildren(el("span","beagu-review-label","AI 한줄평"));
    if(state==="locked"){
      node.append(el("span","beagu-review-value","🔒 Lv.2부터 열람할 수 있어요."));
      const a=el("a","beagu-review-upgrade","레벨업");a.href=upgradeUrl;node.append(a);
    }else node.append(el("span","beagu-review-value",text||(
      state==="loading"?"한줄평 확인 중…":state==="error"?"한줄평을 불러오지 못했습니다.":"검증된 한줄평을 준비 중입니다."
    )));
  }
  function setSession(nextLevel,nextToken){
    epoch++;level=Number.isInteger(nextLevel)?nextLevel:0;session=typeof nextToken==="string"?nextToken:"";
    if(!authorized()){session="";level=0;}
    for(const e of entries)for(const node of e.nodes)render(node,authorized()?"loading":"locked");
  }
  function mount({schoolId,basicCard,detailName}){
    if(!idPattern.test(String(schoolId)))throw Error("INVALID_SCHOOL_ID");
    const nodes=[];
    if(basicCard){
      const n=el("section","beagu-ai-one-line beagu-ai-one-line-basic");
      const nested=[...basicCard.children].find(x=>x.classList.contains("school-detail"));
      if(nested)basicCard.insertBefore(n,nested);else basicCard.append(n);nodes.push(n);
    }
    if(detailName){
      const n=el("section","beagu-ai-one-line beagu-ai-one-line-detail");
      detailName.insertAdjacentElement("afterend",n);nodes.push(n);
    }
    const e={id:String(schoolId),nodes};entries.add(e);
    nodes.forEach(n=>render(n,authorized()?"loading":"locked"));
    return ()=>{entries.delete(e);nodes.forEach(n=>n.remove());};
  }
  async function refresh(){
    const serial=++epoch;if(!authorized())return;
    const token=session,all=[...new Set([...entries].map(e=>e.id))];
    const current=()=>serial===epoch&&token===session&&authorized();
    for(let i=0;i<all.length;i+=20){
      const ids=all.slice(i,i+20);
      if(!current())return;
      try{
        const data=await getBatch(ids,token);
        if(!current())return;
        if(!data||!Number.isInteger(data.level)||data.level<2){setSession(0,"");return;}
        for(const e of entries){
          if(!ids.includes(e.id))continue;
          const result=data.reviews?.[e.id];
          const ok=result?.status==="approved"&&typeof result.text==="string"&&
            [...result.text].length>=12&&[...result.text].length<=80&&!/[\r\n<>]/.test(result.text);
          e.nodes.forEach(n=>render(n,ok?"approved":"pending",ok?result.text:undefined));
        }
      }catch(_){
        if(!current())return;
        // Clear every visible value on an authorization/transport error; no stale private text.
        setSession(0,"");return;
      }
    }
  }
  return Object.freeze({mount,setSession,refresh,clear:()=>setSession(0,"")});
}
export function createProtectedBatchFetcher({endpoint,fetchImpl=fetch}){
  if(typeof endpoint!=="string"||!endpoint.startsWith("https://"))throw Error("INVALID_ENDPOINT");
  return async(schoolIds,token)=>{
    const response=await fetchImpl(endpoint,{method:"POST",cache:"no-store",credentials:"omit",
      headers:{"Content-Type":"application/json","X-Beagu-Session":token},
      body:JSON.stringify({action:"school_one_line_batch",schoolIds})});
    if(!response.ok)throw Error("REVIEW_UNAVAILABLE");
    return response.json();
  };
}
