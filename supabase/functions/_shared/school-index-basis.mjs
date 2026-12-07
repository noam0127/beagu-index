export function indexBasisFor(value){
 if(!value||typeof value!=='object')return null;
 const {edition,asOf}=value;
 if(typeof edition!=='string'||!/^2026:[1-9]\d*:[1-9]\d*$/.test(edition)||typeof asOf!=='string'||!/^2026-\d{2}-\d{2}$/.test(asOf))return null;
 const time=Date.parse(asOf+'T00:00:00Z');
 if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==asOf)return null;
 return {edition,asOf};
}
export function registeredIndex(row,basis){
 if(!row||!basis||typeof row._indexSourceRow!=='number'||!Number.isSafeInteger(row._indexSourceRow))return null;
 const [,first,count]=basis.edition.split(':').map(Number);
 if(!Number.isSafeInteger(first)||!Number.isSafeInteger(count)||count<1||count>7000||
    !Number.isSafeInteger(first+count-1)||row._indexSourceRow<first||row._indexSourceRow>=first+count)return null;
 const value=row.percentile;
 return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?value:null;
}
