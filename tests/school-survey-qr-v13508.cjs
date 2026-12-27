const assert=require('node:assert/strict');
const qr=require('../js/beagu-school-survey-qr-v13508.js');
// Reference matrices for QR byte mode, version 4-L, mask 0 (v2.02.28l: /participate.html URL = 57 bytes).
// Verify with an independent decoder: OpenCV QRCodeDetector decodes all four URLs (school / &qr) exactly.
const golden={
  "1234567": "1fc44ee7f,104886a41,17522105d,17499475d,17499e65d,104777241,1fd55557f,0122cc00,1df1198c4,c0bb11c9,de7704cb,09dd8e9a,18f66c9c9,8a665dcd,b58805f3,33a2da3a,19611e8c3,181bbc945,0ff7543b,1c39dfd8a,a7a7fb63,90e6dcc5,10c48c0ab,c3e1bbc2,11d50fbf0,01b8db1b,1fdb5d353,1055dfd13,17564cdf3,17424d139,175c81a3d,105a3ab82,1fd90fbb3",
  "ABC1234": "1fc44ee7f,104886a41,17522105d,17499475d,17499e65d,104777241,1fd55557f,0122cc00,1df1198c4,139bb11c9,1177704cb,12bdd8e9a,be66c9c9,11be65dcd,1348805f3,11262da3a,3c5128c3,f93b8945,deb7543b,1f01dfd8a,1df273b63,12269cc5,16fc9c0ab,fba3bbc2,17cd03bf0,01789b1b,1fdf4d353,1059cfd13,175a4cdf3,174a4d139,175895a3d,10560eb82,1fd90fbb3",
  "ZZZZZZZ": "1fc44ee7f,104886a41,17522105d,17499475d,17499e65d,104777241,1fd55557f,0122cc00,1df1198c4,43bb11c9,ee7704cb,183dd8e9a,10666c9c9,68e65dcd,1d0805f3,23a2da3a,145d128c3,387b4945,c7b7d43b,795dbd8a,c4a73b63,d2265cc5,14789c0ab,eb60bbc2,125523bf0,01bb5b1b,1fdb5d353,1055cbd13,175260df3,174675139,17589da3d,10560ab82,1fd523bb3"
};
for(const [id,expected] of Object.entries(golden)){assert.equal(qr.matrix(id).map(row=>parseInt(row.join(''),2).toString(16).padStart(8,'0')).join(','),expected);assert.equal(qr.schoolURL(id),'https://baeguindex.com/participate.html?school='+id);assert.equal(qr.schoolURL(id,true),'https://baeguindex.com/participate.html?school='+id+'&qr');}
for(const bad of ['',null,'ABC1234&ref=xxx','abcdefg','ABC1234\n'])assert.equal(qr.matrix(bad),null);
const doc={createElementNS:(ns,tag)=>({tag,attrs:{},children:[],setAttribute(k,v){this.attrs[k]=v},append(...nodes){this.children.push(...nodes)}})};const svg=qr.makeSvg(doc,'ABC1234');assert.equal(svg.attrs.viewBox,'0 0 41 41');assert.equal(svg.children[0].attrs.fill,'#fff');assert.equal(svg.children[1].attrs.fill,'#000');assert.equal(qr.makeSvg(doc,'bad'),null);
console.log('PASS fixed school URL QR reference matrices and input validation');
