export async function boundedJson(message,maxBytes){
 const declared=message.headers.get("content-length");if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))throw Error("payload_too_large");
 if(!message.body)throw Error("invalid_body");
 const reader=message.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let bytes=0,raw="";
 try{for(;;){const x=await reader.read();if(x.done)break;bytes+=x.value.byteLength;if(bytes>maxBytes){await reader.cancel();throw Error("payload_too_large");}raw+=decoder.decode(x.value,{stream:true});}raw+=decoder.decode();return JSON.parse(raw);}finally{reader.releaseLock();}
}

