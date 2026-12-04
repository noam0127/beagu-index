// Existing Lv.2 price hydration for the visible page; no new endpoint/table/RPC.
const idOK=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
export function selectSearchHousingIds(raw,ids,tier){
 if(raw===undefined)return {ids:[]};
 if(tier!==2)return {error:403};
 if(!Array.isArray(raw)||!raw.length||raw.length>20||new Set(raw).size!==raw.length||raw.some(id=>!idOK(id)||!ids.includes(id)))return {error:400};
 return {ids:raw};
}
export async function readSearchHousingPrices(admin,ids){
 const unavailable=()=>({housingPricesStatus:'UNAVAILABLE'});
 if(!Array.isArray(ids)||!ids.length||ids.length>20||ids.some(id=>!idOK(id))||new Set(ids).size!==ids.length)return unavailable();
 try{
  const {data,error}=await admin.from('beagu_lv1_school_sort_index').select('school_id,housing_price_won').eq('status','운영').in('school_id',ids).limit(20);
  if(error||!Array.isArray(data)||data.length>ids.length)return unavailable();
  const values=Object.create(null);
  for(const row of data){
   if(!row||!ids.includes(row.school_id)||Object.prototype.hasOwnProperty.call(values,row.school_id))return unavailable();
   const v=row.housing_price_won;
   values[row.school_id]=typeof v==='number'&&Number.isFinite(v)&&v>0?v:null;
  }
  return {housingPricesStatus:'OK',housingPrices:values};
 }catch{return unavailable();}
}
