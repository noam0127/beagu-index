// Preview-only viewport adaptation. Pinch zoom and very short viewports retain document flow.
export function viewportLayout(width,height,scale=1){
 if(![width,height,scale].every(Number.isFinite)||width<=0||height<=0||scale<=0)return {flow:true,height:null};
 if(width>767)return {flow:false,height:null};
 if(Math.abs(scale-1)>.01||height<300)return {flow:true,height:null};
 return {flow:false,height:Math.floor(height)};
}
export function installMobileViewport(win=window,root=document.documentElement){
 const viewport=win.visualViewport;
 const sync=()=>{
  const layout=viewportLayout(root.clientWidth,viewport?.height??win.innerHeight,viewport?.scale??1);
  root.toggleAttribute('data-v3-flow',layout.flow);
  if(layout.height===null)root.style.removeProperty('--v3-visual-height');
  else root.style.setProperty('--v3-visual-height',layout.height+'px');
 };
 sync();win.addEventListener('resize',sync,{passive:true});viewport?.addEventListener('resize',sync,{passive:true});
 return ()=>{win.removeEventListener('resize',sync);viewport?.removeEventListener('resize',sync);root.removeAttribute('data-v3-flow');root.style.removeProperty('--v3-visual-height');};
}
