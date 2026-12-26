/* READING THIS IF YOU KNOW PYTHON
   //  and /* are comments (like #)
   const = a name you won't reassign, let = a normal variable
   { } mark blocks (Python uses indentation)
   (a,b)=>{...} is a function (like def or lambda)
   for(const x of list) is "for x in list"
   && || ! mean and, or, not.  === means ==
   x?y:z means "y if x else z" */

// Grab the drawing surface (canvas) and the score text from the page
const cv=document.querySelector('canvas'),g=cv.getContext('2d'),hud=document.getElementById('hud');
// ===== TUNE ME: change these and see what happens =====
// GRAVITY: pull down the table. BALLS: lives. BUMPER_KICK: bumper strength.
// FLIP_SPEED: flipper snap. SAVE_SECONDS: free ball after a quick drain.
const GRAVITY=800, BALLS=3, BUMPER_KICK=520, FLIP_SPEED=18, SAVE_SECONDS=10;

// ===== The table: every wall is a line from (x1,y1) to (x2,y2) =====
// x goes right, y goes DOWN (0,0 is the top left corner)
// e = bounciness (0 is dead, 1 is very bouncy), kick = extra shove
const walls=[];
const wall=(x1,y1,x2,y2,e=.45,kick=0)=>walls.push({x1,y1,x2,y2,e,kick});
for(let i=0;i<28;i++){const a=Math.PI+i*Math.PI/28,b=a+Math.PI/28;
  wall(200+188*Math.cos(a),200+188*Math.sin(a),200+188*Math.cos(b),200+188*Math.sin(b),.3)}
wall(12,200,12,740); wall(388,200,388,700); wall(358,230,358,700); wall(358,690,388,690,.1);
wall(12,540,112,636,.2); wall(358,540,258,636,.2);              // guides to flippers
for(const m of [x=>x,x=>370-x]){                                // slingshots, mirrored
  wall(m(55),480,m(55),545); wall(m(55),545,m(100),585); wall(m(55),480,m(100),585,.4,380)}
for(const x of [110,160,210,260]) wall(x,80,x,115);             // lane dividers
// Each {..} is an object, much like a Python dict
const bumpers=[[120,200],[250,200],[185,278]].map(([x,y])=>({x,y,r:25,lit:0}));
let rods=[330,368,406].map(y=>({x:18,y,r:11,down:false}));
const lanes=[{x:135,c:'R',on:false},{x:185,c:'A',on:false},{x:235,c:'D',on:false}];
const flippers=[{x:112,y:638,dir:1,a:.5,w:0,up:false},{x:258,y:638,dir:-1,a:.5,w:0,up:false}];

bumpers.push({x:320,y:160,r:16,lit:0});

// ===== MISSIONS: add a line to add a mission. They play in order, then loop =====
// event = what counts ('spin','rod','creature','ramp' or 'lock'), need = how many
const MISSIONS=[
  {name:'Restore coolant: spin it',   event:'spin',     need:15},
  {name:'Reseat the fuel rods',       event:'rod',      need:3},
  {name:'Purge the brood',            event:'creature', need:4},
  {name:'Vent heat: shoot the ramp',  event:'ramp',     need:2},
  {name:'Restart core: lock 2 balls', event:'lock',     need:2}];

// New parts. The ramp is a list of [x,y] points the ball rides along
const RAMP=[[78,300],[70,160],[140,60],[270,65],[338,200],[338,520]];
const LOCK={x:324,y:258};
const spinner={x:326,y:366,a:0,v:0,turns:0};
const creatures=[{x:90,y:365,v:45},{x:250,y:455,v:-60}];

// ===== Game state =====
let ball,score,left,mult,melt,save,charge,charging=false,over=true,msg='Tap or press Space to start',msgT=1e9,balls=[],mission=0,count=0;
let best=0; try{best=+localStorage.getItem('dr-best')||0}catch(e){}
// Sound: beep(pitch, length in seconds, wave shape)
let ac;
function beep(f,d=.08,type='square'){if(!ac)return;const o=ac.createOscillator(),v=ac.createGain();
  o.type=type;o.frequency.value=f;v.gain.setValueAtTime(.06,ac.currentTime);
  v.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);o.connect(v).connect(ac.destination);o.start();o.stop(ac.currentTime+d)}
