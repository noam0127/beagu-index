import fs from 'node:fs';
import {buildReports,html,assertNumericProvenance,verifyRenderedParagraphSources} from "../scripts/build-institution-reports.mjs";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const data=["data/public-compare-school-directory-v1.json","data/public-2023-2025-school-records-v2.json","data/public-school-basics-2026-v1.json","data/research-stories-v1.json","data/regional-culture-stories-v1.json","data/history-participation-v12802.json","data/public-lv0-percentiles-v1.2.json"].map(read);
const known=new Set(Object.values(data[1].schoolIdsByYear).flat());
const added=data[0].rows.find(r=>!known.has(r[0]))[0];
// Synthetic certificate for isolated public-output regression only.
const cert={year:2026,scope:"public_valid_school_participation_v1",status:"complete",revision:"a".repeat(32),schoolIds:[added]};
const b=buildReports(...data.slice(0,6),cert,"2026-12-12",data[6]);
function runRenderAudit(b,api){
 let reports=0,paragraphs=0,sources=0,source15=0,mutations=0;
 if(b.manifest.total!==6564)throw Error("unexpected public roster total");
 // Serialize independently, then read the rendered document from the JSON round-trip.
 for(const report of b.reports){
  const parsed=JSON.parse(JSON.stringify(report));
  const rendered=api.html(report);
  api.assertNumericProvenance(parsed);
  const a=api.verifyRenderedParagraphSources(parsed,rendered);
  if(!parsed.numericProvenance.catalog.AWM15||!parsed.sections.some(z=>z.provenance.some(p=>p.sourceRefs.includes("AWM15"))))throw Error("AWM15 missing "+report.key);
  reports++;paragraphs+=a.paragraphs;sources+=a.sources;source15++;
 }
 const report=b.reports.find(x=>x.level==="school"&&x.region==="경기");
 const rendered=api.html(report);
 const broken=[
  s=>s.replace('<small class="report-source-note">근거: ','<small class="report-source-note">누락: '),
  s=>s.replace(/(<a href="#source-)[^"]+/, '$1UNKNOWN'),
  s=>s.replace(/(<a href="#source-[^"]+">\[)[^\]]+/, '$1WRONG'),
  s=>s.replace(/(<div class="report-paragraph"><p>)[^<]*/, '$1변조된 본문'),
  s=>s.replace(/(<small class="report-source-note">근거: [\s\S]*? · )[^<]+/, '$1변조된 산출 근거'),
  s=>s.replace(/(<a class="report-source-url" href=")[^"]+/, '$1https://example.invalid'),
  s=>s.replace(/(<li id="source-[^"]+"><strong>\[[^<]+\] [^<]*<\/strong> · <a class="report-source-url" href="[^"]+">출처 페이지<\/a><br>자료: [^<]* · 기준\/판: )[^\n<]+/, '$1변조된 자료판'),
  s=>s.replace(/(<section><h2>)[^<]+/, '$1변조된 제목')
 ];
 for(const patch of broken){
  const x=patch(rendered);if(x===rendered)throw Error("mutation fixture did not change");
  let rejected=false;try{api.verifyRenderedParagraphSources(report,x)}catch(e){rejected=String(e).includes("REPORT_RENDERED_SOURCE_MISMATCH")}
  if(!rejected)throw Error("render mutation accepted");mutations++;
 }
 for(const patch of [r=>{r.sections[0].provenance[0].sourceRefs=[]},r=>{r.sections[0].provenance[0].sourceRefs=["UNKNOWN"]},r=>{r.numericProvenance.catalog.AWM15.version=""},r=>{r.sections[0].body[0]=null}]){
  const x=JSON.parse(JSON.stringify(report));patch(x);let rejected=false;try{api.assertNumericProvenance(x)}catch(e){rejected=String(e).includes("REPORT_NUMERIC_PROVENANCE_INVALID")}
  if(!rejected)throw Error("JSON mutation accepted");mutations++;
 }
 return {reports,paragraphs,sources,source15,mutations};
}
console.log(JSON.stringify(runRenderAudit(b,{html,assertNumericProvenance,verifyRenderedParagraphSources})));
