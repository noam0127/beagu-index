// Draft client-side input checks only; never grants authentication.
// Server must independently validate, rate-limit, authorize and protect passwords.
export const REGIONS=Object.freeze(['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주','재외한국학교']);
export function validateAccountInput({mode,username,password,confirm,region}={}) {
 if(mode!=='signup'&&mode!=='login')return {ok:false,error:'잘못된 요청입니다.'};
 if(typeof username!=='string'||!/^[a-z0-9_]{4,24}$/.test(username))return {ok:false,error:'아이디는 영문 소문자, 숫자, 밑줄 4~24자로 입력해 주세요.'};
 if(typeof password!=='string'||[...password].length<12||new TextEncoder().encode(password).length>128)return {ok:false,error:'비밀번호는 12자 이상, UTF-8 128바이트 이하로 입력해 주세요.'};
 if(mode==='signup'&&password!==confirm)return {ok:false,error:'비밀번호가 일치하지 않습니다.'};
 if(mode==='signup'&&!REGIONS.includes(region))return {ok:false,error:'지역을 선택해 주세요.'};
 return {ok:true};
}
