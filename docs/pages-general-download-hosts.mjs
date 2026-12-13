// Exact, non-secret GitHub Actions redirect destinations observed for this repository.
// These hosts never receive a GitHub credential. An operator may narrow each list.
export const reviewed=Object.freeze([
 "productionresultssa0.blob.core.windows.net",
 "productionresultssa1.blob.core.windows.net",
 "productionresultssa10.blob.core.windows.net",
 "productionresultssa11.blob.core.windows.net",
 "productionresultssa12.blob.core.windows.net",
 "productionresultssa13.blob.core.windows.net",
 "productionresultssa14.blob.core.windows.net",
 "productionresultssa15.blob.core.windows.net",
 "productionresultssa16.blob.core.windows.net",
 "productionresultssa17.blob.core.windows.net",
 "productionresultssa18.blob.core.windows.net",
 "productionresultssa19.blob.core.windows.net",
 "productionresultssa2.blob.core.windows.net",
 "productionresultssa3.blob.core.windows.net",
 "productionresultssa30.blob.core.windows.net",
 "productionresultssa31.blob.core.windows.net",
 "productionresultssa32.blob.core.windows.net",
 "productionresultssa4.blob.core.windows.net",
 "productionresultssa5.blob.core.windows.net",
 "productionresultssa6.blob.core.windows.net",
 "productionresultssa7.blob.core.windows.net",
 "productionresultssa8.blob.core.windows.net",
 "productionresultssa9.blob.core.windows.net"
]);
export function allowedHosts(value){
 if(value===undefined)return [...reviewed];
 const list=value.split(',').map(h=>h.trim());
 if(!list.every(h=>reviewed.includes(h))||new Set(list).size!==list.length)throw Error('download_policy_invalid');
 return list;
}
