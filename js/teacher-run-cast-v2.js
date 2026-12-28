/* 별빛교직 · 열 시 반의 보리차. Original vector puppets, no images or font glyphs. */
(function(root){
 "use strict";
 const book=[
  {
    "n": "여울",
    "role": "담임 교사",
    "card": "신규 교사 시절엔 매일 무사히 퇴근하는 게 목표였다.",
    "enter": "이것만 하고 마셔야지.",
    "exit": "아, 따뜻하다. 한 잔 더 드릴까요?",
    "prop": "찻잔",
    "human": true,
    "index": 5,
    "hobby": "산책",
    "like": "보리차"
  },
  {
    "n": "도담",
    "role": "옆 반 담임",
    "card": "해마다 저학년을 1지망으로 쓰는 ‘만년 6부장’이다.",
    "enter": "선생님, 이쪽 좀 잡아 줘요.",
    "exit": "아휴, 진작 부탁할걸.",
    "prop": "드라이버",
    "reply": "제가 잡을게요. 한번 당겨 봐요.",
    "human": true,
    "index": 0,
    "hobby": "그림책 수집",
    "like": "공구 세트"
  },
  {
    "n": "천 장의 날개",
    "role": "종이학",
    "title": "새 학기",
    "pattern": "시간표 소나기",
    "move": "접힌 날개",
    "card": "부탁을 거절하지 못해 올해는 생활부장까지 맡았다.",
    "enter": "한 줄만 더 접으면 돼!",
    "exit": "어? 바람이 들어오네.",
    "hint": "날개 사이로 난 길을 따라가요.",
    "retry": "종이가 가라앉으면 다시 펴 봐요.",
    "human": false,
    "index": 0,
    "hobby": "종이접기",
    "like": "색종이"
  },
  {
    "n": "이음",
    "role": "교감",
    "card": "후배 교사의 첫 공개 수업 땐 맨 뒷자리에 앉아 응원한다.",
    "enter": "아까 손 드신 분, 말씀해 보세요.",
    "exit": "그럼 날짜부터 다시 잡죠.",
    "prop": "볼펜",
    "reply": "저요. 두 반 다 제가 들어가요.",
    "human": true,
    "index": 1,
    "hobby": "배드민턴",
    "like": "가족 저녁 모임"
  },
  {
    "n": "물밑의 종",
    "role": "유리로 만든 종",
    "title": "교직원 회의",
    "pattern": "메모의 물결",
    "move": "겹물결",
    "card": "회의실에서 누가 목소리를 높이면 물속으로 쏙 숨는다.",
    "enter": "쉿. 또 다투면 어쩌지?",
    "exit": "잠깐, 아직 말이 안 끝났어.",
    "hint": "두 물결이 갈라진 틈으로 가요.",
    "retry": "말이 끊긴 자리부터 다시 들어요.",
    "human": false,
    "index": 1,
    "hobby": "잠수",
    "like": "조용한 아침"
  },
  {
    "n": "온유",
    "role": "학부모",
    "card": "담임 선생님께 보낼 문자는 꼭 소리 내어 읽어 본다.",
    "enter": "선생님, 하나만 여쭤볼게요.",
    "exit": "아, 그때 비가 왔군요.",
    "prop": "운동화",
    "reply": "네. 지금은 시간 넉넉해요.",
    "human": true,
    "index": 2,
    "hobby": "빵 굽기",
    "like": "아이와 산책"
  },
  {
    "n": "밤을 줍는 소라",
    "role": "전화기 속 소라",
    "title": "상담 주간",
    "pattern": "연락 수첩",
    "move": "메아리 고리",
    "card": "상대가 먼저 전화를 끊을 때까지 수화기를 들고 있다.",
    "enter": "여보세요? 여보세요?",
    "exit": "끊어도 돼. 이제 들었어.",
    "hint": "두 고리 사이의 점선을 좇아요.",
    "retry": "벨이 멎을 때까지 잠깐 기다려요.",
    "human": false,
    "index": 2,
    "hobby": "소리 녹음",
    "like": "빗소리"
  },
  {
    "n": "솔",
    "role": "6학년 길잡이",
    "card": "동네 지도를 그릴 때는 붕어빵 가게부터 표시한다.",
    "enter": "선생님, 한 명이 안 탔어요.",
    "exit": "스물넷! 저까지 스물넷이에요.",
    "prop": "지도",
    "reply": "솔아, 넌 몇 번째야?",
    "human": true,
    "index": 3,
    "hobby": "자전거 타기",
    "like": "팥붕어빵"
  },
  {
    "n": "길 잃은 북극성",
    "role": "손바닥 나침반",
    "title": "체험학습",
    "pattern": "깃발 행렬",
    "move": "네 갈래 길",
    "card": "체험학습 전날엔 지도에서 버스가 갈 길을 몇 번씩 짚어 본다.",
    "enter": "스물셋. 또 스물셋이야!",
    "exit": "아, 나를 들고 있던 애!",
    "hint": "두 깃발 사이로 천천히 움직여요.",
    "retry": "우리, 첫 번째 아이부터 다시 세자.",
    "human": false,
    "index": 3,
    "hobby": "별자리 찾기",
    "like": "버스 앞자리"
  },
  {
    "n": "해봄",
    "role": "행정실 주무관",
    "card": "점심시간이면 동료와 볕 드는 창가에 앉아 귤을 나눠 먹는다.",
    "enter": "오늘은 저도 좀 앉을래요.",
    "exit": "잠깐만요. 제 잔도 있어요.",
    "prop": "양철 잔",
    "reply": "주무관님, 보리차 드실래요?",
    "human": true,
    "index": 4,
    "hobby": "화분 가꾸기",
    "like": "따뜻한 양말"
  },
  {
    "n": "열세 시의 시계",
    "role": "방학 당번 시계",
    "title": "마지막 방학",
    "pattern": "마지막 종",
    "move": "바늘 부채",
    "card": "퇴근까지 십 분이 남으면 그새 할 일을 하나 더 찾는다.",
    "enter": "십 분이면 하나 더 해.",
    "exit": "벌써 열 시 반이네.",
    "hint": "바늘이 벌어질 때 점선에 맞춰요.",
    "retry": "차가 식기 전에 다시 만나요.",
    "human": false,
    "index": 4,
    "hobby": "시계 수리",
    "like": "초침 소리"
  }
];
 const people=book.filter(c=>c.human).sort((a,b)=>a.index-b.index).map(c=>[c.n,c.role,c.enter,c.exit]);
 const chapters=book.filter(c=>!c.human).map((b,i)=>({...b,name:b.n,quote:b.enter,friend:people[i],partner:book[2*i+1]}));
 function storyFrame(p,t){
   const i=p.index,b=chapters[i],a=b.partner,age=t-p.start;
   if(p.warning)return {who:b,heading:"!  "+b.n+"  ·  "+b.move,line:b.enter};
   if(p.boss&&i===4&&age<8.5){
     if(age<5)return {who:a,heading:a.role+"  "+a.n,line:a.enter};
     return {who:book[0],heading:"담임  여울",line:a.reply};
   }
   if(p.boss)return null;
   if(p.rest&&p.end-t<=2.5)return {who:a,heading:a.role+"  "+a.n,line:a.exit};
   if(p.rest)return {who:book[0],heading:"쉬는 시간  ·  여울",line:["","잠깐, 여기 앉아도 되죠?","전화는 여기까지. 물 한 모금.","솔아, 천천히 세어 봐."][i]};
   if(age<3.4)return {who:a,heading:a.role+"  "+a.n,line:a.enter};
   if(age<6.9)return {who:book[0],heading:"담임  여울",line:a.reply};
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
   const hair=["#773e4c","#554569","#30274b","#672e44","#703958","#51314e"][i];
   const skin=["#ffd4a6","#ffdcbd","#db936a","#ffca90","#f6b37a","#ffd5b2"][i];
   if(i===0||i===5)disk(-19,-26,13,hair);
   if(i===2)disk(0,-1,29,hair,ink,34);
   if(i===4)pair(()=>disk(23,-12,11,hair));
   disk(0,30,33,dark,ink,13);
   poly(a,-31,33,-20,12,0,8,20,12,31,33,0,42);
   poly(ivory,-12,13,0,27,12,13);
   disk(0,-10,29,hair);disk(0,-4,24,skin,ink,23);
   pair(()=>disk(24,-1,4,skin));
   if(i===1){poly(hair,-26,-5,-22,-28,6,-35,25,-22,25,-9,4,-22,-11,-14);arc("#bca1ad",-20,-17,-16,-24,-5,-26);}
   else poly(hair,-26,-7,-24,-24,-13,-32,8,-32,24,-23,26,-5,14,-13,8,-21,-1,-13,-1,-19,-11,-12,-18,-12);
   eyes(-3);arc(ink,-4,6,0,10,4,6);
   if(i===1||i===4){pair(()=>disk(10,-3,7,null,ink));arc(ink,-3,-3,0,-5,3,-3);}
   if(i===3){disk(0,-30,26,a,ink,11);poly(gold,-25,-26,5,-29,33,-24,4,-20,-25,-21);}
   if(i===2||i===0)disk(19,-21,5,a);
   if(i===5)poly(ivory,-8,28,-7,39,5,40,6,29);
   else {poly(ivory,3,29,22,20,26,33,6,39);arc(dark,10,31,15,29,20,27);}
  }else if(i===0){
   pair(()=>{c.rotate(beat*.085);poly(a,6,1,47,-29,41,3,24,23,9,22);poly(ivory,11,6,47,-29,32,1);poly(dark,14,11,40,5,23,24);});
   poly(dark,-13,16,-19,38,0,30,19,38,13,16);disk(0,3,21,ivory);
   poly(a,-20,-3,-19,-24,-7,-19,2,-35,10,-20,21,-23,19,-4,0,-12);
   eyes(0);poly(gold,-6,5,0,12,6,5);
  }else if(i===1){
   pair(()=>{disk(30,-6,8,dark);arc(a,37,-22,48,-5,39,9);});
   disk(0,-30,10,gold);disk(0,-30,4,dark);disk(beat*4,27,10,gold);
   c.beginPath();c.moveTo(-34,19);c.quadraticCurveTo(-25,14,-22,-9);c.bezierCurveTo(-18,-35,18,-35,22,-9);c.quadraticCurveTo(25,14,34,19);c.closePath();fill(a);
   disk(0,20,34,dark,ink,6);arc(ivory,-14,-10,-12,-17,-6,-18);eyes();
   disk(0,8,2,ink,null);
  }else if(i===2){
   poly(a,-10,23,-45,10,-32,-14,-16,-10,-1,-36,17,-21,39,-17,41,10,15,28);
   disk(8,-5,27,dark);disk(6,-6,21,a);disk(6,-6,13,ivory);disk(9,-5,7,dark);
   disk(-9,13,24,ivory,ink,16);c.save();c.translate(-9,12);eyes();c.restore();
   for(let j=0;j<3;j++)disk(-33+j*6,-14-j*10-beat*2,3+j*.75,ivory);
  }else if(i===3){
   c.save();c.rotate(beat*.2);disk(0,0,30,dark);
   for(let k=0;k<4;k++){c.rotate(Math.PI/2);poly(k%2?a:ivory,-10,-19,0,-46,10,-19,0,-14);poly(dark,0,-46,10,-19,0,-14);}
   c.restore();disk(0,0,20,a);disk(0,0,16,ivory);eyes(-2);arc(ink,-4,6,0,3,4,6);
  }else{
   pair(()=>{poly(dark,11,8,41,-23,36,8,19,32,29,42,7,39);disk(24,-24,15,a,ink,10);});
   disk(0,0,33,dark);disk(0,0,28,ivory);
   c.save();for(let k=0;k<12;k++){c.rotate(Math.PI/6);arc(dark,0,-25,0,-23,0,-21);}
   c.rotate(.2+beat*.18);poly(a,-3,-10,0,-28,3,-10,0,-5);c.restore();
   eyes(2);arc(ink,-3,10,0,12,3,10);poly(gold,0,-40,6,-33,0,-26,-6,-33);
  }
  c.restore();
 }
 root.TeacherCast=Object.freeze({people,chapters,tints,paint,book,storyFrame});
})(globalThis);
