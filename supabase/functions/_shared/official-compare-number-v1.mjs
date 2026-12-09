// #596: official school metrics and comparison means are nonnegative numeric data.
// Do not let Number(null), Number(''), Number(false) or Number([]) fabricate zero.
export function officialCompareNumber(value,max=Number.MAX_VALUE){
  if(typeof value!=='number'&&(typeof value!=='string'||!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)))return null;
  const n=Number(value);
  return Number.isFinite(n)&&n>=0&&n<=max?n:null;
}
