/* 별빛교직 · 학교 사람들과 다섯 고비. Original vector puppets, no images or font glyphs. */
(function(root){
 "use strict";
 const book=[
  {
    "n": "우리 반 담임",
    "role": "24세 임용",
    "card": "첫해엔 종례만 무사히 마쳐도 뿌듯했다.",
    "prop": "머그잔",
    "hobby": "교실 꾸미기",
    "like": "종례 후 커피",
    "enter": "얘들아, 반가워!",
    "exit": "마지막 종례를 마쳤어요.",
    "human": true,
    "index": 5
  },
  {
    "n": "만년 6부장",
    "role": "동학년",
    "card": "해마다 저학년을 써 내도 또 6학년이다.",
    "prop": "출석부",
    "hobby": "학급 사진 찍기",
    "like": "졸업식",
    "enter": "공문 보셨어요?",
    "reply": "제가 취합할게요.",
    "exit": "기한 안에 보냈네요.",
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
    "n": "교감 선생님",
    "role": "공개 수업",
    "card": "신규 선생님 공개 수업엔 꼭 맨 뒤에 앉는다.",
    "prop": "수업 참관록",
    "hobby": "동화 구연",
    "like": "아침 독서",
    "enter": "공개 수업은 금요일 어때요?",
    "reply": "그날은 두 반이 겹쳐요.",
    "exit": "그럼 목요일로 하죠.",
    "human": true,
    "index": 1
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
    "n": "학부모",
    "role": "상담 주간",
    "card": "담임에게 보낼 문자는 꼭 소리 내 읽어 본다.",
    "prop": "알림장",
    "hobby": "그림책 읽어 주기",
    "like": "하굣길 대화",
    "enter": "지금 통화 괜찮으세요?",
    "reply": "네, 말씀하세요.",
    "exit": "상담 때 뵐게요.",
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
    "n": "우리 반 반장",
    "role": "6학년",
    "card": "버스에 탄 친구들을 세다 늘 자기를 빼먹는다.",
    "prop": "체험학습 명단",
    "hobby": "학급 신문 만들기",
    "like": "자리 바꾸기",
    "enter": "한 명이 안 탔어요!",
    "reply": "너까지 세면?",
    "exit": "저까지 스물넷이에요!",
    "human": true,
    "index": 3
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
    "n": "옆 반 선생님",
    "role": "동학년 교사",
    "card": "수업이 끝나면 옆 반 몫까지 커피를 두 잔 내린다.",
    "prop": "커피 두 잔",
    "hobby": "교실 화분 가꾸기",
    "like": "동학년 수다",
    "enter": "커피 한잔하세요.",
    "reply": "고마워요. 곧 끝나요.",
    "exit": "그동안 애쓰셨어요.",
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
 const people=book.filter(c=>c.human).sort((a,b)=>a.index-b.index).map(c=>[c.n,c.role,c.enter,c.exit]);
 const chapters=book.filter(c=>!c.human).map((b,i)=>({...b,name:b.n,quote:b.enter,friend:people[i],partner:book[2*i+1]}));
 function storyFrame(p,t){
   const i=p.index,b=chapters[i],a=b.partner,age=t-p.start;
   if(p.warning)return {who:b,heading:"!  "+b.n+"  ·  "+b.move,line:b.enter};
   if(p.boss&&i===4&&age<8.5){
     if(age<5)return {who:a,heading:a.n,line:a.enter};
     return {who:book[0],heading:"담임",line:a.reply};
   }
   if(p.boss)return null;
   if(p.rest&&p.end-t<=2.5)return {who:a,heading:a.n,line:a.exit};
   if(p.rest)return {who:book[0],heading:"담임",line:["","이제 운동장에 나가 볼까?","물 한 모금 마실게요.","다 탔네요. 출발해 주세요."][i]};
   if(age<3.4)return {who:a,heading:a.n,line:a.enter};
   if(age<6.9)return {who:book[0],heading:"담임",line:a.reply};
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
   if(i===0||i===5)disk(-19,-26,13,hair);
   if(i===2)disk(0,-1,29,hair,ink,34);
   if(i===4)disk(21,-19,13,hair,ink,18);
   disk(0,30,33,dark,ink,13);
   poly(a,-31,33,-20,12,0,8,20,12,31,33,0,42);
   poly(ivory,-12,13,0,27,12,13);
   disk(0,-10,29,hair);disk(0,-4,24,skin,ink,23);
   pair(()=>disk(24,-1,4,skin));
   if(i===1){poly(hair,-26,-5,-22,-28,6,-35,25,-22,25,-9,4,-22,-11,-14);arc("#bca1ad",-20,-17,-16,-24,-5,-26);}
   else poly(hair,-26,-7,-24,-24,-13,-32,8,-32,24,-23,26,-5,14,-13,8,-21,-1,-13,-1,-19,-11,-12,-18,-12);
   eyes(-3);arc(ink,-4,6,0,10,4,6);
   if(i===1){pair(()=>disk(10,-3,7,null,ink));arc(ink,-3,-3,0,-5,3,-3);}
   if(i===3){disk(0,-30,26,a,ink,11);poly(gold,-25,-26,5,-29,33,-24,4,-20,-25,-21);}
   if(i===2||i===0)disk(19,-21,5,a);
   if(i===4||i===5){
    function mug(x,y){
      disk(x+7,y,4,null,ivory);
      poly(ivory,x-8,y-6,x+7,y-6,x+5,y+7,x-6,y+7);
      disk(x,y-6,7,"#92563a",ink,2);
    }
    if(i===4){mug(-14,29);mug(12,29);}
    else mug(0,31);
   }
   else {poly(ivory,3,29,22,20,26,33,6,39);arc(dark,10,31,15,29,20,27);}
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
 root.TeacherCast=Object.freeze({people,chapters,tints,paint,book,storyFrame});
})(globalThis);
