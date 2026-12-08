import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildReports,html,attachNumericProvenance} from '../scripts/build-institution-reports.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const paths=['data/public-compare-school-directory-v1.json','data/public-2023-2025-school-records-v2.json','data/public-school-basics-2026-v1.json','data/research-stories-v1.json','data/regional-culture-stories-v1.json','data/history-participation-v12802.json'];
const data=paths.map(read);
const directory=data[0],history=data[1];
const known=new Set(Object.values(history.schoolIdsByYear).flat());
const added=directory.rows.find(r=>!known.has(r[0]))[0];
const cert={year:2026,scope:'public_valid_school_participation_v1',status:'complete',revision:'a'.repeat(32),schoolIds:[added]};
const percentiles=read('data/public-lv0-percentiles-v1.2.json');
const built=buildReports(...data,cert,'2026-12-08',percentiles);
assert.equal(built.manifest.targetYear,2027);
assert.equal(built.manifest.counts.school,directory.count);
assert.equal(built.manifest.recordedSchools,known.size+1);
assert.equal(built.manifest.unrecordedSchools,directory.count-known.size-1);
assert.ok(built.reports.some(r=>r.level==='school'&&!r.recordYears.length&&r.peerComparisonStatus==='group-comparison'));
assert.ok(built.reports.filter(r=>r.level==='school').every(r=>r.sections.some(s=>s.heading==='유사 학교 공개자료 비교')));
assert.ok(built.reports.filter(r=>r.level==='office').every(r=>r.sections.some(s=>s.heading==='유사 교육지원청 공개자료 비교')));
assert.equal(built.manifest.counts.province,17);
assert.equal(built.manifest.counts.ministry,1);
assert.equal(built.manifest.counts.national,1);
assert.equal(built.manifest.unmatched,0);
assert.equal(built.manifest.total,built.reports.length);
// The two historical analysis regions belong to one legally integrated education office.
const crosscheck=read('tests/fixtures/institution-office-name-crosscheck-20261208.json');
assert.equal(crosscheck.schema,'beagu.office-name-crosscheck.v1');
assert.equal(crosscheck.count,176);
assert.equal(crosscheck.rows.length,crosscheck.count);
assert.equal(new Set(crosscheck.rows.map(r=>r.region+'|'+r.directoryName)).size,crosscheck.count);
const expectedOffices=new Set(crosscheck.rows.map(r=>r.region+'|'+r.directoryName));
const officeReports=built.reports.filter(r=>r.level==='office');
assert.equal(officeReports.length,expectedOffices.size);
assert.ok(officeReports.every(r=>expectedOffices.has(r.region+'|'+r.name)));
const merged=built.reports.filter(r=>r.level==='province'&&['광주','전남'].includes(r.region));
assert.equal(merged.length,2);
assert.ok(merged.every(r=>r.name.includes('전남광주통합특별시교육청')&&r.sections.some(s=>s.heading==='2027년 행정체계와 분석 범위')&&r.sources.some(s=>s.url.includes('ordinSeq=2176285'))));
assert.ok(built.reports.find(r=>r.level==='province'&&r.region==='경기').sections.some(s=>s.heading==='2027년 관할 변경 대응'));
assert.ok(built.reports.filter(r=>['national','ministry'].includes(r.level)).every(r=>r.sections.some(s=>s.heading==='2027년 행정체계와 분석 범위')&&r.sections.some(s=>s.heading==='2027년 관할 변경 대응')));
const urls=new Set(built.reports.map(r=>r.canonical));
assert.equal(urls.size,built.reports.length);
for(const r of built.reports){
 assert.equal(r.targetYear,2027);
 assert.match(r.title,/^2027학년도 /);
 assert.match(r.key,/^[a-zA-Z0-9/-]+$/);
 assert.ok(r.sections.some(s=>s.heading==='2027학년도 실행 일정과 환류'&&s.body.length===5&&s.body.at(-1).includes('2028년')));
 assert.ok(r.sections.some(s=>s.heading.includes('배구지수')&&s.body.join(' ').includes('자발적')));
 assert.ok(r.links.every(l=>urls.has(l.url)));
 assert.ok(r.sources.length>=4);
 assert.equal(r.numericProvenance.schema,'beagu.numeric-provenance.v1');
 const catalogue=r.numericProvenance.catalog;
 for(const sect of r.sections){
  assert.equal(sect.provenance.length,sect.body.length);
  for(const p of sect.provenance){
   assert.ok(p.kind&&p.method&&p.sourceRefs.length);
   assert.ok(p.sourceRefs.every(id=>['label','url','dataset','version','method','limit'].every(k=>typeof catalogue[id]?.[k]==='string'&&catalogue[id][k].length>0)));
  }
 }
 for(const refs of Object.values(r.numericProvenance.fieldSources))assert.ok(refs.every(id=>catalogue[id]));
 const rendered=html(r);
 assert.ok(rendered.includes(r.canonical));
 assert.ok(rendered.includes('2027학년도'));
 assert.ok(rendered.includes('비공식 개선 제안'));
 assert.ok(!rendered.includes('service_role'));
 assert.ok(rendered.includes('수치별 출처·기준·산출 방법'));
 for(const sect of r.sections)for(const p of sect.provenance)for(const id of p.sourceRefs){
  assert.ok(rendered.includes('id="source-'+id+'"'));
  assert.ok(rendered.includes('href="#source-'+id+'"'));
 }
}
assert.throws(()=>buildReports(...data,{...cert,schoolIds:['ZZZZZZZ']},'2026-12-08',percentiles),/UNMATCHED_RECORDS/);
assert.throws(()=>buildReports(...data,{...cert,status:'pending'},'2026-12-08',percentiles),/CERTIFICATE_INVALID/);
assert.throws(()=>buildReports(...data,{...cert,schoolIds:[added,added]},'2026-12-08',percentiles),/CERTIFICATE_INVALID/);
const sample=built.reports.find(r=>r.name==='명주초등학교'&&r.region==='강원');
assert.ok(sample);
assert.ok(sample.sections.find(s=>s.heading==='학교의 기록과 진단 범위').provenance[0].sourceRefs.includes('B'));
assert.ok(sample.sections.find(s=>s.heading==='유사 학교 공개자료 비교').provenance.every(p=>p.sourceRefs.includes('P')));
assert.equal(sample.numericProvenance.catalog.C.version,cert.revision);
assert.ok(sample.numericProvenance.catalog.B.version.includes('schoolinfo-2026-certified-v1'));
assert.ok(sample.sections.find(s=>s.heading==='2027학년도 실행 일정과 환류').provenance.every(p=>p.kind==='proposal'));
const [d,h,b,re,reg,hist]=data;
assert.throws(()=>attachNumericProvenance({level:'school',sections:[{heading:'새 미검증 수치',body:['95%']} ]},{directory:d,history:h,basics:b,research:re,regional:reg,historical:hist,cert,percentiles}),/MISSING_NUMERIC_PROVENANCE_RULE/);
console.log('PASS institution reports 2027: synthetic certificate, coverage, links, calendar and fail-closed cases');
