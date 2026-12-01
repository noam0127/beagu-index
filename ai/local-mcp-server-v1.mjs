import {readFileSync} from 'node:fs';
import {createSchoolSearch} from './public-school-search-v1.mjs';
import {createMcpHandler} from './public-school-mcp-v1.mjs';
const directory=JSON.parse(readFileSync(new URL('../data/public-compare-school-directory-v1.json',import.meta.url),'utf8'));
const handle=createMcpHandler(createSchoolSearch(directory));
const max=8192;
let pending=Buffer.alloc(0),discard=false;
const write=x=>{if(x!==null)process.stdout.write(JSON.stringify(x)+'\n')};
const invalid=()=>write({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}});
for await(const chunk of process.stdin){
 let start=0;
 while(start<chunk.length){
  const nl=chunk.indexOf(10,start),end=nl<0?chunk.length:nl;
  if(!discard){
   if(pending.length+end-start>max){pending=Buffer.alloc(0);discard=true;invalid();}
   else pending=Buffer.concat([pending,chunk.subarray(start,end)]);
  }
  if(nl>=0){
   if(!discard){
    try{write(handle(JSON.parse(pending.toString('utf8'))))}catch{invalid()}
   }
   pending=Buffer.alloc(0);discard=false;
  }
  start=nl<0?chunk.length:nl+1;
 }
}
