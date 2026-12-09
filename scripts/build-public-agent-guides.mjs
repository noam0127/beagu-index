// Regenerate after editing a curated public guide. Use --check in CI.
import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const guides=["about.html","school-culture.html","teacher-transfer.html","work-environment.html","democratic-culture.html","research.html","methodology.html","faq.html","ai-guide.html","release-policy.html","levels.html","culture-reports.html"];
function decode(s){const named={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" ",middot:"·",ndash:"–",mdash:"—",lsquo:"‘",rsquo:"’",ldquo:"“",rdquo:"”"};return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,x)=>{if(x[0]==="#"){let n=x[1].toLowerCase()==="x"?parseInt(x.slice(2),16):parseInt(x.slice(1),10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):m;}return named[x]??m;});}
function guideDocument(path,html){
 const base="https://baeguindex.com/",canonical=base+path,title=decode(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]||"").trim(),main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
 if(!title||!main)throw Error("missing title/main "+path);
 let source=main;
 if(!["levels.html","release-policy.html","ai-guide.html","culture-reports.html"].includes(path)){const article=main.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);if(!article)throw Error("missing article "+path);source=article[1];}
 source=source.replace(/<!--[\s\S]*?-->/g,"").replace(/<(script|style|form|nav|footer|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi,"").replace(/<section\b[^>]*aria-labelledby="(?:beagu-question-title|beagu-public-qna-title)"[^>]*>[\s\S]*?<\/section>/gi,"").replace(/<div\b[^>]*id="beagu-published-reports"[^>]*>[\s\S]*?<\/div>/gi,"").replace(/<p\b[^>]*id="beagu-qna-count"[^>]*>[\s\S]*?<\/p>/gi,"").replace(/<label\b[^>]*>[\s\S]*?<\/label>/gi,"").replace(/<input\b[^>]*>/gi,"");
 const links=[];
 source=source.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi,(_,attrs,inner)=>{const label=decode(inner.replace(/<[^>]+>/g,"")).replace(/\s+/g," ").trim(),raw=attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];if(raw&&label){const href=decode(raw);let url=/^https?:\/\//i.test(href)?href:href.startsWith("#")?canonical+href:/^[a-z0-9/_-]+\.html(?:#[\w-]+)?$/i.test(href)?base+href.replace(/^\//,""):null;if(url&&!/(?:\/admin(?:[./-]|$)|\/school-report\.html|\/search-lv[12]\.html|\/data\/|\/functions\/)/i.test(url))links.push({label,url});}return inner;});
 const content=decode(source.replace(/<(h[1-6])\b[^>]*>/gi,(_,tag)=>"\n\n"+"#".repeat(Number(tag[1]))+" ").replace(/<summary\b[^>]*>/gi,"\n\n### ").replace(/<li\b[^>]*>/gi,"\n- ").replace(/<br\s*\/?>/gi,"\n").replace(/<\/(?:h[1-6]|summary|p|li|dt|dd|section|article|aside|div|details)>/gi,"\n").replace(/<[^>]+>/g,"")).split("\n").map(l=>l.replace(/[ \t\r]+/g," ").trim()).join("\n").replace(/\n{3,}/g,"\n\n").trim();
 if(content.length<100)throw Error("insufficient source "+path);
 return {schema:"beagu.public-content.v1",type:"public_guide",language:"ko-KR",publisher:"배구지수 (BAEGUINDEX)",title,canonical_url:canonical,representation:"agent",visibility:"public",content,references:[...new Map(links.map(x=>[x.url+"|"+x.label,x])).values()],interpretation_policy:"https://baeguindex.com/ai-guide.html",provenance:"공개 인간용 문서에서 직접 추출한 동일 내용. 별도 조사값이나 해석을 추가하지 않음."};
}
function guideMarkdown(d){return ["# "+d.title,"발행 주체: "+d.publisher,"인간용 원문: "+d.canonical_url,"공개 범위: public · "+d.language,"자료 해석 안내: "+d.interpretation_policy,d.provenance,"---",d.content,"## 원문에서 연결한 참고자료",...d.references.map(r=>"- "+r.label+": "+r.url)].join("\n\n")+"\n";}

function attachHumanCultureMagazineIndex(d){
 const index=JSON.parse(fs.readFileSync(path.join(root,'publications/human/index.json'),'utf8'));
 const magazine=JSON.parse(fs.readFileSync(path.join(root,'data/culture-magazine-v1.json'),'utf8'));
 if(index.audience!=='human'||magazine.visibility!=='human-public-only'||!Array.isArray(index.items)||!Array.isArray(magazine.studies))throw Error('human culture source guard');
 const own=index.items.filter(i=>i.audience==='human'&&i.category==='report'&&/^r\d{3}$/.test(i.slug));
 const reviewed=new Set(own.map(i=>i.slug));
 if(own.length!==30||magazine.studies.length!==9||Object.keys(magazine.teasers).some(k=>!reviewed.has(k)))throw Error('culture magazine index drift');
 d.content=d.content.replace(/자체발행 글을 불러오는 중입니다\./g,'').replace(/국내외 연구를 불러오는 중입니다\./g,'').trim();
 const ownLines=own.map(i=>'- '+i.title+' ('+i.published_at+') — '+magazine.teasers[i.slug]+'\n  https://baeguindex.com/culture-reports.html?article='+i.slug);
 const externalLines=magazine.studies.map(i=>{
  if(!/^https:\/\/[^\s]+$/.test(i.source_url)||!/^ext-[a-z0-9-]+$/.test(i.id))throw Error('invalid external public source');
  return '- '+i.title+' — '+i.publisher+' / '+i.source_title+' ('+i.source_date+')'+'\n  인간용 소개: https://baeguindex.com/culture-reports.html?source='+i.id+'\n  원문: '+i.source_url+'\n  해석 한계: '+i.reading_note;
 });
 d.content+='\n\n## 배구지수 직접 발행 · 공개 리포트 '+own.length+'편\n'+ownLines.join('\n')+'\n\n## 국내외 정부·학술 연구 소개 '+magazine.studies.length+'편\n'+externalLines.join('\n');
 for(const item of own)d.references.push({label:'배구지수 발행: '+item.title,url:'https://baeguindex.com/culture-reports.html?article='+item.slug});
 for(const item of magazine.studies)d.references.push({label:'외부 원문: '+item.source_title,url:item.source_url});
 d.provenance='공개 인간용 교직문화리포트 화면과 publications/human 공개 원고 및 data/culture-magazine-v1.json의 같은 공개 연구 소개 자료로 생성함. AI 전용 비공개 원고·응답은 포함하지 않음.';
}

const check=process.argv.includes('--check');
for(const p of guides){let html=fs.readFileSync(path.join(root,p),'utf8');if(html.includes('data-editorial-paused="true"')){if(!['faq.html','culture-reports.html'].includes(p))throw Error('unexpected paused guide '+p);html=fs.readFileSync(path.join(root,'publications/human/guide-sources',p),'utf8');}const d=guideDocument(p,html);if(p==='culture-reports.html')attachHumanCultureMagazineIndex(d);const slug=p.replace('.html','');for(const [ext,body] of [['json',JSON.stringify(d,null,2)+'\n'],['md',guideMarkdown(d)]]){const f=path.join(root,'agents',slug+'.'+ext);if(check){if(fs.readFileSync(f,'utf8')!==body)throw Error('Agent representation stale: '+f);}else fs.writeFileSync(f,body,'utf8');}}
console.log('Verified '+guides.length+' pairs of public guide representations');