const say=(t,s=2)=>{msg=t;msgT=s};
// Sparks and screen shake. calm = the player asked their device for less motion
let sparks=[],shake=0;
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
function add(n){score+=n*mult*(melt>0?2:1);
  if(n>=5000)shake=.6;
  if(ball&&n>=100)for(let k=0;k<12;k++)sparks.push({x:ball.x,y:ball.y,vx:Math.random()*240-120,vy:Math.random()*240-160,life:.4,c:k%2?'#eaff8a':'#ff9a5a'})}
// say = show a message, add = score points, serve = new ball, start = new game
const newBall=(x,y,vx=0,vy=0)=>({x,y,vx,vy,r:9,gate:false,still:0,cool:1,ride:null});
function serve(){balls.push(newBall(373,678));charge=0}
const eject=()=>newBall(LOCK.x,LOCK.y+22,-120-Math.random()*120,120);

// Every target reports here. This moves the current mission forward
function emit(event){
  const m=MISSIONS[mission];
  if(over||m.event!==event)return false;
  count++;
  if(count>=m.need){
    add(10000);beep(880,.4);say(m.name+' done!',3);
    if(event==='lock'){balls.push(eject(),eject());melt=30;say('CORE ONLINE: multiball!',3)}
    mission=(mission+1)%MISSIONS.length;count=0;
    rods.forEach(r=>r.down=false)}
  return true}
function start(){score=0;left=BALLS;mult=1;melt=0;save=0;over=false;balls=[];mission=0;count=0;rods.forEach(r=>r.down=false);lanes.forEach(l=>l.on=false);serve();say('Hold to launch')}
const inLane=(b)=>b.x>358&&b.y>600;
function release(){const b=balls.find(inLane);
  if(charging&&!over&&b){b.vy=-(850+charge*650);save=SAVE_SECONDS;beep(110,.3,'sawtooth');say('')}charging=false;charge=0}
// Controls. side: 0 = left flipper, 1 = right flipper, 2 = launcher
function press(side){
  ac=ac||new (window.AudioContext||window.webkitAudioContext)();
  if(over){start();return}
  if(side===2||(side===1&&balls.some(inLane))){charging=true;return}
  flippers[side].up=true;beep(70,.05)}
function lift(side){if(side===2||side===1)release();if(side<2)flippers[side].up=false}
const keys={KeyZ:0,ArrowLeft:0,ShiftLeft:0,Slash:1,ArrowRight:1,ShiftRight:1,Space:2};
addEventListener('keydown',e=>{if(e.code in keys){e.preventDefault();if(!e.repeat)press(keys[e.code])}});
addEventListener('keyup',e=>{if(e.code in keys)lift(keys[e.code])});
const touches={};
addEventListener('pointerdown',e=>{const s=e.clientX<innerWidth/2?0:1;touches[e.pointerId]=s;press(s)});
for(const t of ['pointerup','pointercancel'])addEventListener(t,e=>{if(e.pointerId in touches){lift(touches[e.pointerId]);delete touches[e.pointerId]}});

// ===== Physics: find the closest point, push the ball out, bounce =====
function hit(px,py,rad,e,kick=0,svx=0,svy=0){
  const dx=ball.x-px,dy=ball.y-py,d=Math.hypot(dx,dy),min=ball.r+rad;
  if(d>=min||d===0)return false;
  const nx=dx/d,ny=dy/d;ball.x=px+nx*min;ball.y=py+ny*min;
  const vn=(ball.vx-svx)*nx+(ball.vy-svy)*ny;
  if(vn<0){ball.vx-=(1+e)*vn*nx;ball.vy-=(1+e)*vn*ny;
    if(kick&&vn<-40){ball.vx+=nx*kick;ball.vy+=ny*kick;add(50);beep(300)}}
  return true}
function closest(x1,y1,x2,y2){const dx=x2-x1,dy=y2-y1;
  const t=Math.max(0,Math.min(1,((ball.x-x1)*dx+(ball.y-y1)*dy)/(dx*dx+dy*dy)));return [x1+dx*t,y1+dy*t]}
