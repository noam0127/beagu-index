/* Safe, same-origin release metadata, no auth or external calls. */
(() => {
 'use strict';
 if (window.self !== window.top || document.body.classList.contains('beagu-page-game') || document.body.classList.contains('arcade-body')) return;
 const source = new URL('../release-info.json', document.currentScript.src);
 const footer=document.createElement('footer');footer.className='beagu-release-footer';
 const summary=document.createElement('span');
 summary.className='beagu-release-label';summary.hidden=true;
 footer.append(summary);document.body.append(footer);
 fetch(source,{cache:'no-store',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('metadata');return r.json()}).then(m=>{
  if(m.schema!==1||!/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(m.version)||typeof m.name!=='string'||m.name.length>40)throw Error('invalid');
  const verified=typeof m.commit==='string'&&/^[a-f0-9]{40}$/.test(m.commit);
  const live=(location.hostname==='baeguindex.com'||location.hostname==='www.baeguindex.com')&&!location.pathname.startsWith('/_preview/')&&m.environment==='production'&&verified;
  summary.textContent=(live?'':'미배포 · ')+m.version+' · '+m.name;
  summary.hidden=false;
  // Administrative release metadata remains in the JSON; public UI shows the version only.
 }).catch(()=>{footer.hidden=true;});
})();
