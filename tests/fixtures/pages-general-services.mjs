// Loaded only by the offline Deno integration test. No network or real tokens.
export const createClient=(_url,_key,_options)=>globalThis.fixtureDB;
export const createRemoteJWKSet=(_url)=>({});
export async function jwtVerify(token,_,options){
 if(token!=='fixture-worker'||options.issuer!=='https://token.actions.githubusercontent.com'||options.audience!=='beagu-release-worker')throw Error('fixture_invalid');
 return {payload:globalThis.fixtureClaims};
}
