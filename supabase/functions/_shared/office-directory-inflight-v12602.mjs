// Public office labels only. No completed cache, no quota, no school IDs.
export function createOfficeDirectoryInflight(admin){
 const pending=new Map();
 function read(region){
  if(typeof region!=='string'||region!==region.trim()||!/^[가-힣A-Za-z·\s]{2,24}$/.test(region))return Promise.reject(Error('INVALID_REGION'));
  const current=pending.get(region);if(current)return current;
  const task=Promise.resolve().then(async()=>{
   const {data,error}=await admin.from('beagu_lv1_office_directory').select('support_office').eq('sido_standard',region).order('support_office',{ascending:true}).limit(300);
   if(error||!Array.isArray(data)||data.length>300)throw Error('OFFICE_UNAVAILABLE');
   if(data.some(row=>!row||typeof row.support_office!=='string'||!row.support_office.trim()||row.support_office.length>100))throw Error('OFFICE_UNAVAILABLE');
   return Object.freeze([...new Set(data.map(row=>row.support_office))]);
  });
  pending.set(region,task);
  const clear=()=>{if(pending.get(region)===task)pending.delete(region);};
  void task.then(clear,clear);return task;
 }
 return Object.freeze({read});
}
