/* 별빛교직 · 네 초등교사의 정년 도전. Original vector puppets, no images or font glyphs. */
(function(root){
 "use strict";
 const book=[
  {
    "n": "지민 선생님",
    "role": "신규 교사 · 1학년 담임",
    "card": "아직은 종례만 무사히 마쳐도 한숨 돌린다.",
    "prop": "업무 수첩",
    "hobby": "수첩 꾸미기",
    "like": "제때 오는 공문",
    "goal": "신규라 업무 적다더니, 작년엔 둘이 했대요.",
    "enter": "인수인계 파일 어디 있어요?",
    "exit": "내년엔 제가 적어 둘게요.",
    "last": "인수인계서는 책상 위에 뒀어요.",
    "human": true,
    "index": 5,
    "reply": "저도 작년에 못 받았어요.",
    "patternLine": {"id": 1, "text": "인수인계서에 ‘전임자에게 문의’라고만 써 있어요."}
  },
  {
    "n": "현우 선생님",
    "role": "만년 6부장 · 6학년 담임",
    "card": "희망 학년에 늘 저학년을 써 내지만 또 6학년이다.",
    "prop": "업무분장표",
    "hobby": "교직원 배구",
    "like": "빈 시간표",
    "goal": "희망 학년은 왜 쓰죠? 어차피 또 6학년인데.",
    "enter": "올해도 제가 6부장이래요.",
    "reply": "희망은 2학년 쓰셨잖아요.",
    "patternLine": {"id": 2, "text": "희망 학년은 바뀌었는데 배정표는 작년 거네요."},
    "exit": "내년엔 1학년 써 볼까요?",
    "last": "드디어 6학년에서 졸업하네요.",
    "human": true,
    "index": 0
  },
  {
    "n": "밀린 공문",
    "role": "새 학기",
    "title": "새 학기",
    "pattern": "업무분장",
    "move": "종이 날개",
    "card": "수업을 마치고 나면 공문이 한꺼번에 쏟아진다.",
    "enter": "오늘까지 제출!",
    "exit": "제출 완료",
    "hint": "봉투 사이로 이동",
    "retry": "봉투 사이로 지나세요.",
    "human": false,
    "index": 0
  },
  {
    "n": "추가 안건",
    "role": "교직원 회의",
    "title": "교직원 회의",
    "pattern": "회의 자료",
    "move": "마이크 울림",
    "card": "회의를 마치려는 참에 손이 또 올라온다.",
    "enter": "한 가지만 더요.",
    "exit": "회의 끝",
    "hint": "물결 사이로 이동",
    "retry": "물결이 갈라질 때 움직이세요.",
    "human": false,
    "index": 1
  },
  {
    "n": "민서 선생님",
    "role": "첫 보직 · 생활부장",
    "card": "부탁을 거절 못 해 덜컥 생활부장을 맡았다.",
    "prop": "상담 수첩",
    "hobby": "교무실 간식 고르기",
    "like": "안건 없는 회의",
    "goal": "회의 때 고개만 끄덕였는데 제가 맡았어요.",
    "enter": "상담 끝나면 퇴근해도 되죠?",
    "reply": "기록은 오늘까지래요.",
    "patternLine": {"id": 7, "text": "회의록에 제 이름이 벌써 들어가 있네요."},
    "exit": "일지까지 다 썼어요.",
    "last": "이번엔 딱 잘라 거절했어요.",
    "human": true,
    "index": 2
  },
  {
    "n": "부재중 전화",
    "role": "상담 주간",
    "title": "상담 주간",
    "pattern": "알림장",
    "move": "전화벨",
    "card": "수업이 끝나면 교실 전화에 빨간불이 켜져 있다.",
    "enter": "통화 요청이 왔어요.",
    "exit": "통화 완료",
    "hint": "고리 사이로 이동",
    "retry": "고리가 벌어질 때 움직이세요.",
    "human": false,
    "index": 2
  },
  {
    "n": "인원 점검",
    "role": "체험학습",
    "title": "체험학습",
    "pattern": "버스 탑승",
    "move": "두 줄로 이동",
    "card": "줄을 바꿔 설 때마다 인원수가 달라진다.",
    "enter": "출발 전에 한 번 더!",
    "exit": "전원 탑승",
    "hint": "깃발 사이로 이동",
    "retry": "두 줄 사이로 천천히 움직이세요.",
    "human": false,
    "index": 3
  },
  {
    "n": "은정 선생님",
    "role": "복직한 3학년 담임",
    "card": "종례 후엔 옆 반 몫까지 커피를 두 잔 내린다.",
    "prop": "커피 두 잔",
    "hobby": "교실 화분 가꾸기",
    "like": "동학년 수다",
    "goal": "육아 시간 쓰는 날마다 회의를 잡네요.",
    "enter": "오늘은 일찍 가시죠?",
    "reply": "퇴근 직전에 결재가 돌아왔어요.",
    "patternLine": {"id": 18, "text": "퇴근 누르려는데 결재가 돌아왔어요."},
    "exit": "남은 일은 내일 해요.",
    "last": "오늘은 제시간에 퇴근해요.",
    "human": true,
    "index": 4
  },
  {
    "n": "생기부 마감",
    "role": "마지막 학기",
    "title": "마지막 학기",
    "pattern": "학기 말",
    "move": "시곗바늘",
    "card": "마감 직전엔 꼭 오타가 하나 더 보인다.",
    "enter": "마감 임박!",
    "exit": "입력 완료",
    "hint": "바늘 사이로 이동",
    "retry": "시곗바늘이 벌어질 때 움직이세요.",
    "human": false,
    "index": 4
  }
];
 const teachers=book.filter(c=>c.human);
 const people=teachers.map(c=>[c.n,c.role,c.enter,c.exit]);
 // Chapter positions and portrait IDs are independent of the four menu slots.
 const partners=[teachers[1],teachers[0],teachers[2],teachers[1],teachers[3]];
 const scenes=[["회의 자료는 다 읽으셨죠?","방금 단톡방에 올라왔는데요.","다음 회의 날짜만 잡았네요."],["버스 결재가 또 반려됐어요.","견적서도 다시 받아야 해요?","이제야 출발하겠네요."]];
 const chapters=book.filter(c=>!c.human).map((b,i)=>{
   const partner=partners[i], lines=i===1?scenes[0]:i===3?scenes[1]:[partner.enter,partner.reply,partner.exit];
   return {...b,name:b.n,quote:b.enter,partner,lines};
 });
 function storyFrame(p,t,hero=teachers[0]){
   const i=p.index,b=chapters[i],a=b.partner,age=t-p.start;
   // A teacher can lead their own scene. A colleague then answers.
   const responder=hero===a?teachers.find(x=>x!==a):hero;
   const [opening,reply,closing]=b.lines;
   if(p.warning)return {who:b,heading:"!  "+b.n+"  ·  "+b.move,line:b.enter};
   if(p.boss&&i===4&&age<8.5){
     if(age<5)return {who:a,heading:a.n,line:opening};
     return {who:responder,heading:responder.n,line:reply};
   }
   if(p.boss)return null;
   if(p.rest&&p.end-t<=2.5)return {who:a,heading:a.n,line:closing};
   if(p.rest)return {who:hero,heading:hero.n,line:["","회의 전에 물 좀 마실게요.","상담 기록부터 정리할게요.","결재는 제가 올릴게요."][i]};
   if(age<3.4)return {who:a,heading:a.n,line:opening};
   if(age<6.9)return {who:responder,heading:responder.n,line:reply};
   return null;
 }
 const tints=["#ff906a","#fb89be","#65d6f0","#ffcb60","#c897ff","#60e3c4"];
 function paint(c,i,x,y,size,human=false,time=0){
  c.save();c.translate(x,y);c.scale(size/100,size/100);
  c.lineWidth=2.7;c.lineJoin="round";c.lineCap="round";
  const ink="#191c42",ivory="#fff3d0",gold="#ffc967",a=tints[i],dark=["#a84047","#863565","#3565ae","#c4543d","#674498","#248e92"][i];
  function fill(color,edge=ink){
   if(color){c.fillStyle=color;c.fill();}
   if(edge){c.strokeStyle=edge;c.stroke();}
  }
  function disk(x,y,r,color,edge,ry=r){
   c.beginPath();c.ellipse(x,y,r,ry,0,0,Math.PI*2);fill(color,edge);
  }
  function poly(color,...v){
   c.beginPath();c.moveTo(v[0],v[1]);for(let j=2;j<v.length;j+=2)c.lineTo(v[j],v[j+1]);c.closePath();fill(color);
  }
  function arc(color,...v){
   c.beginPath();c.moveTo(...v.slice(0,2));
   for(let j=2;j<v.length;j+=4)c.quadraticCurveTo(...v.slice(j,j+4));fill(null,color);
  }
  function pair(fn){for(const d of [-1,1]){c.save();c.scale(d,1);fn(d);c.restore();}}
  function eyes(y=1){
   pair(()=>{disk(9,y,2.5,ink,null,4);disk(8,y-1.5,.95,"white",null);disk(14,y+5,3,"#f379748c",null,1.8);});
  }
  const beat=Math.sin(time*2.3);
  if(human){
   const hair=["#773e4c","#554569","#30274b","#672e44","#382847","#51314e"][i];
   const skin=["#ffd4a6","#ffdcbd","#db936a","#ffca90","#f6b37a","#ffd5b2"][i];
   if(i===5)disk(-19,-26,13,hair);
   if(i===0)disk(0,-13,30,hair,ink,25);
   if(i===2)disk(0,-1,29,hair,ink,34);
   if(i===4)disk(21,-19,13,hair,ink,18);
   disk(0,30,33,dark,ink,13);
   poly(a,-31,33,-20,12,0,8,20,12,31,33,0,42);
   poly(ivory,-12,13,0,27,12,13);
   disk(0,-10,29,hair);disk(0,-4,24,skin,ink,23);
   pair(()=>disk(24,-1,4,skin));
   poly(hair,-26,-7,-24,-24,-13,-32,8,-32,24,-23,26,-5,14,-13,8,-21,-1,-13,-1,-19,-11,-12,-18,-12);
   eyes(-3);arc(ink,-4,6,0,10,4,6);
   if(i===2)disk(19,-21,5,a);
   if(i===0){poly(hair,-24,-16,-18,-36,-7,-31,2,-40,12,-31,25,-31,24,-15,4,-21,-9,-14);}
   if(i===4){
    function mug(x,y){
      disk(x+7,y,4,null,ivory);
      poly(ivory,x-8,y-6,x+7,y-6,x+5,y+7,x-6,y+7);
      disk(x,y-6,7,"#92563a",ink,2);
    }
    mug(-14,29);mug(12,29);
   }
   else if(i===5){
    pair(()=>poly(ivory,0,24,19,19,19,34,0,39));
    disk(-10,28,3,"#ec7559",null);arc(dark,4,29,10,26,15,26);
   }else if(i===0){
    poly(dark,-16,21,15,21,15,40,-16,40);
    poly(ivory,-11,24,10,24,10,36,-11,36);disk(0,28,3,a,null);
   }else {poly(ivory,3,29,22,20,26,33,6,39);arc(dark,10,31,15,29,20,27);}
  }else if(i===0){
   // Incoming documents. The two outer sheets fold along the same axis as the first wave.
   pair(()=>{c.rotate(beat*.08);poly(a,6,11,26,-23,46,-25,40,12,20,25);poly(ivory,15,12,30,-17,41,-19,35,6);});
   poly("#fff8e8",-23,-34,10,-34,23,-21,23,32,-23,32);
   poly(a,10,-34,10,-21,23,-21);
   c.fillStyle=dark;c.fillRect(-15,-23,17,3);c.fillRect(-15,-16,25,2);
   eyes(1);arc(ink,-4,10,0,7,4,10);disk(12,21,6,null,"#ce4d50");
  }else if(i===1){
   // A meeting microphone with sound waves on either side.
   pair(()=>{arc(a,27,-21,37,-10,27,0);arc(a,33,-28,48,-10,33,8);});
   poly(a,-4,10,4,10,4,32,-4,32);disk(0,33,19,dark,ink,5);
   arc(ivory,-23,-5,-23,17,0,17,23,17,23,-5);
   disk(0,-14,17,a,ink,24);
   c.fillStyle=dark;for(let y=-29;y<=-21;y+=4)c.fillRect(-8,y,16,2);
   eyes(-8);disk(0,0,2.3,ink,null);
  }else if(i===2){
   // Classroom landline.
   c.rotate(beat*.055);
   poly(a,-36,23,-25,-14,25,-14,36,23,30,32,-30,32);
   poly(ivory,-38,-11,-38,-25,-24,-34,24,-34,38,-25,38,-11,23,-11,18,-21,-18,-21,-23,-11);
   disk(27,-30,6,"#ff6349");
   poly(ivory,-19,-10,19,-10,19,9,-19,9);eyes(-1);
   for(let k=-1;k<=1;k++)for(let j=0;j<2;j++)disk(k*10,16+j*8,2.8,dark,null);
   pair(()=>arc(a,40,-32,46,-24,43,-16));
  }else if(i===3){
   // Yellow field-trip bus.
   pair(()=>{disk(22,31,7,ink,ink,9);disk(36,-7,5,a,ink,8);});
   poly(gold,-32,-22,-23,-32,23,-32,32,-22,32,28,-32,28);
   poly("#f8faff",-25,-15,25,-15,25,9,-25,9);
   poly(dark,-15,-27,15,-27,15,-20,-15,-20);
   eyes(-3);arc(ink,-4,4,0,7,4,4);
   pair(()=>disk(22,19,5,ivory));c.fillStyle=ink;c.fillRect(-10,18,20,4);
  }else{
   // End-of-term school record and deadline clock.
   poly(dark,-31,-31,17,-31,25,-23,25,32,-31,32);
   poly(ivory,-25,-25,17,-25,17,26,-25,26);
   c.fillStyle=dark;for(let j=0;j<4;j++)c.fillRect(-19,-15+9*j,24,2);
   poly(a,-16,-37,7,-37,7,-22,-16,-22);
   c.translate(12,7);disk(0,0,27,a);disk(0,0,23,ivory);
   c.save();for(let k=0;k<12;k++){c.rotate(Math.PI/6);arc(dark,0,-20,0,-19,0,-18);}
   c.rotate(beat*.15);poly(a,-3,-5,0,-19,3,-5,0,-1);c.restore();
   eyes(3);arc(ink,-3,11,0,8,3,11);
  }
  c.restore();
 }
 root.TeacherCast=Object.freeze({teachers,people,chapters,tints,paint,book,storyFrame});
})(globalThis);
