export function reward(snapshot){
 if(snapshot?.phase!=="finished")return null;
 const p=snapshot.leftScore,c=snapshot.rightScore,t=snapshot.activeTenths;
 if(!Number.isSafeInteger(p)||!Number.isSafeInteger(c)||p<0||c<0||p>25||c>25||(p===25)===(c===25)||!Number.isSafeInteger(t)||t<0)return null;
 const delta=snapshot.effects?.power?.find(x=>x.side==="left")?.itemScore??0;if(!Number.isSafeInteger(delta))return null;
 const base=Math.max(0,p*100-c*50),victory=p===25,multiplier=victory?1+Math.floor((25-c)/5):1,survivalBonus=Math.min(900,Math.floor(t/10))*4;
 const normal=Math.max(0,base*multiplier+survivalBonus+delta),duelMultiplier=victory?2:1;
 return {player:p,opponent:c,activeTenths:t,base,multiplier,survivalBonus,itemScoreDelta:delta,normal,duelMultiplier,points:normal*duelMultiplier,victory};
}
export function localRewards(){
 const results=new Map();
 return {record(id,snapshot){if(typeof id!=="string"||!id)return null;if(results.has(id))return results.get(id);const x=reward(snapshot);if(!x)return null;const saved=Object.freeze({...x,matchId:id,previewOnly:true});results.set(id,saved);if(results.size>100)results.delete(results.keys().next().value);return saved;},get:id=>results.get(id)};
}
