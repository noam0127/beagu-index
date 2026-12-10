/* DEV-0663 — one-click challenge certificate PNG download + image clipboard copy.
   Uses only the existing authorized and privacy-checked #certificate PNG blob.
   Both actions start within the SAME user click, before awaiting clipboard results.
   No preview dialog, Web Share popup, mosaic, or protected code in the image. */
(function(root,doc){
  'use strict';
  const filename='2026-배구지수-챌린지.png';

  function saveAndCopy({url,blob}={}){
    if(typeof url!=='string'||!url.startsWith('blob:')||
       !(blob instanceof Blob)||blob.type!=='image/png')return null;

    // Start the clipboard permission request while the click still has user
    // activation. Delaying it until after download would fail in Safari/Chrome.
    let clipboard;
    try{
      if(root.isSecureContext===false||
         typeof root.ClipboardItem!=='function'||
         !root.navigator?.clipboard||
         typeof root.navigator.clipboard.write!=='function'){
        clipboard=Promise.resolve(false);
      }else{
        const item=new root.ClipboardItem({'image/png':blob});
        clipboard=Promise.resolve(root.navigator.clipboard.write([item]))
          .then(()=>true,()=>false);
      }
    }catch(_){
      clipboard=Promise.resolve(false);
    }

    // Independently trigger the normal file download, even when clipboard
    // image writing is unsupported or blocked by browser permissions.
    let downloadRequested=false;
    let link;
    try{
      link=doc.createElement('a');
      link.href=url;
      link.download=filename;
      link.style.display='none';
      doc.body.appendChild(link);
      link.click();
      downloadRequested=true;
    }catch(_){
      downloadRequested=false;
    }finally{
      link?.remove();
    }
    return {downloadRequested,clipboard};
  }

  root.BeaguChallengeShot=Object.freeze({saveAndCopy});
})(window,document);
