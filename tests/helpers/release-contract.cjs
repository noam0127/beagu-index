'use strict';
// Feature introduction milestones; never enumerate future release labels.
// The common release preflight validates the roadmap and live ancestry separately.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const MILESTONES=Object.freeze({
  "manualEditionLv2": "v1.12.09",
  "representativePrivacy": "v1.12.09.3",
  "surveyDisclosure": "v1.11.22",
  "surveyCardMetadata": "v1.11.23.1",
  "publicAiGuide": "v1.12.11",
  "editorialPublication": "v1.14.07",
  "transferHome": "v1.14.05",
  "frozenOfficialGameSources": "v1.14.06",
  "publicDiscovery": "v1.14.01",
  "minimalHomeAndPrivateEditorialUi": "v1.15.13",
  "trustAndPrivateVisitCache": "v1.15.14"
});
function parts(v){assert.equal(typeof v,'string');assert.match(v,/^v\d+\.\d+\.\d+(?:\.\d+)?$/,'invalid release version');const a=v.slice(1).split('.').map(Number);assert.ok(a.every(Number.isSafeInteger),'invalid version component');while(a.length<4)a.push(0);return a;}
function compare(a,b){const x=parts(a),y=parts(b);for(let i=0;i<4;i++){if(x[i]!==y[i])return x[i]>y[i]?1:-1;}return 0;}
function hasFeature(key,version){assert.ok(Object.hasOwn(MILESTONES,key),'unknown feature '+key);return compare(version,MILESTONES[key])>=0;}
function validateCandidate(root=path.resolve(__dirname,'../..')){
 const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const info=read('release-info.json'),candidate=read('release-candidate.json'),roadmap=read('development-roadmap.json');
 parts(info.version);assert.equal(candidate.version,info.version);assert.equal(info.schema,1);assert.equal(info.environment,'candidate');assert.equal(info.commit,null);assert.equal(info.builtAt,null);assert.equal(info.deployedAt,null);
 assert.equal(typeof info.name,'string');assert.ok(info.name.trim());assert.equal(typeof candidate.summary,'string');assert.ok(candidate.summary.trim().length>=3&&candidate.summary.trim().length<=500);assert.ok(Array.isArray(info.changes)&&info.changes.length>0);
 assert.ok(Array.isArray(roadmap.versions));const matches=roadmap.versions.filter(v=>v.version===info.version);assert.equal(matches.length,1,'candidate must occur exactly once in roadmap');assert.equal(matches[0].name,info.name,'roadmap and candidate name mismatch');
 return info;
}
module.exports={MILESTONES,compare,hasFeature,validateCandidate};
