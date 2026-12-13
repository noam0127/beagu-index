const {journalFactory,similarReceipt,anniversaryIndex,matchAnniversary}=require('../js/title-activity-journal-v1.js');
function testJournal(factory){
 const m=new Map();const store={get length(){return m.size},getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]};
 let now=Date.parse('2026-09-30T14:59:59Z'),hits=[],n=0;
 const c=factory(()=>store,()=>now,k=>hits.push(k));
 const eq=(v,w)=>{if(JSON.stringify(v)!==JSON.stringify(w))throw Error('assert '+JSON.stringify(v)+' !== '+JSON.stringify(w));n++;};
 eq(c.record('school','A123456'),true);eq(c.record('school','A123456'),false);eq(c.record('school','A123457'),true);eq(c.record('school','<bad>'),false);
 eq(c.record('office','부산\u001f동래교육지원청'),true);eq(c.record('province','부산\u001f'),true);eq(c.record('national','national'),true);
 eq(c.record('like','school:A123456'),true);eq(c.record('like','school:A123456'),false);eq(c.record('like','national:national'),true);
 eq(c.stats().all,{school:2,office:1,province:1,national:1,like:2,similar:0,anniversary:0});eq(c.stats().season,2025);eq(c.stats().visitDays,1);eq(hits,['school','office','province','national','like']);
 now+=2000;eq(c.record('school','A123456'),false);eq(c.stats().season,2026);eq(c.stats().current.school,1);eq(c.stats().all.school,2);eq(c.stats().streak,2);
 eq(c.setEnabled(false),true);eq(c.record('school','A123458'),false);eq(c.visit(),false);eq(c.clear(),true);eq(c.enabled(),false);eq(c.stats().all.school,0);eq(c.stats().visitDays,0);eq(c.setEnabled(true),true);eq(c.record('school','A123458'),true);eq(c.stats().all.school,1);
 const bad=factory(()=>{throw Error('storage disabled')},()=>now,()=>{throw Error('unexpected')});eq(bad.record('school','A123456'),false);eq(bad.enabled(),false);
 return n;
}
console.log('title activity journal assertions:',testJournal(journalFactory));

function testSimilar(make){
 const m=new Map(),store={setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k)||null,removeItem:k=>m.delete(k)};let t=1000,on=true,events=[],n=0;
 const r=make(()=>store,()=>t,()=>on,(k,id)=>{events.push([k,id]);return true;});
 const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('receipt '+JSON.stringify(a));n++;};
 eq(r.mark('bad'),false);eq(r.mark('A123456'),true);eq(r.consume('A123457'),false);eq(r.consume('A123456'),false);eq(events.length,0);
 eq(r.mark('A123456'),true);eq(r.consume('A123456'),true);eq(events,[['similar','A123456']]);eq(r.consume('A123456'),false);
 eq(r.mark('A123457'),true);t+=120001;eq(r.consume('A123457'),false);
 eq(r.mark('A123456'),true);on=false;eq(r.consume('A123456'),false);eq(r.mark('A123456'),false);on=true;eq(r.mark('A123456'),true);r.clear();eq(r.consume('A123456'),false);return n;
}
console.log('recommendation receipt assertions:',testSimilar(similarReceipt));

function testAnniversary({journalFactory,anniversaryIndex,matchAnniversary}){
 const m=new Map();const store={get length(){return m.size},getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]};
 let now=Date.parse('2026-12-12T14:59:59Z'),hits=[],n=0;
 const c=journalFactory(()=>store,()=>now,(...a)=>hits.push(a));const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('anniversary '+JSON.stringify(a)+' expected '+JSON.stringify(b));n++;};
 const raw={schema:1,source:'NEIS-schoolInfo-FOAS_MEMRD',reviewed:true,asOf:'2026-12-12',rows:[{schoolId:'A123456',schoolName:'합성초등학교',anniversary:'1996-12-13'},{schoolId:'A123457',schoolName:'윤년학교',anniversary:'2000-02-29'},{schoolId:'A123458',schoolName:'미확인학교',anniversary:'2026-02-30'},{schoolId:'A123459',schoolName:'설립일만',anniversary:'1999-12-13',founding:'1999-12-13'},{schoolId:'A123460',schoolName:'중복학교',anniversary:'2001-12-13'},{schoolId:'A123460',schoolName:'중복학교',anniversary:'2002-12-13'}]};
 const index=()=>anniversaryIndex(raw,()=>now);
 eq(index().size,2);eq(anniversaryIndex({...raw,reviewed:false},()=>now).size,0);eq(anniversaryIndex({...raw,source:'FOND_YMD'},()=>now).size,0);eq(anniversaryIndex({...raw,asOf:'2026-12-14'},()=>now).size,0);
 eq(c.celebrateAnniversary(index(),'A123456','합성초등학교'),false);now+=1000;
 eq(c.celebrateAnniversary(index(),'A123456','동명이교'),false);eq(c.celebrateAnniversary(index(),'A123458','미확인학교'),false);eq(c.celebrateAnniversary(index(),'A123460','중복학교'),false);
 eq(matchAnniversary(index(),'A123456','합성초등학교',()=>now),{id:'A123456',date:'2026-12-13',name:'합성초등학교'});
 eq(c.celebrateAnniversary(index(),'A123456','합성초등학교'),true);eq(c.celebrateAnniversary(index(),'A123456','합성초등학교'),false);eq(hits,[['anniversary','합성초등학교']]);eq(c.stats().all.anniversary,1);eq(c.stats().anniversaryVisits,1);eq(c.stats().seasonAnniversaryVisits,1);
 now+=86400000;c.visit();eq(c.stats().longestStreak,2);now+=86400000*2;c.visit();eq(c.stats().longestStreak,2);eq(c.stats().streak,1);
 now=Date.parse('2027-12-13T00:00:00Z');eq(c.celebrateAnniversary(index(),'A123456','합성초등학교'),true);eq(c.stats().all.anniversary,1);eq(c.stats().anniversaryVisits,2);eq(c.stats().seasonAnniversaryVisits,1);
 now=Date.parse('2027-02-28T00:00:00Z');eq(c.celebrateAnniversary(index(),'A123457','윤년학교'),false);
 now=Date.parse('2028-02-29T00:00:00Z');eq(c.celebrateAnniversary(index(),'A123457','윤년학교'),true);c.setEnabled(false);eq(c.celebrateAnniversary(index(),'A123457','윤년학교'),false);c.clear();eq(c.stats().anniversaryVisits,0);eq(c.stats().all.anniversary,0);eq(c.stats().longestStreak,0);return n;
}
console.log('anniversary assertions:',testAnniversary({journalFactory,anniversaryIndex,matchAnniversary}));
