/* Original evening campus, teacher and stationery sprites, drawn in game units. */
(function (root) {
  "use strict";
  const TAU = Math.PI * 2;
  const palettes = [
    ["#343578","#db89b0","#49468a","#121b40","#06182e"],
    ["#312675","#ffab78","#593779","#22183f","#151329"],
    ["#194476","#69dccb","#304e79","#0d2742","#051426"],
    ["#652957","#ff946f","#703951","#301938","#170f2c"],
    ["#463174","#ffd891","#945672","#371e44","#181533"]
  ];
  const accent = ["#ff977a","#ff7999","#7fdcff","#ffcf68","#ed99ff"];

  function scene(canvas, reduce) {
    const ctx = canvas.getContext("2d", {alpha:false});
    const {W, H, HOME} = root.TeacherSemester;
    let lastSky = -1, scale = 1, backdrop;
    function circle(c, x, y, r, color) {
      c.fillStyle = color;
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
    function polygon(c, coords, fill, line, width = 1) {
      c.beginPath(); c.moveTo(coords[0], coords[1]);
      for (let i = 2; i < coords.length; i += 2) c.lineTo(coords[i], coords[i+1]);
      c.closePath(); c.fillStyle = fill; c.fill();
      if (line) { c.strokeStyle = line; c.lineWidth = width; c.stroke(); }
    }
    function star(c, x, y, size, color) {
      c.save(); c.translate(x,y); c.scale(size,size);
      polygon(c, [0,-1,.22,-.22,1,0,.22,.22,0,1,-.22,.22,-1,0,-.22,-.22],color);
      c.restore();
    }
    function sky(index) {
      const buffer = document.createElement("canvas");
      buffer.width = canvas.width; buffer.height = canvas.height;
      const c = buffer.getContext("2d"), colors = palettes[index];
      c.scale(scale, scale);
      const g = c.createLinearGradient(0,0,0,H);
      [0,.15,.21,.36,1].forEach((v,i)=>g.addColorStop(v,colors[i]));
      c.fillStyle = g; c.fillRect(0,0,W,H);
      for (let j=0;j<3;j++) {
        c.fillStyle = ["#ffead525","#30204c35","#19245480"][j];
        c.beginPath(); c.moveTo(0,120);
        for (let x=0;x<=W;x+=4) c.lineTo(x,52+j*16+7*Math.cos(x*.038+j*2)+6*Math.sin(x*.08+j));
        c.lineTo(W,135); c.fill();
      }
      const mx = index % 2 ? 66 : 287;
      for (let i=3;i>=1;i--) circle(c,mx,36,18+i*7,"#fff1bd18");
      circle(c,mx,36,18,"#fff0c9");
      c.fillStyle = "#ffdcbe83";
      for (let j=0;j<3;j++) c.fillRect(mx-20+j*9,43+j*3,55-j*6,1);
      for (let i=0;i<60;i++) star(c,(i*139+5)%W,(i*i*23+4)%64,(i%4)*.5+.5,"#fffaebaa");
      // Bell tower, windows and a tiled slate roof.
      c.fillStyle = colors[3]; c.fillRect(0,89,W,70);
      for (const x of [8,63,118,194,249,304]) {
        c.fillStyle = colors[3]; c.fillRect(x,74,49,48);
        polygon(c,[x-4,74,x+4,68,x+45,68,x+53,74],colors[3]);
        c.fillStyle="#ffce9a66"; c.fillRect(x,74,49,1);
        for(let r=0;r<3;r++) for(let i=0;i<5;i++) {
          c.fillStyle = (i*2+r+x)%4 ? "#ffcc895c" : "#fdd392";
          c.fillRect(x+4+i*9,78+11*r,5,6);
        }
      }
      c.fillStyle="#252749"; c.fillRect(154,51,52,70);
      polygon(c,[148,53,180,29,212,53],"#242546","#fbc99c",1.5);
      circle(c,180,63,12,"#fff4ca"); circle(c,180,63,10,"#b46a6b");
      circle(c,180,63,9,"#fff6ce");
      polygon(c,[179,56,181,56,181,62,185,65,184,66,179,64],"#302a4a");
      c.fillStyle="#1c264d"; c.fillRect(179,17,2,15);
      polygon(c,[181,17,196,20,181,24],"#ffb77e");
      const shade = c.createLinearGradient(0,60,0,143);
      shade.addColorStop(0,"#10183100"); shade.addColorStop(1,colors[3]);
      c.fillStyle=shade; c.fillRect(0,60,W,90);
      for (const x of [0, W-7]) {
        c.fillStyle="#8de7ff10"; c.fillRect(x,112,7,H);
        c.fillStyle="#acdcff55"; c.fillRect(x===0?6:x,112,1,H);
      }
      for (let x=50;x<W;x+=52) {
        c.fillStyle="#c5d9fa0b"; c.fillRect(x,139,.7,H);
      }
      return buffer;
    }
    function resize(w,h,dpr) {
      const css = Math.max(.1,Math.min(w/W,h/H));
      const next = Math.min(3, css * Math.min(2,dpr||1));
      if (canvas.width !== Math.round(W*next) || canvas.height !== Math.round(H*next)) {
        canvas.width = Math.round(W*next); canvas.height = Math.round(H*next);
        scale = canvas.width/W; lastSky = -1;
      }
      canvas.style.setProperty("width", (W*css)+"px", "important");
      canvas.style.setProperty("height", (H*css)+"px", "important");
      return css;
    }
    function teacher(s,hero) {
      const c = ctx;
      c.save(); c.translate(s.x,s.y);
      if (s.shield || s.inv) {
        c.strokeStyle = s.shield ? "#94ffdc" : "#ffe3a1";
        c.lineWidth = 1.8;
        c.beginPath(); c.arc(0,0,20,0,TAU); c.stroke();
      }
      const stride = reduce ? 0 : 2*Math.sin(s.time*17);
      c.fillStyle = "#ffb762";
      for (let i=0;i<3;i++) c.fillRect(-4+i*4,16+((i===1?6:0)+stride),1.5,6);
      c.fillStyle="#ffeecc"; c.fillRect(-6,7+stride,4,5);c.fillRect(2,7-stride,4,5);
      if (s.inv) c.globalAlpha = .65;
      root.TeacherCast.paint(c,hero.index,0,-8,37,true);
      c.globalAlpha=1;
      circle(c,0,0,6,"#061831"); circle(c,0,0,4.6,"#65ffe4");
      circle(c,0,0,3.7,"#03434f"); circle(c,0,0,3,"#fff");
      c.restore();
    }
    function stationery(b, age) {
      const c=ctx, a=accent[b.type];
      c.save(); c.translate(b.x,b.y); c.lineJoin="round";
      // A small bloom and a tapered trail indicate travel, not collision size.
      circle(c,0,0,8.4,a+"26");
      polygon(c,[0,-18,-2,0,2,0],a+"52");
      if (b.type===0) {
        c.rotate(b.side*.18);
        polygon(c,[-6,-4,6,-4,6,4,-6,4],a,"#fff1d4");
        polygon(c,[-5,-3,0,1,5,-3],"#fffade","#994963",.75);
      } else if (b.type===1) {
        // Meeting notes with a folded corner.
        polygon(c,[-4.5,-5,4.5,-5,4.5,2,1.5,5,-4.5,5],a,"#fffad5",1.25);
        c.fillStyle="#81355d"; c.fillRect(-3,-2.5,6,1.2); c.fillRect(-3,.5,4,1.2);
      } else if (b.type===2) {
        circle(c,0,0,5.7,"#dcfdff");circle(c,0,0,4.6,a);circle(c,0,0,2.2,"#22496b");
      } else if (b.type===3) {
        c.rotate(b.side*.46);
        polygon(c,[-5,-5,5,-5,0,6],a,"#fff7df",1.25);
        c.fillStyle="#b65e70"; c.fillRect(-3,-3,6,1.5);
      } else {
        // Deadline clocks.
        circle(c,0,0,6,a);circle(c,0,0,4.4,"#fff4df");
        if(!reduce)c.rotate(age+b.angle);
        polygon(c,[-.8,-3.8,.8,-3.8,.8,-.5,3.5,.7,2.7,2.2,-.8,.7],"#513360");
      }
      c.restore();
    }
    function supply(c,d){
      c.save();c.translate(d.x,d.y);
      const ink="#08333b",mint="#8effd6",cream="#fff4ce";
      circle(c,0,0,20,"#67ffcd26");
      polygon(c,[-9,-15,9,-15,16,-8,16,8,9,15,-9,15,-16,8,-16,-8],ink,mint,2);
      if(d.id==="shield"){
        polygon(c,[-9,-6,0,-10,9,-6,8,2,5,7,0,11,-5,7,-8,2],mint,cream);
        polygon(c,[0,-7,6,-4,5,2,0,8],"#2b98ad");
      }else if(d.id==="coffee"){
        circle(c,7,0,5,cream);circle(c,7,0,3,ink);
        polygon(c,[-10,-5,6,-5,4,7,-7,7],cream);
        c.fillStyle="#bb6945";c.fillRect(-8,-4,12,3);
        c.fillStyle=mint;c.fillRect(-6,-10,2,4);c.fillRect(0,-11,2,4);
      }else if(d.id==="snack"){
        circle(c,0,0,10,"#ffc476");
        for(const [x,y] of [[0,-5],[-4,1],[5,1],[1,6]])circle(c,x,y,1.9,"#7a3932");
      }else{
        circle(c,0,-1,7,"#ffce63");
        for(let j=0;j<8;j++){c.rotate(Math.PI/4);c.fillStyle=cream;c.fillRect(-1,-11,2,2);}
        c.fillStyle=mint;c.fillRect(-9,7,18,2);
      }
      circle(c,12,-12,7,mint);c.fillStyle=ink;
      c.fillRect(8,-13,8,2);c.fillRect(11,-16,2,8);
      c.restore();
    }
    function drawCue(c,cue,s,path){
      c.save();
      if(cue.kind==="fork"){
        const dangerX=2*path(s.time)-cue.x;
        c.strokeStyle="#ff9d7a";c.lineWidth=1.5;
        c.beginPath();
        for(let i=0;i<4;i++){const y=82+i*15;c.moveTo(dangerX-9,y);c.lineTo(dangerX+9,y+9);}
        c.stroke();
        polygon(c,[cue.x,76,cue.x-9,92,cue.x+9,92],"#9cffdf");
        c.strokeStyle="#9cffdf";c.lineWidth=1.4;c.setLineDash([4,4]);
        c.beginPath();c.moveTo(cue.x,92);c.lineTo(cue.x,HOME-12);c.stroke();
      }else if(cue.kind==="candidates"){
        c.strokeStyle="#ffd27f";c.lineWidth=1.5;c.setLineDash(reduce?[]:[5,4]);
        for(const d of [-1,1]){
          const x=cue.x+d*(cue.mag||32);
          c.strokeRect(x-15,68,30,28);
          c.beginPath();c.moveTo(x,96);c.lineTo(x,150);c.stroke();
        }
      }else if(cue.kind==="hand"){
        c.strokeStyle="#ffb37d";c.fillStyle="#ffb37d";c.lineWidth=1.6;
        c.beginPath();c.moveTo(cue.x-10,70);c.lineTo(cue.x+10,70);c.lineTo(cue.x+10,82);c.lineTo(cue.x+4,82);
        c.lineTo(cue.x+4,100);c.lineTo(cue.x-4,100);c.lineTo(cue.x-4,82);c.lineTo(cue.x-10,82);c.closePath();
        c.fill();c.stroke();
        c.strokeStyle="rgba(255,179,125,.6)";c.setLineDash(reduce?[]:[3,6]);
        c.beginPath();c.moveTo(cue.x,102);c.lineTo(cue.x,HOME-10);c.stroke();c.setLineDash([]);
        if(cue.x2!=null)polygon(c,[cue.x2,76,cue.x2-9,92,cue.x2+9,92],"#9cffdf");
      }else if(cue.kind==="return"){
        c.strokeStyle="#9cffdf";c.fillStyle="#9cffdf";c.lineWidth=1.5;c.setLineDash(reduce?[]:[4,4]);
        c.beginPath();c.moveTo(cue.x,88);c.lineTo(cue.x,HOME-14);c.stroke();c.setLineDash([]);
        for(let i=0;i<2;i++)polygon(c,[cue.x,72+i*8,cue.x-8,86+i*8,cue.x+8,86+i*8],"#9cffdf");
      }else{
        c.translate(cue.x,86);
        c.strokeStyle="#ffb788";c.setLineDash([5,5]);c.lineWidth=1.5;
        c.beginPath();c.moveTo(0,9);c.lineTo(0,99);c.stroke();
        polygon(c,[-7,-6,7,-6,0,5],"#ffb37d");
      }
      c.restore();
    }
    function itemLane(c,s,path){
      const d=s.drop,tArr=s.time+(HOME-d.y)/d.v;
      if(tArr-s.time>1.05)return;
      const x0=path(tArr),x1=d.x,y1=Math.max(d.y+16,140);
      c.save();
      c.strokeStyle=d.far?"#8be7ff":"#8effd6";c.lineWidth=1.4;
      c.setLineDash(reduce?[]:[3,5]);
      if(d.far){
        for(const off of [-1.8,1.8]){
          c.beginPath();c.moveTo(x0+off,HOME);c.lineTo(x1+off*1.5,y1);c.stroke();
        }
      }else{
        c.beginPath();c.moveTo(x0,HOME);c.lineTo(x1,y1);c.stroke();
      }
      c.setLineDash([]);
      const dir=Math.sign(x0-x1)||1;
      polygon(c,[x0-dir*2,HOME,x0-dir*10,HOME-4,x0-dir*10,HOME+4],"#8effd6");
      c.restore();
    }
    function streakRing(c, s) {
      if (!s.streak && !s.shield) return;
      const r = 20, n = 12;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + i * TAU / n;
        const on = s.shield ? true : i < s.streak;
        c.globalAlpha = on ? 1 : .3;
        c.fillStyle = s.shield ? "#94ffdc" : on ? (s.streak >= 10 ? "#ffe38a" : "#b8f5ff") : "#dfeeff";
        c.beginPath(); c.arc(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, on ? 1.9 : 1.1, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
    }
    function drawFx(c, s) {
      for (const f of s.fx || []) {
        const age = (s.tick - f.start) / 60;
        if (age < 0 || age > 1.05) continue;
        const k = age / 1.05;
        const big = f.kind === "hit" || f.kind === "pickup" || f.kind === "bonus" || f.kind === "block" || f.kind === "shield";
        c.save();
        c.globalAlpha = k < .7 ? 1 : Math.max(0, 1 - (k - .7) / .3);
        c.font = (big ? "900 15px " : "800 12px ") + "-apple-system,BlinkMacSystemFont,'Noto Sans KR',sans-serif";
        c.textAlign = "center";
        c.lineWidth = 3; c.strokeStyle = "rgba(5,14,34,.85)";
        const y = f.y - 8 - k * 22;
        c.strokeText(f.text, f.x, y);
        c.fillStyle = f.kind === "hit" ? "#ff8a80" : f.kind === "graze" ? "#ffe8a3" : f.kind === "bonus" ? "#ffd76a" : "#9cffe4";
        c.fillText(f.text, f.x, y);
        c.restore();
      }
    }
    function drawBanner(c, s, reduce) {
      const b = s.banner;
      if (!b) return;
      const age = (s.tick - b.start) / 60;
      if (age < 0 || age > 2.25) return;
      const fadeIn = Math.min(1, age / .18);
      const fadeOut = age > 1.85 ? Math.max(0, 1 - (age - 1.85) / .4) : 1;
      const cy = b.kind === "boss" ? 182 : 170;
      c.save();
      c.globalAlpha = fadeIn * fadeOut;
      if (!reduce && age < .24) c.translate(0, (1 - age / .24) * 8);
      c.textAlign = "center";
      if (b.kind === "clear") {
        c.fillStyle = "rgba(8,16,40,.74)"; c.fillRect(24, cy - 40, W - 48, 78);
        c.strokeStyle = "#ffd76a"; c.lineWidth = 1.5; c.strokeRect(24, cy - 40, W - 48, 78);
        c.fillStyle = "#ffe38a"; c.font = "900 26px -apple-system,BlinkMacSystemFont,'Noto Sans KR',sans-serif";
        c.fillText(b.title, W / 2, cy + 0);
        c.fillStyle = "#9cffe4"; c.font = "800 13px -apple-system,BlinkMacSystemFont,'Noto Sans KR',sans-serif";
        c.fillText(b.sub, W / 2, cy + 24);
      } else if (b.kind === "chapter") {
        c.fillStyle = "rgba(8,16,40,.55)"; c.fillRect(34, cy - 22, W - 68, 44);
        c.fillStyle = "#eaf3ff"; c.font = "900 21px -apple-system,BlinkMacSystemFont,'Noto Sans KR',sans-serif";
        c.fillText(b.title, W / 2, cy + 7);
      } else if (b.kind === "boss") {
        c.fillStyle = "rgba(40,10,26,.72)"; c.fillRect(38, cy - 20, W - 76, 40);
        c.strokeStyle = "#ff9d7a"; c.lineWidth = 1.2; c.strokeRect(38, cy - 20, W - 76, 40);
        c.fillStyle = "#ffd27f"; c.font = "900 17px -apple-system,BlinkMacSystemFont,'Noto Sans KR',sans-serif";
        c.fillText(b.title, W / 2, cy + 6);
      }
      c.restore();
    }
    function draw(game,hero=root.TeacherCast.teachers[0]) {
      const {s,path} = game, p=s.phase,c=ctx;
      if(lastSky!==p.index){backdrop=sky(p.index);lastSky=p.index;}
      c.setTransform(1,0,0,1,0,0);c.drawImage(backdrop,0,0);
      c.setTransform(scale,0,0,scale,0,0);
      if ((s.shake || 0) > 0 && !reduce) c.translate(Math.sin(s.tick * 2.3) * s.shake * .35, Math.cos(s.tick * 1.9) * s.shake * .35);
      const scroll = reduce ? 0 : s.time*32;
      for(let i=0;i<63;i++){
        const y=(i*67+scroll*(1+i%3*.35))%H;
        if(y>119)star(c,(i*i*41+71*i)%W,y,1+i%3*.48,"#b1dfff52");
      }
      for(let y=118+scroll%32;y<H;y+=32) {
        c.fillStyle="#70d7ed58"; c.fillRect(2,y,2,10);c.fillRect(W-4,y,2,10);
      }
      const cast=root.TeacherCast, member=cast.chapters[p.index];
      const frame=cast.storyFrame(p,s.time,hero);
      if(frame || p.boss){
        c.save();
        if(frame){
          const who=frame.who;
          c.fillStyle="#101837f5";c.fillRect(0,0,W,68);
          c.fillStyle=cast.tints[who.index];c.fillRect(0,66,W,2);
          cast.paint(c,who.index,39,34,60,who.human,reduce?0:s.time);
          c.textAlign="left";c.fillStyle=cast.tints[who.index];c.font="bold 14px sans-serif";
          c.fillText(frame.heading,77,26,p.boss?184:273);
          c.fillStyle="#fff7df";c.font="bold 16px sans-serif";
          c.fillText(frame.line,77,50,p.boss?208:274);
        }
        if(p.boss){
          cast.paint(c,p.index,frame?321:180,34,frame?58:67,false,reduce?0:s.time);
          c.fillStyle="#101837d9";c.fillRect(219,frame?5:16,49,25);
          c.fillStyle="#fff6da";c.font="bold 15px sans-serif";
          c.fillText(Math.ceil(p.end-s.time-(p.index<4?2.5:0))+"초",231,frame?23:34);
        }
        c.restore();
      }
      if (!p.rest) {
        // Dashed chalk marks indicate the moving gap, always behind the shots.
        c.strokeStyle="#83ffe48c";c.lineWidth=1.4;c.setLineDash([3,6]);c.beginPath();
        for(let y=HOME-65;y<=HOME+26;y+=3) c.lineTo(path(s.time+(HOME-y)/155),y);
        c.stroke();c.setLineDash([]);
        const x=path(s.time);
        for(const d of [-1,1])polygon(c,[x+d*14,HOME,x+d*20,HOME-4,x+d*20,HOME+4],"#9cffdf");
      }
      if(s.cue)drawCue(c,s.cue,s,path);
      if(s.drop){itemLane(c,s,path);supply(c,s.drop);}
      for(const b of s.shots)if(b.x>-10&&b.x<W+10&&b.y>-10&&b.y<H+10) {
        if(b.y < 63 && (frame || (p.boss && Math.abs(b.x-180)<38))) c.globalAlpha=.22;
        stationery(b,s.time);c.globalAlpha=1;
      }
      for(const f of s.sparks){
        const age=(s.tick-f.start)/28;
        c.globalAlpha=1-age;
        if(f.kind==="pickup"){
          for(let i=0;i<6;i++)star(c,f.x+(18+age*23)*Math.cos(i*TAU/6),f.y+(18+age*23)*Math.sin(i*TAU/6),4,"#89ffdf");
        }else if(f.kind==="graze")star(c,f.x,f.y-age*13,7,"#fff0a6");
        else{
          c.strokeStyle=f.kind==="hit"?"#ff837a":"#8bffeb";c.lineWidth=3;
          c.beginPath();c.arc(f.x,f.y,8+age*30,0,TAU);c.stroke();
        }
      }
      c.globalAlpha=1;
      if (!p.rest && (p.boss || p.warning) && !reduce) {
        const pulse = .5 + .5 * Math.sin(s.time * 7);
        const vg = c.createRadialGradient(W / 2, H / 2, 110, W / 2, H / 2, 280);
        vg.addColorStop(0, "rgba(255,92,70,0)");
        vg.addColorStop(1, "rgba(255,92,70," + (.07 + (p.boss ? .10 : .04) + pulse * .05).toFixed(3) + ")");
        c.fillStyle = vg; c.fillRect(-24, -24, W + 48, H + 48);
      }
      teacher(s,hero);
      streakRing(c,s);
      drawFx(c,s);
      drawBanner(c,s,reduce);
    }
    return {draw,resize};
  }
  root.TeacherSemesterScene=scene;
})(globalThis);
