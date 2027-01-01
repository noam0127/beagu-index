// Original court/character/ball drawing functions from teacher-volleyball.html at 219d62e8e67762740924b797b25bbecc570742a9.
export function makeRenderer(ctx){
const W=900,H=500,FLOOR=451,NET_X=450,NET_TOP=342,R=48;
const enemyLooks={normal:{uniform:"#f0a3b6",trim:"#df8199",armor:0,aura:0,eyes:"#304663"}};
const currentDifficulty="normal",hasPlayerWings=()=>false,isMysteryBuff=()=>false;
let state={playFrames:0},left=null,activeBalls=[],trail=[],lastFrame=-1,spin=0,impact=null,impactFrame=0;
// 2027-01-01 연출 상태(파티클·판정 배지·점수 팝·연속 득점/매치포인트 배너·랠리) — 그림 전용이라 스냅샷·규칙과 무관하다.
let banner=null,bannerFrame=-9999,pops=[],particles=[],impactBadge=null,badgeFrame=-9999,streakSide=null,streakCount=0,lastLeft=0,lastRight=0,rallyStartFrame=0,lastPhase=null;
  function rect(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
  function oval(x, y, rx, ry, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }
  function textLabel(text, x, y, size, color, align, maxWidth) {
    ctx.textAlign = align || "center";
    ctx.fillStyle = color; ctx.font = "900 " + size + "px system-ui, sans-serif";
    ctx.fillText(text, x, y, maxWidth || 850);
  }
  function background() {
    const sky=ctx.createLinearGradient(0,0,0,H);
    sky.addColorStop(0,"#95ceef");sky.addColorStop(.57,"#e2f8fa");sky.addColorStop(1,"#ffe7c4");
    ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    // 체육관 천장과 채광
    rect(0,0,W,14,"#17254e");rect(0,14,W,6,"#758de9");
    for(let i=0;i<5;i++){
      const x=45+i*195;rect(x,21,13,145,"rgba(238,250,255,.4)");
      oval(x+8,24,36,11,"rgba(255,255,255,.33)");
    }
    rect(0,162,W,136,"#b4d1e5");rect(0,162,W,11,"#517da2");
    for(let i=0;i<8;i++){const x=22+i*120;rect(x,174,94,48,"#93bad5");rect(x+6,179,82,38,"#bde0f1");}
    rect(0,231,W,11,"#5885a8");rect(0,244,W,54,"#7baccf");
    for(let row=0;row<2;row++){
      for(let i=0;i<29;i++){
        const x=i*33+(row%2)*14,y=251+row*25;
        oval(x+9,y+6,7,8,["#f4c99d","#d6a075","#eab481","#a67055"][(i+row)%4]);
        oval(x+9,y-1,9,4,["#355778","#6e5362","#38495d"][(i+row)%3]);
        rect(x+2,y+13,16,12,["#466eaa","#f5a36b","#84c7b8","#e9cc76"][(i*3+row)%4]);
      }
    }
    rect(0,295,W,9,"#5263a5");
    const floor=ctx.createLinearGradient(0,304,0,FLOOR);
    floor.addColorStop(0,"#f9e0b4");floor.addColorStop(.55,"#f4ce97");floor.addColorStop(1,"#e5b47e");
    ctx.fillStyle=floor;ctx.fillRect(0,304,W,FLOOR-304);
    for(let x=0;x<W;x+=65)rect(x,306,2,FLOOR-306,"rgba(162,98,62,.13)");
    rect(0,FLOOR,W,H-FLOOR,"#bb7e59");rect(0,FLOOR,W,8,"#fffaf0");rect(0,FLOOR+20,W,3,"#a56e53");
    rect(29,306,5,FLOOR-306,"#fffbeb");rect(W-34,306,5,FLOOR-306,"#fffbeb");
    ctx.fillStyle="rgba(243,254,255,.28)";ctx.fillRect(NET_X-29,NET_TOP,58,FLOOR-NET_TOP);
    rect(NET_X-5,NET_TOP,10,FLOOR-NET_TOP,"#f9fdff");rect(NET_X-9,NET_TOP-3,18,12,"#ee7889");
    ctx.strokeStyle="rgba(255,255,255,.85)";ctx.lineWidth=2;
    for(let y=NET_TOP+17;y<FLOOR-4;y+=18){ctx.beginPath();ctx.moveTo(NET_X-27,y);ctx.lineTo(NET_X+27,y);ctx.stroke();}
    for(let x=NET_X-25;x<=NET_X+25;x+=12){ctx.beginPath();ctx.moveTo(x,NET_TOP+11);ctx.lineTo(x,FLOOR-2);ctx.stroke();}
    oval(W/2,67,33,33,"rgba(23,67,99,.85)");oval(W/2,67,22,22,"#fff8eb");
    ctx.strokeStyle="#f0ad52";ctx.lineWidth=4;ctx.beginPath();ctx.arc(W/2,67,16,-1.1,1.4);ctx.stroke();
  }
  function drawTeacher(p,uniform){
 const x=Math.round(p.x),y=Math.round(p.y),mine=p.side==="left";
 const look=mine?null:(enemyLooks[currentDifficulty]||enemyLooks.normal);
 ctx.save();ctx.translate(x,y);
 const px=(a,b,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(a,b,w,h);};
 if(look&&look.aura&&!p.mini){
   const pulse=.57+.18*Math.sin(state.playFrames*.11);
   ctx.save();ctx.globalAlpha=pulse*(look.aura===2?.75:.48);
   const auraColor=look.aura===2?"#fa9c43":"#b364c7";
   for(let i=0;i<10;i++){
     const xx=(i%2===0?-1:1)*(35+(i%3)*9),yy=-61+(i*17)%88;
     px(xx,yy,7+(i%2)*4,9+(i%3)*3,auraColor);
   }
   if(look.aura===2){px(-26,-77,52,5,"#ffcb64");px(-14,-86,28,6,"#ff9955");}
   ctx.restore();
 }
 // EASY: animated feather wings stay behind the playable character, not clones.
 if(p===left&&hasPlayerWings()&&!isMysteryBuff("left","shackle")){
   const flap=Math.round(Math.sin(state.playFrames*.18)*10);
   ctx.save();ctx.globalAlpha=.92;
   px(-68,-46-flap,33,13,"#b9edff");px(-80,-39-flap,27,11,"#f0fdff");
   px(-70,-26-flap,29,11,"#def8ff");px(-56,-14,22,12,"#77c9f4");
   px(36,-46-flap,33,13,"#b9edff");px(53,-39-flap,27,11,"#f0fdff");
   px(41,-26-flap,29,11,"#def8ff");px(34,-14,22,12,"#77c9f4");
   px(-81,-48-flap,12,8,"#ffffff");px(69,-48-flap,12,8,"#ffffff");
   ctx.restore();
 }
 px(-35,30,70,7,"rgba(25,45,77,.15)");
 // pixel sneakers and shorts
 px(-24,25,21,8,"#f6ffff");px(4,25,21,8,"#f6ffff");
 px(-21,8,15,19,"#24365f");px(6,8,15,19,"#24365f");
 // thick pixel stroke around shirt
 px(-30,-11,60,34,"#12234a");
 px(-26,-9,52,29,uniform);
 px(-23,-6,7,23,mine?"#2b68c5":look.trim);
 px(16,-6,7,23,mine?"#2b68c5":look.trim);
 if(look&&look.armor&&!p.mini){
   px(-38,-14,19,15,look.trim);px(19,-14,19,15,look.trim);
   px(-10,-7,20,16,look.armor>=2?"#e8c7ae":"#f4a5a1");
   px(-6,-3,12,7,look.armor===3?"#fff0a8":"#a8405a");
   if(look.armor>=2){
     px(-40,-20,13,9,"#432942");px(27,-20,13,9,"#432942");
     px(-36,-18,9,6,look.trim);px(27,-18,9,6,look.trim);
     px(-25,17,17,7,look.trim);px(8,17,17,7,look.trim);
   }
   if(look.armor>=3){
     px(-45,-24,12,9,"#ffd168");px(33,-24,12,9,"#ffd168");
     px(-40,-30,7,7,"#fff4b2");px(33,-30,7,7,"#fff4b2");
   }
 }
 px(-8,0,16,5,"#ffffff");px(-6,8,12,6,"#ffe194");
 // gloves / hands: a quick forearm follow-through makes reception readable.
 px(mine?22:-34,-8,12,27,uniform);
 px(mine?29:-37,8,8,12,"#f6c28b");
 if(p.contactFrames>0){
   const lift=Math.round(p.contactFrames*.85);
   px(mine?25:-51,-18-lift,25,11,uniform);
   px(mine?45:-56,-17-lift,12,12,"#f6c28b");
 }
 // square pixel face with darker outline
 px(-23,-52,46,37,"#152644");
 px(-19,-50,38,33,"#f7c797");
 px(-19,-55,38,12,mine?"#254269":look.armor>=2?"#34283f":"#69455f");
 px(-23,-49,8,12,mine?"#254269":look.armor>=2?"#34283f":"#69455f");
 px(15,-49,8,12,mine?"#254269":look.armor>=2?"#34283f":"#69455f");
 // eyes and retro spectacles
 px(-13,-34,6,5,"#17294c");px(7,-34,6,5,"#17294c");
 px(-15,-37,13,2,"#344b64");px(2,-37,13,2,"#344b64");
 px(-15,-37,2,13,"#344b64");px(13,-37,2,13,"#344b64");
 px(-2,-33,4,2,"#344b64");
 px(-5,-24,10,3,"#a85d60");
 // cap / glow highlight
 px(-13,-54,24,3,"rgba(255,255,255,.3)");
 if(look&&look.armor&&!p.mini){
   px(-20,-56,40,8,look.trim);
   px(-23,-48,7,12,look.trim);px(16,-48,7,12,look.trim);
   px(-12,-34,7,5,look.eyes);px(6,-34,7,5,look.eyes);
   if(look.armor>=2){
     px(-26,-61,52,7,"#272338");px(-23,-58,46,5,look.trim);
     px(-30,-50,8,14,"#2b2a44");px(22,-50,8,14,"#2b2a44");
     px(-7,-57,14,7,"#f6e8c2");
   }
   if(look.armor>=3){
     px(-30,-64,60,6,"#ffd168");px(-20,-70,14,8,"#ffd168");
     px(6,-70,14,8,"#ffd168");px(-6,-74,12,14,"#fff0b5");
     px(-13,-35,9,5,"#ffe568");px(4,-35,9,5,"#ffe568");
     px(-4,-26,8,3,"#56203c");
   }
 }
 ctx.restore();
}
  function drawBall(ball=activeBalls[0]) {
    // Spikes leave a dark, fading shadow of the ball plus a short speed streak.
    if(ball.shadowFrames>0){
      const fade=Math.min(1,ball.shadowFrames/18);
      ctx.save();
      for(let i=0;i<ball.trail.length;i++){
        const pos=ball.trail[i],progress=(i+1)/ball.trail.length;
        ctx.globalAlpha=fade*(.07+.24*progress);
        ctx.fillStyle=ball.shadowColor;
        ctx.beginPath();
        ctx.ellipse(pos.x-5,pos.y+5,R*(.54+.32*progress),R*(.54+.32*progress),0,0,Math.PI*2);
        ctx.fill();
      }
      for(let i=4;i>=1;i--){
        ctx.globalAlpha=fade*(.045+(5-i)*.04);
        ctx.fillStyle=ball.shadowColor;
        ctx.beginPath();
        ctx.ellipse(ball.x-ball.vx*i*1.55,ball.y-ball.vy*i*1.55,
          R*(.48+i*.07),R*(.45+i*.07),0,0,Math.PI*2);
        ctx.fill();
      }
      ctx.restore();
    }else{
      const trailSize=R*.15;
      ball.trail.forEach((pos,i)=>oval(pos.x,pos.y,
        trailSize+i*1.1,trailSize+i*1.1,"rgba(255,248,218,"+(.04+i*.035)+")"));
    }
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.spin);
    ctx.shadowColor = "rgba(255,244,180,.64)";
    ctx.shadowBlur = 14;
    oval(2, 3, R+3, R+3, "rgba(24,54,83,.24)");
    oval(0, 0, R, R, "#fffdf2");
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff";
    ctx.fillRect(-R*.48, -R*.62, R*.42, R*.18);
    ctx.fillStyle = "#ffdf8e";
    ctx.fillRect(-R*.45, -R*.42, R*.31, R*.32);
    ctx.fillStyle = "#f68b7a";
    ctx.fillRect(R*.18, R*.15, R*.36, R*.33);
    ctx.strokeStyle = "#eba24e";
    ctx.lineWidth = Math.max(4,R*.13);
    ctx.beginPath();
    ctx.arc(0, 0, R*.74, -.95, 1.35);
    ctx.moveTo(-R*.84,R*.1);
    ctx.quadraticCurveTo(0,-R*.4,R*.72,-R*.72);
    ctx.moveTo(-R*.27,R*.92);
    ctx.quadraticCurveTo(-R*.2,R*.03,R*.9,-R*.12);
    ctx.stroke();
    ctx.restore();
  }
  function overlay(headline, subtitle, detail="") {
    rect(0,0,W,H,"rgba(11,31,54,.56)");
    ctx.save();ctx.shadowColor="rgba(12,26,45,.5)";ctx.shadowBlur=24;ctx.shadowOffsetY=13;
    ctx.fillStyle="#183552";ctx.beginPath();ctx.roundRect(180,163,540,177,24);ctx.fill();ctx.restore();
    ctx.lineWidth=3;ctx.strokeStyle="#6a9bb6";ctx.beginPath();ctx.roundRect(180,163,540,177,24);ctx.stroke();
    textLabel(headline,450,249,45,"#fff6d8","center",494);
    if(subtitle)textLabel(subtitle,450,289,19,"#deefff","center",492);
    if(detail)textLabel(detail,450,317,17,"#ffe8a5","center",492);
  }

function spawnImpact(e){
 const kind=e.charged?"super":e.spike?"spike":e.precise?"perfect":"touch";
 const count=kind==="super"?24:kind==="spike"?16:kind==="perfect"?10:6;
 const speed=kind==="super"?6.2:kind==="spike"?4.8:3.1;
 for(let i=0;i<count;i++){
  const angle=(i/count)*Math.PI*2+(kind==="super"?0.3:0.7),v=speed*(.55+((i*13)%7)/10);
  particles.push({x:e.x,y:e.y,vx:Math.cos(angle)*v,vy:Math.sin(angle)*v-1.2,life:14+((i*7)%12),max:26,size:3+((i*5)%4),color:kind==="perfect"?"#fff6a8":kind==="super"?"#ffb347":"#ffe27a"});
 }
 if(particles.length>90)particles.splice(0,particles.length-90);
 if(kind==="super"){impactBadge={text:"⚡ SUPER SPIKE!",kind};badgeFrame=state.playFrames;}
 else if(kind==="spike"){impactBadge={text:"⚡ SPIKE!",kind};badgeFrame=state.playFrames;}
 else if(kind==="perfect"){impactBadge={text:"✨ PERFECT!",kind};badgeFrame=state.playFrames;}
}
return {impact(e){impact={...e};impactFrame=state.playFrames;spawnImpact(e);},draw(s){
 state.playFrames=s.frame;const age=s.frame-impactFrame,visible=impact&&age>=0&&age<18;
 if(s.frame<lastFrame){trail=[];spin=0;impact=null;particles=[];pops=[];banner=null;impactBadge=null;streakSide=null;streakCount=0;lastLeft=s.leftScore;lastRight=s.rightScore;lastPhase=s.phase;rallyStartFrame=s.frame;lastFrame=s.frame-1;}
 const delta=s.frame!==lastFrame?Math.min(3,Math.max(1,s.frame-lastFrame)):0;
 if(s.frame!==lastFrame){if(s.phase==="point"||s.phase==="ready")trail=[];else{trail.push({x:s.balls[0].x,y:s.balls[0].y});if(trail.length>8)trail.shift();}spin+=s.balls[0].vx*.009*Math.max(1,Math.min(3,s.frame-lastFrame));lastFrame=s.frame;}
 if(delta&&particles.length){for(const p of particles){p.x+=p.vx*delta;p.y+=p.vy*delta;p.vy+=.32*delta;p.vx*=.985;p.life-=delta;}particles=particles.filter(p=>p.life>0);}
 if(s.phase==="playing"&&lastPhase!=="playing")rallyStartFrame=s.frame;
 if(s.phase==="finished"&&lastPhase!=="finished"){banner={text:s.leftScore===25?"🏆 승리! 25점 선취":"💪 아쉬운 패배…",kind:s.leftScore===25?"win":"lose"};bannerFrame=s.frame;}
 if(s.leftScore>lastLeft||s.rightScore>lastRight){
  const mine=s.leftScore>lastLeft,gained=mine?Math.max(1,s.leftScore-lastLeft):Math.max(1,s.rightScore-lastRight);
  if(mine){streakCount=streakSide==="left"?streakCount+1:1;streakSide="left";}else{streakCount=streakSide==="right"?streakCount+1:1;streakSide="right";}
  pops.push({text:(mine?"+":"−")+gained,mine,frame:s.frame});
  if(mine&&streakCount>=2){banner={text:"🔥 "+streakCount+"연속 득점!",kind:"streak"};bannerFrame=s.frame;}
  else if(!mine&&s.rightScore===24){banner={text:"⚠ 상대 매치포인트!",kind:"warn"};bannerFrame=s.frame;}
  else if(s.leftScore===24){banner={text:"🏁 매치포인트!",kind:"match"};bannerFrame=s.frame;}
  else if(s.rightScore===24){banner={text:"⚠ 상대 매치포인트!",kind:"warn"};bannerFrame=s.frame;}
  rallyStartFrame=s.frame;
 }
 lastLeft=s.leftScore;lastRight=s.rightScore;lastPhase=s.phase;pops=pops.filter(p=>s.frame-p.frame<36);
 const p=(b,side)=>({...b,side,contactFrames:visible&&impact.side===side?Math.max(0,12-age):0});
 left=p(s.left,"left");const right=p(s.right,"right");
 activeBalls=s.balls.map(b=>({...b,spin,trail,shadowFrames:visible&&impact.spike?18-age:0,shadowColor:impact?.side==="right"?"#762b4b":"#244363"}));
 ctx.clearRect(0,0,W,H);ctx.save();
 if(visible&&impact.spike){const mag=impact.charged?Math.max(0,6-age*.3):Math.max(0,3-age*.16);if(mag>0)ctx.translate(Math.sin(s.frame*2)*mag,Math.cos(s.frame)*mag);}
 background();for(const a of s.effects?.allies||[]){ctx.save();ctx.globalAlpha=.58;drawTeacher({...a,contactFrames:0},"#50bdb5");ctx.restore();textLabel("동료",a.x,a.y-66,14,"#217f85","center",55);}drawTeacher(left,"#448bd8");drawTeacher(right,enemyLooks.normal.uniform);for(const b of activeBalls)drawBall(b);for(const d of s.effects?.drops||[]){oval(d.x,d.y,23,23,d.good?"#2f91ed":"#e8525b");textLabel("?",d.x,d.y+8,30,"#ffffff","center",42);}for(const p of s.effects?.power||[]){if(p.charged)textLabel("⚡ 필살기 준비",p.side==="left"?150:750,115,20,"#a94b27","center",200);if(p.wings)textLabel("🪽",p.side==="left"?left.x:right.x,(p.side==="left"?left.y:right.y)-83,30,"#fff","center",60);if(p.shackle)textLabel("⛓️",p.side==="left"?left.x:right.x,445,23,"#fff","center",55);}
 // 2027-01-01 타격 파티클·판정 배지·점수 팝·배너·랠리 — 로컬 그림만 바꾼다.
 for(const f of particles){ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,f.life/f.max+.15));ctx.fillStyle=f.color;ctx.fillRect(f.x-f.size/2,f.y-f.size/2,f.size,f.size);ctx.restore();}
 if(visible&&impact.spike){const t=age/18;ctx.save();ctx.globalAlpha=(1-t)*.8;ctx.strokeStyle=impact.charged?"#ffd268":"#fff0a1";ctx.lineWidth=(impact.charged?11:8)*(1-t)+1;ctx.beginPath();ctx.arc(impact.x,impact.y,15+(impact.charged?95:75)*t,0,Math.PI*2);ctx.stroke();ctx.restore();}
 const badgeAge=s.frame-badgeFrame;
 if(impactBadge&&badgeAge>=0&&badgeAge<22){ctx.save();ctx.globalAlpha=Math.min(1,(22-badgeAge)/8);textLabel(impactBadge.text,impact&&impact.x<450?170:730,90,impactBadge.kind==="perfect"?24:28,impactBadge.kind==="perfect"?"#1f6f5c":"#a94b27","center",290);ctx.restore();}
 for(const pop of pops){const popAge=s.frame-pop.frame;ctx.save();ctx.globalAlpha=Math.max(0,1-popAge/36);textLabel(pop.text,pop.mine?250:650,182-popAge*1.1,34,pop.mine?"#c77a16":"#b0313d","center",190);ctx.restore();}
 if(s.phase==="playing"){const rally=(s.frame-rallyStartFrame)/60;if(rally>=1.5){ctx.save();ctx.fillStyle="rgba(12,42,68,.7)";ctx.beginPath();ctx.roundRect(450-78,H-27,156,23,11);ctx.fill();textLabel("🔥 랠리 "+rally.toFixed(1)+"초",450,H-10,15,"#fff3c4","center",144);ctx.restore();}}
 const bannerAge=s.frame-bannerFrame;
 if(banner&&bannerAge>=0&&bannerAge<64){
  const t=Math.min(1,bannerAge/7),fade=Math.min(1,(64-bannerAge)/12),scale=.82+.18*t;
  const color=banner.kind==="warn"?"#ffd0d6":banner.kind==="lose"?"#dce9ff":"#fff3c4";
  const bg=banner.kind==="warn"?"rgba(120,28,48,.86)":banner.kind==="win"?"rgba(24,84,70,.9)":"rgba(12,42,68,.86)";
  ctx.save();ctx.globalAlpha=fade;ctx.translate(450,104);ctx.scale(scale,scale);ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(-185,-28,370,56,17);ctx.fill();ctx.strokeStyle="rgba(255,255,255,.35)";ctx.lineWidth=2;ctx.stroke();textLabel(banner.text,0,10,26,color,"center",340);ctx.restore();
 }
 if(s.phase==="paused")overlay("PAUSE","연습을 중단했습니다.");
 if(s.phase==="point")textLabel("득점! "+s.leftScore+" : "+s.rightScore,450,55,28,"#183552","center",450);
 if(s.phase==="finished")overlay(s.leftScore===25?"🏆 승리!":"💪 아쉬운 패배…","25점 선취 · 1:1 경기",s.leftScore+" : "+s.rightScore);
 ctx.restore();
}};
}
