/* v1.27.00 R3 isolated candidate. Not loaded until database + Edge Function source contract is approved. No URL or raw search term is returned or persisted. */
(function(root){
'use strict';
function classifySource(input={}){
 const host=typeof input.host==="string"?input.host.toLowerCase():"";
 const path=typeof input.path==="string"?input.path:"";
 const tag=typeof input.tag==="string"?input.tag.trim().toLowerCase():"";
 const hasRef=input.hasRef===true||host!=="";
 const groups={
  google_forms:["forms.gle","forms.google.com"],google_docs:["docs.google.com","drive.google.com"],
  google_search:["google.com","www.google.com","google.co.kr","www.google.co.kr"],
  naver_search:["search.naver.com","m.search.naver.com"],daum_search:["search.daum.net","m.search.daum.net"],
  bing_search:["bing.com","www.bing.com"],chatgpt:["chatgpt.com","chat.openai.com"],gemini:["gemini.google.com"],
  claude:["claude.ai"],perplexity:["perplexity.ai","www.perplexity.ai"],copilot:["copilot.microsoft.com"],
  youtube:["youtube.com","www.youtube.com","m.youtube.com","youtu.be"],
  indischool:["indischool.com","www.indischool.com"],kakao:["kakao.com","talk.kakao.com","open.kakao.com"],
  instagram:["instagram.com","www.instagram.com","l.instagram.com"],facebook:["facebook.com","www.facebook.com","m.facebook.com","l.facebook.com"]};
 const own=["baeguindex.com","www.baeguindex.com"];
 const tags={google_forms:"google_forms",google_docs:"google_docs",google:"google_search",google_search:"google_search",naver:"naver_search",naver_search:"naver_search",daum:"daum_search",bing:"bing_search",chatgpt:"chatgpt",gemini:"gemini",claude:"claude",perplexity:"perplexity",copilot:"copilot",youtube:"youtube",indischool:"indischool",kakao:"kakao",kakaotalk:"kakao",instagram:"instagram",facebook:"facebook"};
 if(input.invalid===true)return {source:"unknown",channel:"none"};
 if(own.includes(host))return {source:"internal",channel:"none"};
 const r=host==="docs.google.com"&&/^\/forms(?:\/|$)/.test(path)?"google_forms":Object.keys(groups).find(k=>groups[k].includes(host))||null;
 const t=Object.hasOwn(tags,tag)?tags[tag]:null;
 if(r&&t&&r!==t){
  if(r==="google_docs"&&t==="google_forms"&&host==="docs.google.com"&&(path===""||path==="/"))return {source:"google_forms",channel:"utm"};
  return {source:"unknown",channel:"none"};
 }
 if(r)return {source:r,channel:"referrer"};
 if(t&&!hasRef)return {source:t,channel:"utm"};
 if(hasRef)return {source:"other",channel:"none"};
 if(tag)return {source:"unknown",channel:"none"};
 return {source:"direct",channel:"none"};
}
function classifyUrls(input={}){
 try{
  const ref=input.referrer?new URL(input.referrer):null;
  const page=new URL(input.href||"https://baeguindex.com/");
  if(ref&&!["http:","https:"].includes(ref.protocol))return classifySource({invalid:true});
  return classifySource({host:ref?.hostname||"",path:ref?.pathname||"",hasRef:!!ref,tag:page.searchParams.get("utm_source")||""});
 }catch{return classifySource({invalid:true});}
}
const api=Object.freeze({classifySource,classifyUrls});
if(typeof module==="object"&&module.exports)module.exports=api;else root.BeaguTrafficSource127=api;
})(typeof window==="object"?window:globalThis);