// Runs the game forward by dt seconds: flippers first, then every ball
function step(dt){
  for(const f of flippers){const goal=f.up?-.5:.5,old=f.a;
    f.a+=Math.max(-FLIP_SPEED*dt,Math.min(FLIP_SPEED*dt,goal-f.a));f.w=(f.a-old)/dt}
  if(over)return;
  for(const b of [...balls]){ball=b;stepBall(dt)}
}
function stepBall(dt){
  if(ball.ride!==null){                           // riding the ramp
    ball.ride+=dt*4.5;
    const i=Math.floor(ball.ride),t=ball.ride-i;
    if(i>=RAMP.length-1){ball.ride=null;ball.vx=0;ball.vy=150;return}
    ball.x=RAMP[i][0]+(RAMP[i+1][0]-RAMP[i][0])*t;
    ball.y=RAMP[i][1]+(RAMP[i+1][1]-RAMP[i][1])*t;
    return}
  const oldY=ball.y;
  ball.cool-=dt;
  ball.vy+=GRAVITY*dt;
  const sp=Math.hypot(ball.vx,ball.vy);if(sp>1600){ball.vx*=1600/sp;ball.vy*=1600/sp}
  ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
  for(const w of walls)hit(...closest(w.x1,w.y1,w.x2,w.y2),1,w.e,w.kick);
  if(ball.x<335)ball.gate=true;
  if(ball.gate)hit(...closest(358,230,388,200),1,.4);
  for(const b of bumpers)if(hit(b.x,b.y,b.r,.5,BUMPER_KICK)){b.lit=.15;add(100)}
  for(const r of rods)if(!r.down&&hit(r.x,r.y,r.r,.6)){r.down=true;add(500);beep(520,.15);emit('rod');
    if(rods.every(q=>q.down))setTimeout(()=>rods.forEach(q=>q.down=false),1500)}
  if(MISSIONS[mission].event==='creature')
    for(const c of creatures)if(hit(c.x,c.y,13,.8,200)){add(1000);c.x=40+Math.random()*290;emit('creature')}
  // ramp entrance: only a fast enough shot makes it up
  if(ball.vy<-250&&Math.hypot(ball.x-RAMP[0][0],ball.y-RAMP[0][1])<20){ball.ride=0;add(750);beep(440,.3);emit('ramp')}
  // spinner: faster ball = longer spin
  if(Math.abs(ball.x-spinner.x)<22&&(oldY-spinner.y)*(ball.y-spinner.y)<0)spinner.v=sp/25;
  // ball lock
  if(ball.cool<=0&&Math.hypot(ball.x-LOCK.x,ball.y-LOCK.y)<15){
    const i=balls.indexOf(ball),locking=MISSIONS[mission].event==='lock';
    add(1500);beep(200,.4,'sine');balls.splice(i,1);
    if(locking&&count===0){emit('lock');say('Ball 1 locked',2);serve()}
    else{balls.push(eject());emit('lock')}
    return}
  for(const f of flippers){
    const tx=f.x+f.dir*62*Math.cos(f.a),ty=f.y+62*Math.sin(f.a),[px,py]=closest(f.x,f.y,tx,ty);
    const w=f.w*f.dir;
    hit(px,py,7,.25,0,-w*(py-f.y),w*(px-f.x))}
  for(const l of lanes)if(!l.on&&Math.abs(ball.x-l.x)<12&&Math.abs(ball.y-98)<8){l.on=true;add(250);beep(700);
    if(lanes.every(q=>q.on)){mult=Math.min(5,mult+1);lanes.forEach(q=>q.on=false);say('Multiplier x'+mult)}}
  ball.still=(sp<12&&!inLane(ball)&&!flippers.some(f=>f.up))?ball.still+dt:0;
  if(ball.still>2){ball.vy=-300;ball.vx=ball.x<185?150:-150;ball.still=0}
  if(ball.y>740){
    balls.splice(balls.indexOf(ball),1);beep(60,.5,'sawtooth');
    if(balls.length)return;                       // multiball: others still alive
    melt=0;
    if(save>0){say('Ball saved');serve();save=0}
    else if(--left>0){mult=1;serve();say('Ball lost')}
    else{over=true;best=Math.max(best,score);try{localStorage.setItem('dr-best',best)}catch(e){}
      say('Core offline. Tap to restart',1e9)}}
}
// Things that move on their own, once per frame
function update(dt){
  shake-=dt;
  for(const q of sparks){q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=300*dt;q.life-=dt}
  sparks=sparks.filter(q=>q.life>0);
  for(const c of creatures){c.x+=c.v*dt;if(c.x<40||c.x>330){c.v*=-1;c.x=Math.max(40,Math.min(330,c.x))}}
  spinner.a+=spinner.v*dt;spinner.v*=Math.pow(.4,dt);
  if(spinner.v<1)spinner.v=0;
  while(spinner.a>(spinner.turns+1)*Math.PI){spinner.turns++;add(50);beep(900,.03);emit('spin')}
}
function drawExtras(t){
  for(let i=1;i<RAMP.length;i++){line(...RAMP[i-1],...RAMP[i],'rgba(127,212,224,.5)',24);line(...RAMP[i-1],...RAMP[i],'rgba(16,23,29,.8)',19)}
  text('RAMP',78,330,'#7fd4e0',14);
  dot(LOCK.x,LOCK.y,15,MISSIONS[mission].event==='lock'?'#c6e24a':'#3b464d');dot(LOCK.x,LOCK.y,10,'#000');
  text('LOCK',LOCK.x,LOCK.y+30,'#59636b',14);
  const h=2+9*Math.abs(Math.cos(spinner.a));
  g.fillStyle='#c6e24a';g.fillRect(spinner.x-18,spinner.y-h/2,36,h);
  if(MISSIONS[mission].event==='creature')for(const c of creatures){
    for(let k=-1;k<2;k++){const w=3*Math.sin(t/80+k);
      line(c.x-18,c.y+k*9+w,c.x+18,c.y-k*9-w,'#a8436b',3)}
    dot(c.x,c.y,12,'#5c1f3d');dot(c.x-4,c.y-3,2,'#eaff8a');dot(c.x+4,c.y-3,2,'#eaff8a')}
  if(!over){const m=MISSIONS[mission];
    text(m.name,185,462,'#d9dfd6',17);text(count+' / '+m.need,185,480,'#c6e24a',16)}
}

