const assert=require('node:assert/strict');
const qr=require('../js/beagu-school-survey-qr-v13508.js');
// Reference matrices generated independently using QR byte mode, version 3-L, mask 0.
const golden={
  "1234567": "1fc46f7f,10483741,1752305d,1748745d,1749e25d,1047b341,1fd5557f,00119d00,1df0abc4,00380d49,035590e7,1e2dfc02,12d4b9cb,0d2c1dc9,13f08d3b,0993f90a,0f70bbcb,00901ccd,124519b3,0e2bbaea,1178cbf0,00145917,1fdc135b,105ced18,1754f9f1,1744d435,17515739,1050df32,1fd8ff53",
  "ABC1234": "1fc46f7f,10483741,1752305d,1748745d,1749e25d,1046b341,1fd5557f,00139d00,1df0abc4,12080d49,15c490e7,0b3cfc02,0574b9cb,0c0c1dc9,1cd18d3b,1300f90a,0fe0bbcb,008c1ccd,167819b3,0f82baea,10c0cbf0,00185917,1fd4135b,105ced18,175139f1,174f9435,17555739,1054df32,1fd13f53",
  "ZZZZZZZ": "1fc46f7f,10483741,1752305d,1748745d,1749e25d,1046b341,1fd5557f,00109d00,1df2abc4,1a1b0d49,096590e7,193cfc02,0466b9cb,0c871dc9,1de98d3b,0f20f90a,037abbcb,00831ccd,125919b3,0d14baea,1142cbf0,00135917,1fd1135b,1054ed18,175639f1,17475435,1751d739,10549f32,1fde3f53"
};
for(const [id,expected] of Object.entries(golden)){assert.equal(qr.matrix(id).map(row=>parseInt(row.join(''),2).toString(16).padStart(8,'0')).join(','),expected);assert.equal(qr.schoolURL(id),'https://baeguindex.com/survey.html?school='+id);}
for(const bad of ['',null,'ABC1234&ref=xxx','abcdefg','ABC1234\n'])assert.equal(qr.matrix(bad),null);
const doc={createElementNS:(ns,tag)=>({tag,attrs:{},children:[],setAttribute(k,v){this.attrs[k]=v},append(...nodes){this.children.push(...nodes)}})};const svg=qr.makeSvg(doc,'ABC1234');assert.equal(svg.attrs.viewBox,'0 0 37 37');assert.equal(svg.children[0].attrs.fill,'#fff');assert.equal(svg.children[1].attrs.fill,'#000');assert.equal(qr.makeSvg(doc,'bad'),null);
console.log('PASS fixed school URL QR reference matrices and input validation');
