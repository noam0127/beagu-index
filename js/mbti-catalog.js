/* Shared type vocabulary only; no navigation or page routing. */
(function(root){'use strict';
 const groups=[['NT','분석형'],['NF','이상형'],['SJ','안정형'],['SP','자유형']];
 const names={INTJ:'전략가 학교',INTP:'연구자 학교',ENTJ:'추진자 학교',ENTP:'개척자 학교',INFJ:'교육철학자 학교',INFP:'꿈꾸는 교실 학교',ENFJ:'공동체 리더 학교',ENFP:'영감을 주는 학교',ISTJ:'원칙주의자 학교',ISFJ:'따뜻한 울타리 학교',ESTJ:'운영 전문가 학교',ESFJ:'한마음 학교',ISTP:'실무 전문가 학교',ISFP:'소확행 학교',ESTP:'행동파 학교',ESFP:'활력 충전 학교'};
 const validType=t=>typeof t==='string'&&Object.prototype.hasOwnProperty.call(names,t);
 const validSchool=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
 const group=t=>validType(t)?(t[1]==='N'?t.slice(1,3):t[1]+t[3]):null;
 const axes={E:'폭넓은 교류',I:'독립적인 업무 관계',S:'검토 후 도입',N:'새로운 방식 먼저 시도',T:'관리자 위임 중심',F:'구성원 합의 중심',J:'공동 운영',P:'교사별 운영'};
 const api=Object.freeze({groups,names:Object.freeze(names),group,validSchool,validType});if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguMBTICatalogCandidate=api;
})(typeof window==='object'?window:globalThis);
