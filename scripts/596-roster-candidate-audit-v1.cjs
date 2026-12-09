'use strict';
// Offline candidate inspection only. No source authenticity, historical jurisdiction or release approval inferred.
function csvRows(text){
 if(typeof text!=='string')throw Error('INVALID_CSV');
 text=text.replace(/^\uFEFF/,'');
 const rows=[];let row=[],cell='',quoted=false,closed=false;
 const field=()=>{row.push(cell);cell='';closed=false;};
 const line=()=>{field();rows.push(row);row=[];};
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c===','){field();continue;}if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;line();continue;}
  if(closed)throw Error('INVALID_CSV_QUOTE');
  if(c==='"'){if(cell!=='')throw Error('INVALID_CSV_QUOTE');quoted=true;}else cell+=c;
 }
 if(quoted)throw Error('INVALID_CSV_QUOTE');
 if(row.length||cell||closed)line();
 return rows;
}
function inspectCandidate(text){
 const [head,...rows]=csvRows(text);if(!head)throw Error('MISSING_HEADERS');
 const norm=x=>x.replace(/\s+/g,'');
 const keys=['시도교육청','교육지원청','정보공시학교코드','학교명','학교급코드','분교여부','폐교여부','휴교여부'];
 const cols=keys.map(k=>{const hits=head.map(norm).map((x,i)=>x===k?i:-1).filter(i=>i>=0);if(hits.length!==1)throw Error('INVALID_HEADER:'+k);return hits[0];});
 const seen=new Set(),codes=[];let elementary=0,closed=0,paused=0,branch=0,missingScope=0,other=0,unknownStatus=0;
 for(const row of rows){
  if(row.length!==head.length)throw Error('INVALID_ROW_WIDTH');
  const [province,office,code,name,kind,b,c,h]=cols.map(i=>row[i].trim());
  if(!/^S[0-9]{9}$/.test(code)||!name||seen.has(code))throw Error('INVALID_OR_DUPLICATE_DISCLOSURE_CODE');
  seen.add(code);
  if(kind!=='02'){other++;continue;}elementary++;
  if(b==='Y')branch++;if(c==='Y')closed++;if(h==='Y')paused++;if(!province||!office)missingScope++;
  if([b,c,h].some(x=>!['Y','N'].includes(x)))unknownStatus++;
  codes.push(code);
 }
 return {counts:{rows:rows.length,elementary,other,closed,paused,branch,missingScope,unknownStatus,distinctDisclosureCodes:seen.size},codes,comparison_enabled:false,status:'CANDIDATE_ONLY'};
}
module.exports={csvRows,inspectCandidate};
