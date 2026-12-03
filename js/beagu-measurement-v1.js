/* Fixed categories only. No URL, UA, IP or fingerprint is transmitted. */
(function(root){
'use strict';
const hosts={ 'chatgpt.com':'chatgpt','chat.openai.com':'chatgpt','gemini.google.com':'gemini','claude.ai':'claude','perplexity.ai':'perplexity','www.perplexity.ai':'perplexity','copilot.microsoft.com':'copilot'};
const tags={...hosts,chatgpt:'chatgpt',gemini:'gemini',claude:'claude',perplexity:'perplexity',copilot:'copilot'};
const own=new Set(['baeguindex.com','www.baeguindex.com']);
function classify(input={}){
 let source='direct',channel='none';
 try{
  const ref=input.referrer?new URL(input.referrer):null;
  const h=ref?.hostname.toLowerCase()||'';
  const tag=new URL(input.href||'https://baeguindex.com/').searchParams.get('utm_source')?.trim().toLowerCase()||'';
  const r=Object.hasOwn(hosts,h)?hosts[h]:null,t=Object.hasOwn(tags,tag)?tags[tag]:null;
  if(ref&&own.has(h)){source='internal';}
  else if(r&&t&&r!==t){source='unknown';}
  else if(r){source=r;channel='referrer';}
  else if(t&&!ref){source=t;channel='utm';}
  else if(ref){source='other';}
  else if(tag){source='unknown';}
 }catch{source='unknown';}
 const ua=String(input.ua||''),platform=String(input.platform||'');
 let os='unknown',device='unknown';
 if(/iPad|iPhone|iPod/i.test(ua)||(/Mac/i.test(platform)&&input.touch>1)){os='ios';device=/iPhone|iPod/i.test(ua)?'mobile':'tablet';}
 else if(/Android/i.test(ua)){os='android';device=/Mobile/i.test(ua)||input.mobile===true?'mobile':'tablet';}
 else if(/Windows/i.test(ua)||/Win/i.test(platform)){os='windows';device=/Windows Phone/i.test(ua)?'mobile':'desktop';}
 else if(/CrOS/i.test(ua)){os='chromeos';device='desktop';}
 else if(/Macintosh|Mac OS/i.test(ua)||/Mac/i.test(platform)){os='macos';device='desktop';}
 else if(/Linux/i.test(ua)||/Linux/i.test(platform)){os='linux';device=input.mobile===true?'mobile':'desktop';}
 else if(input.mobile===true||/Mobile/i.test(ua)){device='mobile';}
 return {source,channel,device,os};
}
function current(){
 const n=root.navigator||{},l=root.location||{},d=root.document||{};
 return classify({href:l.href,referrer:d.referrer,ua:n.userAgent,platform:n.platform,touch:n.maxTouchPoints,mobile:n.userAgentData?.mobile});
}
root.BeaguMeasurement=Object.freeze({classify,current});
})(typeof window==='object'?window:globalThis);
