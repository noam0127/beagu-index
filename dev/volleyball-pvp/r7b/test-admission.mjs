import {admission} from './admission.mjs';
function verify(admission){
 let n=0,t=0;const check=x=>{if(!x)throw Error("assert "+(n+1));n++};const a=admission({now:()=>t});
 for(let i=1;i<=10;i++)check(a.request("m"+i,1000).status==="paired");
 check(a.running()===10);check(a.request("m11",1000).queuePosition===1);check(a.request("m12",1000).queuePosition===2);
 check(a.request("m11",1000).queuePosition===1);check(a.running()===10);
 check(!a.release("m11","finished"));check(a.release("m1"));check(a.get("m11").status==="paired");check(a.get("m12").queuePosition===1);check(a.running()===10);
 check(a.release("m12","cancelled"));check(a.get("m12").status==="cancelled");check(a.request("m13",100).queuePosition===1);
 t=100;check(a.get("m13").status==="expired");check(a.request("m14",2000).queuePosition===1);
 check(a.release("m2","cancelled"));check(a.get("m14").status==="paired");check(a.running()===10);
 t=1000;check(a.running()===1);check(a.request("m15",2000).status==="paired");
 const b=admission({now:()=>t,max:1,maxWaiting:1});check(b.request("a",2000).status==="paired");check(b.request("b",2000).status==="queued");check(b.request("c",2000)===null);check(b.release("a")&&b.get("b").status==="paired");return n;
}
console.log('PASS '+verify(admission)+' new assertions');
