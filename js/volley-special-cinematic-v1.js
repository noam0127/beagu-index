(function(global){
  'use strict';
  const INK='#10213c',CYAN='#77f4ef',GOLD='#ffe3a0';
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const progress=view=>clamp(Number(view.progress)||0,0,1);
  function pathOf(view){
    return Array.isArray(view.path)?view.path.filter(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)):[];
  }
  // Every illuminated segment uses the same polyline as the actual shot.
  function trace(ctx,points,start=0,end=1){
    if(points.length<2)return;
    const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y));
    const total=lengths.reduce((a,b)=>a+b,0);
    if(!total)return;
    let distance=0,started=false;
    ctx.beginPath();
    for(let i=0;i<lengths.length;i++){
      const length=lengths[i],a=points[i],b=points[i+1];
      if(!length)continue;
      const from=clamp((start*total-distance)/length,0,1);
      const to=clamp((end*total-distance)/length,0,1);
      if(to>from){
        if(!started){ctx.moveTo(a.x+(b.x-a.x)*from,a.y+(b.y-a.y)*from);started=true;}
        ctx.lineTo(a.x+(b.x-a.x)*to,a.y+(b.y-a.y)*to);
      }
      distance+=length;
      if(distance>=end*total)break;
    }
    if(started)ctx.stroke();
  }
  function diamond(ctx,x,y,size,color,alpha=1){
    ctx.save();ctx.globalAlpha*=alpha;ctx.strokeStyle=color;ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(x,y-size);ctx.lineTo(x+size,y);ctx.lineTo(x,y+size);ctx.lineTo(x-size,y);ctx.closePath();ctx.stroke();ctx.restore();
  }
  function star(ctx,x,y,size,alpha){
    ctx.save();ctx.globalAlpha*=alpha;ctx.fillStyle=GOLD;
    ctx.beginPath();ctx.moveTo(x-size,y);ctx.lineTo(x-2,y-2);ctx.lineTo(x,y-size*.65);
    ctx.lineTo(x+2,y-2);ctx.lineTo(x+size,y);ctx.lineTo(x+2,y+2);
    ctx.lineTo(x,y+size*.65);ctx.lineTo(x-2,y+2);ctx.closePath();ctx.fill();ctx.restore();
  }
  function drawPortrait(ctx,width,height,t,reduced){
    const glow=reduced?.45:Math.sin(Math.PI*clamp((t-.08)/.78,0,1));
    const backdrop=ctx.createLinearGradient(0,0,width,height);
    backdrop.addColorStop(0,'#12263e');backdrop.addColorStop(.52,'#163e5b');backdrop.addColorStop(1,'#241b40');
    ctx.fillStyle=backdrop;ctx.fillRect(0,0,width,height);
    // Sharp bands frame the face; one eye glint replaces repeated screen flashes.
    ctx.save();ctx.globalAlpha=.13;ctx.fillStyle=CYAN;
    for(let i=0;i<7;i++){
      const x=width*(i/6)-width*.2;
      ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+width*.095,0);
      ctx.lineTo(x+width*.65,height);ctx.lineTo(x+width*.56,height);ctx.closePath();ctx.fill();
    }
    ctx.restore();
    const scale=Math.min(width/(width<600?64:80),height/60)*(reduced?1:.96+.12*t);
    const eyeY=height*.48;
    ctx.save();ctx.translate(width*.5,eyeY+31.5*scale);ctx.scale(scale,scale);
    const pixel=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
    // Same navy hair, square face, blue uniform and glasses as drawTeacher().
    pixel(-43,-9,86,38,'#10213c');pixel(-38,-8,76,37,'#448bd8');
    pixel(-34,-6,12,35,'#2b68c5');pixel(23,-6,12,35,'#2b68c5');
    pixel(-11,-4,22,8,'#f1fafc');pixel(-8,8,16,6,GOLD);
    pixel(-24,-53,48,40,'#152644');pixel(-20,-50,40,35,'#f7c797');
    pixel(-20,-49,7,32,'#e5ad82');pixel(14,-49,6,32,'#edb587');
    pixel(-20,-57,40,14,'#254269');pixel(-24,-50,8,15,'#254269');pixel(16,-50,8,15,'#254269');
    pixel(-16,-56,24,3,'#3e6589');pixel(3,-53,13,6,'#1d3559');
    pixel(-16,-39,13,3,'#344b64');pixel(3,-39,13,3,'#344b64');
    pixel(-16,-38,2,13,'#344b64');pixel(14,-38,2,13,'#344b64');
    pixel(-16,-27,13,2,'#344b64');pixel(3,-27,13,2,'#344b64');
    pixel(-3,-34,6,2,'#344b64');pixel(-13,-34,7,5,'#14253e');pixel(6,-34,7,5,'#14253e');
    pixel(-14,-40,6,2,'#18324b');pixel(-8,-39,4,2,'#18324b');
    pixel(4,-39,4,2,'#18324b');pixel(8,-40,6,2,'#18324b');
    pixel(-5,-22,10,2,'#a85d60');pixel(3,-24,3,2,'#a85d60');
    if(glow>0){
      ctx.save();ctx.globalAlpha=glow;ctx.shadowBlur=7;ctx.shadowColor=CYAN;
      pixel(-12,-33,6,2,'#b4fff5');pixel(7,-33,6,2,'#b4fff5');
      ctx.restore();
    }
    ctx.restore();
    // A single thin flare stays local to the eyes, never a full white frame.
    if(glow>0){
      ctx.save();ctx.globalAlpha=glow*.8;ctx.strokeStyle=CYAN;ctx.lineWidth=2;
      ctx.shadowBlur=reduced?0:18;ctx.shadowColor=CYAN;
      const half=width*(reduced?.3:.21+.18*glow);
      ctx.beginPath();ctx.moveTo(width*.5-half,eyeY);ctx.lineTo(width*.5+half,eyeY);ctx.stroke();
      star(ctx,width*.5-9*scale,eyeY,Math.min(width*.07,30),1);
      star(ctx,width*.5+10*scale,eyeY,Math.min(width*.045,22),.8);ctx.restore();
    }
    const margin=Math.max(20,width*.045);
    ctx.strokeStyle=GOLD;ctx.lineWidth=2;ctx.globalAlpha=.65;
    ctx.beginPath();ctx.moveTo(margin,height*.13);ctx.lineTo(width-margin,height*.13);
    ctx.moveTo(margin,height*.87);ctx.lineTo(width-margin,height*.87);ctx.stroke();ctx.globalAlpha=1;
    diamond(ctx,margin+8,height*.13,7,GOLD);diamond(ctx,width-margin-8,height*.87,7,GOLD);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=GOLD;
    ctx.font='900 '+Math.round(clamp(width*.065,22,44))+'px system-ui, sans-serif';
    ctx.fillText('필살',width*.5,height*.81);
  }
  function create({court,gameCanvas}){
    const doc=court.ownerDocument||global.document;
    let overlay=null,overlayContext=null,backingWidth=0,backingHeight=0;
    function hide(){if(overlay)overlay.hidden=true;}
    function renderOverlay(view){
      if(!view||view.phase!=='cutin'){hide();return;}
      if(!overlay){
        overlay=doc.createElement('canvas');overlay.className='volley-special-cutin';
        overlay.setAttribute('aria-hidden','true');overlay.setAttribute('role','presentation');
        overlay.hidden=true;court.appendChild(overlay);overlayContext=overlay.getContext('2d');
      }
      if(!overlayContext){hide();return;}
      const width=Math.max(1,global.innerWidth||gameCanvas.clientWidth||900);
      const height=Math.max(1,global.innerHeight||gameCanvas.clientHeight||500);
      const dpr=clamp(Number(global.devicePixelRatio)||1,1,2);
      const pixelsX=Math.round(width*dpr),pixelsY=Math.round(height*dpr);
      if(pixelsX!==backingWidth||pixelsY!==backingHeight){
        overlay.width=pixelsX;overlay.height=pixelsY;backingWidth=pixelsX;backingHeight=pixelsY;
      }
      overlay.hidden=false;
      overlayContext.setTransform(dpr,0,0,dpr,0,0);
      overlayContext.clearRect(0,0,width,height);
      drawPortrait(overlayContext,width,height,progress(view),!!view.reducedMotion);
    }
    function drawCourt(ctx,view){
      if(!view||!['preview','flight','impact','defended'].includes(view.phase))return;
      const points=pathOf(view);if(points.length<2)return;
      const t=progress(view),reduced=!!view.reducedMotion;
      const phase=view.phase,preview=phase==='preview',flight=phase==='flight';
      ctx.save();ctx.lineJoin='miter';ctx.lineCap='round';
      ctx.strokeStyle=INK;ctx.globalAlpha=.5;ctx.lineWidth=7;trace(ctx,points);
      ctx.strokeStyle=CYAN;ctx.globalAlpha=preview?.7:.25;ctx.lineWidth=2;
      ctx.setLineDash(preview?[9,7]:[]);ctx.lineDashOffset=reduced?0:-t*18;trace(ctx,points);ctx.setLineDash([]);
      if(preview){
        ctx.globalAlpha=.95;ctx.lineWidth=4;ctx.strokeStyle=CYAN;trace(ctx,points,0,reduced?1:t);
        ctx.strokeStyle=GOLD;ctx.lineWidth=1.2;trace(ctx,points,0,reduced?1:t);
        for(let i=1;i<points.length-1;i++)diamond(ctx,points[i].x,points[i].y,5+(i%2)*3,GOLD,.85);
      }
      const pos=view.position||points[points.length-1];
      if(flight){
        const travel=Number.isFinite(view.travelProgress)?clamp(view.travelProgress,0,1):t;
        ctx.globalAlpha=.8;ctx.lineWidth=reduced?5:11;ctx.strokeStyle=CYAN;
        ctx.shadowBlur=reduced?0:10;ctx.shadowColor=CYAN;trace(ctx,points,Math.max(0,travel-.24),travel);
        ctx.strokeStyle=GOLD;ctx.lineWidth=3;trace(ctx,points,Math.max(0,travel-.18),travel);
        ctx.shadowBlur=0;diamond(ctx,pos.x,pos.y,18,GOLD,.9);diamond(ctx,pos.x,pos.y,30,CYAN,.6);
      }
      if(phase==='impact'||phase==='defended'){
        const success=phase==='impact',x=pos.x,y=success?Math.min(451,pos.y+48):pos.y;
        const burst=reduced?.45:t,alpha=reduced?.85:Math.max(0,1-t);
        ctx.globalAlpha=alpha;ctx.strokeStyle=success?GOLD:CYAN;ctx.lineWidth=4;
        ctx.beginPath();ctx.ellipse(x,y,22+burst*78,success?7+burst*18:22+burst*78,0,0,Math.PI*2);ctx.stroke();
        diamond(ctx,x,y,18+burst*43,success?GOLD:CYAN,.9);
        if(!reduced)for(let i=0;i<10;i++){
          const angle=-Math.PI+(i+.5)*Math.PI/10,r=14+burst*(42+(i%3)*20);
          const sx=x+Math.cos(angle)*r,sy=y+Math.sin(angle)*r;
          ctx.strokeStyle=i%2?GOLD:CYAN;ctx.lineWidth=i%3+2;
          ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx+Math.cos(angle)*9,sy+Math.sin(angle)*9);ctx.stroke();
        }
      }
      ctx.restore();
    }
    return Object.freeze({drawCourt,renderOverlay,hide});
  }
  global.BeaguVolleyCinematic=Object.freeze({create});
})(window);
