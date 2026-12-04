export function budget({players,seconds=600,hz=20,signals=24,pollSeconds=2,setupSeconds=30,relayShare=0,packetBytes=160}){
 if(![players,seconds,hz,signals,pollSeconds,setupSeconds,relayShare,packetBytes].every(Number.isFinite)||players<0||!Number.isInteger(players)||seconds<=0||hz<=0||signals<0||pollSeconds<=0||setupSeconds<0||relayShare<0||relayShare>1||packetBytes<=0)throw Error("invalid_budget");
 const matches=Math.floor(players/2),active=matches*2;
 return {matches,active,realtimeMessages:active*hz*seconds*2,peerSignalRequests:active*(signals+Math.ceil(setupSeconds/pollSeconds)),peerGameplayServerMessages:0,estimatedRelayBytes:active*hz*seconds*packetBytes*2*relayShare};
}
