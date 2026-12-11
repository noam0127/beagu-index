'use strict';
const assert=require('node:assert/strict');
const region=require('../js/region-personal-feed-v1.js');
const ids=['national','부산\u001f','부산\u001f부산광역시동래교육지원청','경남\u001f창원교육지원청'];
for(const id of ids)assert.ok(region.engagementId(id));
for(const id of ['서울','재외한국학교\u001f','경남\u001f창원교육지원청(마산센터)','부산\u001finvalid','unknown'])assert.equal(region.engagementId(id),false);
const many=Array.from({length:20},(_,i)=>'강원\u001f'+('가'.repeat(25))+i+'교육지원청');
const batches=region.engagementBatches([...ids,...ids,...many]);
assert.deepEqual(batches.flat(),[...ids,...many]);for(const b of batches){assert.ok(b.length<=6);assert.ok(new TextEncoder().encode(JSON.stringify({action:'region_engagement_state',regionIds:b})).length<=900);}
const result={canLike:true,regions:[{region_id:ids[0],likes:0,views:0,liked:false},{region_id:ids[1],likes:5,views:8,liked:true},{region_id:ids[2],likes:-1,views:4,liked:false},{region_id:ids[3],likes:3,views:2,liked:true},{region_id:ids[3],likes:4,views:3,liked:true},{region_id:'서울\u001f',likes:99,views:99,liked:true}]};
assert.deepEqual(region.engagementRows(result,ids),[{id:ids[0],likes:0,views:0,liked:false,canLike:true},{id:ids[1],likes:5,views:8,liked:true,canLike:true}]);
assert.equal(region.engagementRows({...result,canLike:false},ids)[1].liked,false);
assert.deepEqual(region.engagementRows({canLike:'true',regions:result.regions},ids),[]);
console.log('PASS region engagement: scope keys, byte-bounded batches, zero/malformed/duplicate/foreign result filtering');