// ===== Drawing =====
// line, dot and text are small helpers. draw() repaints the whole screen.
const line=(x1,y1,x2,y2,c,w)=>{g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()};
const dot=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill()};
const text=(t,x,y,c,s=18)=>{g.fillStyle=c;g.font=`700 ${s}px 'Barlow Condensed',sans-serif`;g.textAlign='center';g.fillText(t,x,y)};
// The background never changes, so paint it once onto a hidden canvas
const bg=document.createElement('canvas');bg.width=400;bg.height=720;
(()=>{const c=bg.getContext('2d');
  c.fillStyle='#10171d';c.fillRect(0,0,400,720);
  c.strokeStyle='#1c2830';                         // hull plates and rivets
  for(let y=0;y<720;y+=60)for(let x=(y/60%2)*-40;x<400;x+=80){c.strokeRect(x,y,80,60);
    c.fillStyle='#33434e';c.fillRect(x+5,y+5,3,3);c.fillRect(x+72,y+52,3,3)}
  c.save();c.beginPath();c.arc(200,200,180,Math.PI,0);c.clip();   // window into space
  const sky=c.createLinearGradient(0,20,0,190);sky.addColorStop(0,'#030510');sky.addColorStop(1,'#10171d');
  c.fillStyle=sky;c.fillRect(0,0,400,200);
  for(let k=0;k<90;k++){c.fillStyle=k%9?'#8fa3b8':'#fff';c.fillRect(Math.random()*400,Math.random()*170,1.5,1.5)}
  c.restore();
  c.save();c.beginPath();c.rect(12,698,346,22);c.clip();          // hazard stripes
  for(let x=-20;x<380;x+=28){c.fillStyle='#8a7420';c.beginPath();c.moveTo(x,720);c.lineTo(x+14,720);c.lineTo(x+36,698);c.lineTo(x+22,698);c.fill()}
  c.restore();
})();
const glow=(color,size=14)=>{g.shadowColor=color;g.shadowBlur=size};
const noGlow=()=>g.shadowBlur=0;
const ring=(x,y,r,c,w,a=0,b=7)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(x,y,r,a,b);g.stroke()};

