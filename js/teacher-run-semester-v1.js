/* 별빛교직. Pure, local, fixed-step simulation. One logical field on every display. */
(function (root) {
  "use strict";
  const W = 360, H = 450, HOME = 382, HZ = 60, END = 190 * HZ, LIMIT = 210;
  const levels = ["easy", "normal", "hard", "very_hard", "extreme"];
  if(!root.TeacherCast) return;
  const bounds = [0,30,80,130,180,190];
  const chapters = root.TeacherCast.chapters.map((c,i)=>[bounds[i],bounds[i+1],c.title,c.pattern,c.name]);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // Relative segment, including the case where both objects cross in a single step.
  function distance(ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const u = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(ax + dx * u, ay + dy * u);
  }
  function phase(t,rank=0) {
    let index = 0;
    while (index < 4 && t >= chapters[index][1]) index++;
    const [start, end, title, pattern, crisis] = chapters[index];
    const left = end - t;
    const rest = index < 4 && (left <= 2.5 || (end - start === 50 && t - start >= 20 && t - start < 22));
    const warning = !rest && ((left <= 12+(4-rank)*.16 && left > 10 && index<4) || (index === 4 && t < 181.5));
    const boss = !rest && !warning && left <= 10;
    return {index, title, start, end, rest, warning, boss,
      name: rest ? "쉬는 시간" : warning ? "곧 " + crisis : boss ? crisis : pattern};
  }
  // Each row is a rhythm, not a damage multiplier. Chapters rotate the lead
  // shape; the boss alternates its signature with a rank-specific counterline.
  const routes = [
    [[0,0,1],[1,1,0],[2,2,1],[3,0,3],[4,1]],
    [[1,0,1,3],[3,1,0],[2,3,2,0],[1,3,4],[4,3]],
    [[2,0,3,1],[1,5,2],[5,2,4,1],[3,5,0,2],[4,2,0]],
    [[3,1,5,0],[2,5,3,1],[4,2,5,0],[5,4,3,2],[4,5,1]],
    [[4,5,2,0,3],[5,1,4,3,2],[3,2,4,5,1],[2,4,0,5,3],[4,3,5,2]]
  ];
  const forms=["공문 물결","회의 자료 부채","전화벨 고리","깃발 교차","시계 회전","결재선 조준"];
  // Local counterparts of teacher-run-4-rules. No score or account effects.
  const goods=[
    {id:"shield",name:"교권 보호막"}, {id:"coffee",name:"따뜻한 커피"},
    {id:"snack",name:"동료의 간식"}, {id:"vacation",name:"방학"}
  ];
  function create(tier) {
    const rank = levels.indexOf(tier);
    if (rank < 0) throw new RangeError("Unknown school difficulty");
    const hp = [150, 125, 100, 90, 78][rank];
    const s = {
      tick: 0, time: 0, age: 24, score: 0, base: 0, phase: phase(0,rank), tier, rank,
      x: 180, y: HOME, hp, maxHP: hp, lives: [3, 2, 2, 1, 1][rank],
      hits: 0, graze: 0, streak: 0, shield: 0, inv: 0, waves: 0, cleared: 0,
      done: false, win: false, shots: [], sparks: [], note: "", noteUntil: 0,
      cue:null, form:"", drop:null, picked:0, spawned:0, guardItem:false, coffee:0, vacation:0
    };
    let next = 60, beat=0, nextDrop=104;
    // A slow bend followed by a faster swing; speed stays below 115 units/s.
    const path = t => 180 + (65 + rank*5)*Math.sin(t*(.70+.033*rank)+.33*Math.sin(.59*t))
      + (9+rank)*Math.sin(1.91*t);
    const note = (label, duration = 70) => { s.note = label; s.noteUntil = s.tick + duration; };
    function spark(x, y, kind) {
      if (s.sparks.length < 32) s.sparks.push({x, y, kind, start: s.tick});
    }
    function position(b) {
      const a=(s.tick-b.start)/HZ, q=b.i, side=b.side;
      const t=a*1.85+b.angle, u=Math.min(1,a*.75);
      let y=b.origin+b.v*a, x=0;
      switch(b.form){
        case 0: // A folded sheet opening out into a travelling wave.
          x=24*q+10*(1+Math.cos(t+q*.73));
          y+=26*Math.sin(q*.76-t+side*.95); break;
        case 1: // Fan with two hinges that open on alternate sides.
          x=q*(10+u*17)+7*(1+Math.sin(t+side));
          y-=q*q*.89+q*3*(1+side*b.flip); break;
        case 2: { // Pairs of rolling telephone dials.
          const angle=q*2*Math.PI/b.group+b.angle+a*side*2.2;
          x=34+81*Math.floor(q/b.group)+31*Math.cos(angle);
          y+=31*Math.sin(angle)-Math.floor(q/b.group)*22;
          break;
        }
        case 3: // Two staggered lines cross, then open into chevrons.
          x=21*q+7*(1+Math.cos(t+side));
          y-=Math.abs(q-b.mid)*18+(side===b.flip?0:34); break;
        case 4: { // Clock hands counter-rotate around two moving pivots.
          const arm=(q%5)*18, angle=a*2.35*b.flip+side+b.angle+Math.floor(q/5)*Math.PI;
          x=72+arm*Math.cos(angle); y+=arm*Math.sin(angle); break;
        }
        case 5: // The stamp takes a snapshot, never steers towards a moving player.
          x=17*q+3*(1+Math.cos(t));
          y-=q*11; break;
      }
      b.y=y;
      const center=path(s.time+(HOME-y)/b.v);
      // Reveal the same moving opening in the final approach. A short line
      // above HOME is also safe for a player following the marked path.
      const away=clamp((HOME-y-46)/232,0,1);
      const edge=center+side*(b.gap+x);
      let top=edge;
      if(b.form===1)top=180+side*(14+15*q);
      if(b.form===3)top=180-side*(24+q*21);
      if(b.form===5)top=b.aim+side*(10+q*12);
      b.x=edge+(top-edge)*away;
    }
    function wave() {
      const p=s.phase, type=p.index, waveId=s.waves++;
      const seq=routes[rank][type];
      const form=p.boss ? (beat%2===0||!rank?type:seq[(beat>>1)%seq.length]) : seq[beat%seq.length];
      const v=104+rank*15+type*9+(p.boss?21:0)+(form===3?12:0);
      const count=form===2?8+2*Math.floor(rank/2):form===4?10:7+rank;
      const gap=41-rank*3-(p.boss?4:0)-type;
      const aim=s.x, flip=waveId%2?1:-1;
      s.form=forms[form];
      if(form===5)s.cue={x:aim,until:s.tick+48};
      // A complete formation is admitted as a unit.
      if(s.shots.length+count*2<=LIMIT){
        for(const side of [-1,1])for(let i=0;i<count;i++){
          const b={side,i,type,form,boss:p.boss,angle:beat*.87+type*.41,flip,aim,
            mid:Math.floor(count/2),group:count/2,origin:[-34,-9,-38,-15,-78,-54][form],
            start:s.tick,v,gap,r:form===2?5:5.5,near:false};
          position(b);s.shots.push(b);
        }
      }
      const pulse=[0,10,-6,6,-2][beat%5];
      const pair=rank>=2 && beat%4===1;
      next=s.tick+Math.max(33, (s.tick<420?96:85)-rank*7-type*3-(p.boss?14:0)+pulse+(pair?-15:0));
      beat++;
    }
    function items(oldX,oldY){
      const p=s.phase;
      if(s.drop===null && s.tick>=nextDrop && !p.boss && p.end-s.time>16 &&
         !(p.end-p.start===50 && s.time-p.start>=16 && s.time-p.start<22)){
        const n=s.spawned++, v=90+7*rank, at=s.time+(HOME-65)/v;
        const side=(n%2===0?1:-1);
        // Do not place rewards on the guide itself. First catch is forgiving.
        const x=clamp(path(at)+side*(n===0?27:42+rank*3),26,W-26);
        s.drop={...goods[n%4],x,y:65,v};
        nextDrop=s.tick+HZ*(8+rank*.75);
      }
      const d=s.drop;
      if(!d)return;
      const y=d.y;d.y+=d.v/HZ;
      if(distance(d.x-oldX,y-oldY,d.x-s.x,d.y-s.y)<=20){
        s.drop=null; s.picked++;
        if(d.id==="shield"){
          if(!s.shield){s.shield=1;s.guardItem=true;note("교권 보호막 · 1회 방어");}
          else note("보호막 유지 · 최대 1개");
        }else if(d.id==="vacation"){
          s.vacation=5*HZ;s.inv=Math.max(s.inv,s.vacation);note("방학 · 5초 무적");
        }else{
          const coffee=d.id==="coffee",amount=Math.min(coffee?17:25,s.maxHP-s.hp);
          s.hp+=amount;
          if(coffee)s.coffee=6*HZ;
          note(coffee?"커피 · 속도 ↑"+(amount?" +"+amount:""):amount?"간식 · 체력 +"+amount:"간식 · 체력 가득");
        }
        spark(s.x,s.y,"pickup");
      }else if(d.y>H+18)s.drop=null;
    }
    function hit(b) {
      s.streak = 0;
      s.inv = 82;
      if (s.shield) {
        s.shield = 0;
        spark(s.x, s.y, "guard");
        note(s.guardItem?"보호막으로 막았어요!":"동료가 막아 줬어요!");s.guardItem=false;
        return;
      }
      s.hits++;
      s.hp = Math.max(0, s.hp - [21, 23, 24, 26, 28][rank]);
      spark(b.x, b.y, "hit");
      note("피격 · 잠시 무적");
      if (s.hp === 0) {
        if (--s.lives <= 0) {s.done=true;s.drop=s.cue=null;}
        else { s.hp = s.maxHP; s.inv = 136; note("체력 회복"); }
      }
    }
    function step(dx = 0, dy = 0) {
      if (s.done) return;
      const oldX = s.x, oldY = s.y, previous = s.phase;
      const speed = (s.coffee?280:224) / HZ, k = Math.min(1, speed / (Math.hypot(dx, dy) || 1));
      s.x = clamp(s.x + dx * k, 12, W - 12);
      s.y = clamp(s.y + dy * k, 78, H - 18);
      s.tick++;
      s.time = s.tick / HZ;
      s.age = 24 + Math.floor(s.time / 5);
      s.phase = phase(s.time,rank);
      s.inv = Math.max(0, s.inv - 1);
      if(s.coffee)s.coffee--;
      if(s.vacation)s.vacation--;
      if(s.cue&&s.tick>=s.cue.until)s.cue=null;
      if (s.tick % 6 === 0) s.base += 2;
      // Retirement is reached at the end boundary, before any new contact.
      if (s.tick === END) {
        s.cleared++;
        s.base += 350;
        s.score = s.base * 2;
        s.drop=s.cue=null;
        s.done = s.win = true;
        return;
      }
      if (s.phase.rest && !previous.rest) {
        s.shots.length = 0; s.drop=s.cue=null;beat=0;
        const healed = Math.min(s.maxHP - s.hp, 14);
        s.hp += healed;
        if (previous.boss) { s.cleared++; s.base += 350; }
        note(healed ? "체력 +" + healed : "체력 가득", 105);
      }
      if (s.phase.warning && !previous.warning) {
        s.shots.length = 0; s.drop=s.cue=null;beat=0;
        next = s.phase.index===4 ? 181.5*HZ : (s.phase.end-10)*HZ;
      }
      if (!s.phase.rest && !s.phase.warning) {
        if (s.tick>=next) wave();
        items(oldX,oldY);
      }
      for (let i = s.shots.length - 1; i >= 0 && !s.done; i--) {
        const b = s.shots[i], x = b.x, y = b.y;
        position(b);
        const d = distance(x - oldX, y - oldY, b.x - s.x, b.y - s.y);
        const contact = d <= b.r + 3;
        // Credit a pass only after the dot has cleared the hazard. A collision
        // on the way in must never earn its own shield or graze award.
        if (contact && !s.inv) hit(b);
        if (s.inv) b.pending = false;
        if (!contact && !s.inv && !b.near && d <= b.r + 16) b.pending = true;
        if (b.pending && d > b.r + 16) {
          b.pending = false;
          b.near = true;
          s.graze++;
          s.base += 12;
          spark(b.x, b.y, "graze");
          if (++s.streak >= 12) {
            s.streak = 0;
            if (!s.shield) { s.shield = 1; note("동료 도움 · 1회 방어"); }
            else { s.base += 120; note("추가 스침 +120점"); }
          }
        }
        if (contact || b.y > H + 45) s.shots.splice(i, 1);
      }
      while (s.sparks.length && s.tick - s.sparks[0].start > 28) s.sparks.shift();
      s.score = s.base;
      if (s.tick >= s.noteUntil) s.note = "";
    }
    return {s, step, path};
  }
  root.TeacherSemester = Object.freeze({create, distance, phase, levels: Object.freeze(levels),
    W, H, HOME, HZ, END, LIMIT});
})(globalThis);
