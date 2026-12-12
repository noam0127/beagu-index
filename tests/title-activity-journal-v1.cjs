const {journalFactory}=require('../js/title-activity-journal-v1.js');
function testJournal(factory){
 const m=new Map();const store={get length(){return m.size},getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]};
 let now=Date.parse('2026-09-30T14:59:59Z'),hits=[],n=0;
 const c=factory(()=>store,()=>now,k=>hits.push(k));
 const eq=(v,w)=>{if(JSON.stringify(v)!==JSON.stringify(w))throw Error('assert '+JSON.stringify(v)+' !== '+JSON.stringify(w));n++;};
 eq(c.record('school','A123456'),true);eq(c.record('school','A123456'),false);eq(c.record('school','A123457'),true);eq(c.record('school','<bad>'),false);
 eq(c.record('office','부산\u001f동래교육지원청'),true);eq(c.record('province','부산\u001f'),true);eq(c.record('national','national'),true);
 eq(c.record('like','school:A123456'),true);eq(c.record('like','school:A123456'),false);eq(c.record('like','national:national'),true);
 eq(c.stats().all,{school:2,office:1,province:1,national:1,like:2,similar:0});eq(c.stats().season,2025);eq(c.stats().visitDays,1);eq(hits,['school','office','province','national','like']);
 now+=2000;eq(c.record('school','A123456'),false);eq(c.stats().season,2026);eq(c.stats().current.school,1);eq(c.stats().all.school,2);eq(c.stats().streak,2);
 eq(c.setEnabled(false),true);eq(c.record('school','A123458'),false);eq(c.visit(),false);eq(c.clear(),true);eq(c.enabled(),false);eq(c.stats().all.school,0);eq(c.stats().visitDays,0);eq(c.setEnabled(true),true);eq(c.record('school','A123458'),true);eq(c.stats().all.school,1);
 const bad=factory(()=>{throw Error('storage disabled')},()=>now,()=>{throw Error('unexpected')});eq(bad.record('school','A123456'),false);eq(bad.enabled(),false);
 return n;
}
console.log('title activity journal assertions:',testJournal(journalFactory));