// The reactor core: one segment of the ring lights per finished mission
function drawCore(t){
  const hot=melt>0,c=hot?'#ff5a36':'#7fd4e0',x=185,y=390,beat=Math.sin(t/(hot?90:450));
  const grad=g.createRadialGradient(x,y,2,x,y,46+beat*4);
  grad.addColorStop(0,hot?'#fff1d0':'#d8fbff');grad.addColorStop(.35,c);grad.addColorStop(1,'rgba(0,0,0,0)');
  g.globalAlpha=hot?1:.25+.15*mission;dot(x,y,52,grad);g.globalAlpha=1;
  for(let k=0;k<MISSIONS.length;k++){const a=k*7/MISSIONS.length*.897-Math.PI/2;
    ring(x,y,56,hot||k<mission?c:'#2a3a44',7,a,a+1.05)}
  ring(x,y,38,c,2,t/600,t/600+2);ring(x,y,38,c,2,t/600+Math.PI,t/600+5.1);
  text(hot?'MELTDOWN '+Math.ceil(melt):'x'+mult,x,y+8,'#fff',hot?18:24);
}
function draw(t){
  g.save();
  if(shake>0&&!calm)g.translate(Math.random()*6-3,Math.random()*6-3);
  g.drawImage(bg,0,0);
  if(melt>0){g.fillStyle=`rgba(255,40,20,${.12+.08*Math.sin(t/100)})`;g.fillRect(0,0,400,720)}
  drawCore(t);
  for(const w of walls){glow(w.kick?'#ff5a36':'#7fd4e0',w.kick?14:6);
    line(w.x1,w.y1,w.x2,w.y2,w.kick?'#ff5a36':'#8796a1',w.kick?5:4)}
  if(balls.some(b=>b.gate))line(358,230,388,200,'#7fd4e0',3);
  for(const l of lanes){glow('#c6e24a',l.on?16:0);text(l.c,l.x,104,l.on?'#c6e24a':'#46555f',24)}
  for(const b of bumpers){const on=b.lit>0;glow('#c6e24a',on?30:10);
    dot(b.x,b.y,b.r,on?'#eaff8a':'#33461c');noGlow();
    ring(b.x,b.y,b.r-4,'#c6e24a',2);dot(b.x,b.y,b.r*.62,'#0d140a');text('☢',b.x,b.y+b.r*.34,'#c6e24a',b.r)}
  for(const r of rods){glow('#ff5a36',r.down?0:16);dot(r.x,r.y,r.r,r.down?'#222a30':'#ff5a36');
    noGlow();dot(r.x,r.y,4,r.down?'#10171d':'#ffd9a0')}
  for(const f of flippers){const x=f.x+f.dir*62*Math.cos(f.a),y=f.y+62*Math.sin(f.a);
    glow('#7fd4e0');line(f.x,f.y,x,y,'#3f8f9c',15);noGlow();line(f.x,f.y,x,y,'#c9f4fa',5);dot(f.x,f.y,4,'#10171d')}
  noGlow();drawExtras(t);
  if(!over)for(const b of balls){
    for(let k=3;k>0;k--)dot(b.x-b.vx*k*.008,b.y-b.vy*k*.008,b.r-k*1.8,'rgba(170,210,230,.13)');
    const m=g.createRadialGradient(b.x-3,b.y-3,1,b.x,b.y,b.r);
    m.addColorStop(0,'#fff');m.addColorStop(.4,'#b8c4cc');m.addColorStop(1,'#4a555e');dot(b.x,b.y,b.r,m)}
  for(const q of sparks){g.globalAlpha=Math.max(0,q.life*2.5);g.fillStyle=q.c;g.fillRect(q.x,q.y,3,3)}
  g.globalAlpha=1;
  if(charging){glow('#ff5a36');g.fillStyle='#ff5a36';g.fillRect(392,690-charge*120,5,charge*120)}
  if(msgT>0&&msg){glow('#000',8);text(msg,185,510,'#fff',22)}
  noGlow();g.restore();
  hud.textContent=`Score ${score||0}  |  Balls ${left??BALLS}  |  Best ${best}`;
}
// The game loop: update, draw, then ask the browser to call frame() again
let last=performance.now();
function frame(t){
  const dt=Math.min(.03,(t-last)/1000);last=t;
  for(let i=0;i<10;i++)step(dt/10);              // small steps stop the ball tunnelling through walls
  if(charging)charge=Math.min(1,charge+dt);
  melt-=dt;update(dt);
  save-=dt;msgT-=dt;bumpers.forEach(b=>b.lit-=dt);
  draw(t);requestAnimationFrame(frame)}
requestAnimationFrame(frame);