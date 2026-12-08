'use strict';
// Pure, narrow evidence: no arbitrary HTML, scripts, attributes, renames, or mode changes.
// A scope label supplied in candidate metadata is never proof.
const META=new Set(['release-info.json','release-candidate.json','development-roadmap.json','scripts/release-manager/candidate-source.json']);
const HEAD='<!DOCTYPE html>\n<html lang="ko">\n<head>\n';
const TAG=/^  <meta name="(naver-site-verification|google-site-verification)" content="([A-Za-z0-9_-]{16,128})" \/>\n/;
function isMetadataPaths(paths){
 return Array.isArray(paths)&&new Set(paths).size===paths.length&&paths.includes('index.html')&&paths.every(p=>p==='index.html'||META.has(p));
}
function ownershipTag(line){
 if(typeof line!=='string')return null;
 const m=line.match(TAG);
 if(!m||m[0]!==line||m[1]==='naver-site-verification'&&!/^[a-f0-9]{40}$/.test(m[2]))return null;
 return {name:m[1],line:m[0]};
}
function metadataOnly(paths,before,after){
 if(!isMetadataPaths(paths)||typeof before!=='string'||typeof after!=='string'||!before.startsWith(HEAD)||!after.startsWith(HEAD))return false;
 const rest=after.slice(HEAD.length);
 const first=rest.indexOf('\n');if(first<0)return false;
 const added=ownershipTag(rest.slice(0,first+1));
 if(!added||before.toLowerCase().includes(added.name)||after.toLowerCase().split(added.name).length!==2)return false;
 if(before.split('</head>').length!==2||after.split('</head>').length!==2)return false;
 return HEAD+rest.slice(first+1)===before;
}
module.exports={metadataOnly,isMetadataPaths,ownershipTag};
