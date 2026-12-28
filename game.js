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
const GRAVITY=720, BALLS=3, BUMPER_KICK=520, FLIP_SPEED=18, SAVE_SECONDS=10;

// ===== The table: every wall is a line from (x1,y1) to (x2,y2) =====
// x goes right, y goes DOWN (0,0 is the top left corner)
// e = bounciness (0 is dead, 1 is very bouncy), kick = extra shove
const walls=[];
const wall=(x1,y1,x2,y2,e=.45,kick=0)=>walls.push({x1,y1,x2,y2,e,kick});
for(let i=0;i<28;i++){const a=Math.PI+i*Math.PI/28,b=a+Math.PI/28;
  wall(230+218*Math.cos(a),100+218*Math.sin(a),230+218*Math.cos(b),100+218*Math.sin(b),.3)}
wall(12,100,12,880); wall(448,100,448,840); wall(418,130,418,840); wall(418,830,448,830,.1);
wall(12,693,152,769,.2); wall(418,693,278,769,.2);              // guides to flippers
for(const m of [x=>x,x=>430-x]){                                // slingshots, mirrored
  wall(m(65),614,m(65),679); wall(m(65),679,m(112),716); wall(m(65),614,m(112),716,.4,380)}
for(const x of [115,165,215,265,315]) wall(x,-25,x,10);             // lane dividers
// Each {..} is an object, much like a Python dict
const bumpers=[[215,215],[170,282],[260,282]].map(([x,y])=>({x,y,r:19,lit:0}));
let rods=[[18,368],[215,525],[407,180],[23,566]].map(([x,y])=>({x,y,r:11,down:false}));
const lanes=[...'CORE'].map((c,i)=>({x:140+i*50,c,on:false}));
// side: 0 = left button, 1 = right button.  len = flipper length
const makeFlipper=(x,y,side,len)=>({x,y,side,len,dir:side?-1:1,a:.5,w:0,up:false});
const flippers=[makeFlipper(148,778,0,56),makeFlipper(282,778,1,56),
                makeFlipper(14,500,0,42), makeFlipper(416,540,1,42)];   // small upper pair
const thick=f=>f.len>50?[9,5]:[7,4];   // [radius at pivot, radius at tip]
// Wedges: each is two walls making a triangle that closes off a small flipper's underside
for(const [edge,tip,low] of [[12,50,560],[418,379,605]]){const top=edge>200?539:499,y=edge>200?560:520;wall(edge,top,tip,y,.3); wall(tip,y,edge,low,.3)}
flippers.forEach(f=>f.rest=.5);
flippers[3].rest=flippers[3].a=.5;   // bigger = tip points further down
const setFlippers=(side,up)=>flippers.forEach(f=>{if(f.side===side)f.up=up&&!tilted});   // dead while tilted

bumpers.push({x:370,y:150,r:16,lit:0});

// ===== MISSIONS: add a line to add a mission. They play in order, then loop =====
// event = what counts ('spin','rod','creature','ramp' or 'lock'), need = how many
const MISSIONS=[
  {name:'Spell PURGE: flush vents',   event:'purge',    need:5},
  {name:'Restore coolant: spin it',   event:'spin',     need:15},
  {name:'Reseat the fuel rods',       event:'rod',      need:4},
  {name:'Purge the brood',            event:'creature', need:6},
  {name:'Vent heat: shoot the ramp',  event:'ramp',     need:2},
  {name:'Restart core: lock 2 balls', event:'lock',     need:2},
  {name:'Spell LOCKDOWN: seal decks',  event:'lockdown', need:8}];

// New parts. The ramp is a list of [x,y] points the ball rides along
// smooth() turns a few corner points into a curve with STEPS points between each pair
const STEPS=10;
function smooth(pts){
  const out=[];
  for(let i=0;i<pts.length-1;i++){
    const a=pts[Math.max(0,i-1)],b=pts[i],c=pts[i+1],d=pts[Math.min(pts.length-1,i+2)];
    for(let k=0;k<STEPS;k++){const t=k/STEPS;
      out.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)))}}
  out.push(pts[pts.length-1]);return out}
const RAMP=smooth([[66,90],[73,55],[95,22],[130,-2],[230,-24],[325,-6],[376,52],[382,122],[362,192],[344,272],[342,385],[350,475],[383,562],[388,660]]);
const LOCK={x:398,y:258};
const spinner={x:380,y:372,a:0,v:0,turns:0};
// The alley: two angled walls. Its mouth points down toward the left flipper
// Hockey-stick lane: angled mouth toward the drain, then straight up the right side.
// The shooter lane wall (x=418) is the right guide, and this rail is the left one
const LANE_RAIL=[[360,360,378,330],[378,330,378,200]];
LANE_RAIL.forEach(r=>wall(...r,.3));
// The blue ramp's wide mouth: [right side, left side], each ending where the rails begin
const FUNNEL=[[[90,132],[77.8,92]],
              [[40,148],[54.2,88]]].map(smooth);
for(const side of FUNNEL)for(let i=0;i<side.length-1;i+=3)wall(...side[i],...side[Math.min(i+3,side.length-1)],.3);
// Wedge on the wall, right of the spinner mouth
wall(418,350,400,392,.3); wall(400,392,418,408,.3);
// Backing walls behind LOCKDOWN, so letters only light from the drain side
wall(90,132,195,95,.4);
// Cap over the corner by the ramp mouth, sloped so a ball rolls off to the right
wall(79,86,196,96,.3); wall(235,95,340,132,.4);
// Each creature crawls between min and max. Add a line to add a creature
const creatures=[{x:90, y:365,v:45, min:50, max:170},
                 {x:270,y:440,v:-60,min:220,max:320},
                 {x:150,y:590,v:50, min:110,max:320},
                 {x:200,y:158,v:-35,min:165,max:265}];

bumpers.push({x:140,y:50,r:16,lit:0},{x:290,y:50,r:16,lit:0});
// Second ramp: shoots up the middle-right and returns to the LEFT flipper
const RAMP2=smooth([[320,235],[345,110],[265,-55],[120,-55],[35,100],[50,285],[28,432]]);
// Word targets: short walls that light up. Each letter has two ends (x1,y1)-(x2,y2)
const makeWord=(word,spot)=>({event:word.toLowerCase(),list:[...word].map((c,i)=>({c,...spot(i),on:false}))});
// LOCKDOWN: four letters on each side, like a roof over the middle bumpers
const roof=i=>{const x=92+(i%4)*27,y=140-(i%4)*9.5;
  return i<4?{x1:x,y1:y,x2:x+20,y2:y-7,tx:x+11,ty:y+14}
            :{x1:237+(i%4)*27,y1:104.5+(i%4)*9.5,x2:257+(i%4)*27,y2:111.5+(i%4)*9.5,tx:246+(i%4)*27,ty:126+(i%4)*9.5}};
// PURGE: straight down the left wall
const side=i=>({x1:14,y1:185+i*34,x2:14,y2:207+i*34,tx:30,ty:201+i*34});
const WORDS=[makeWord('LOCKDOWN',roof),makeWord('PURGE',side)];
const clearWords=()=>WORDS.forEach(w=>w.list.forEach(t=>t.on=false));
let auto=0,autoT=0;   // multiball balls still waiting in the launch bay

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
function add(n){if(tilted)return;score+=n*mult*(melt>0?2:1);
  if(n>=5000)shake=.6;
  if(ball&&n>=100)for(let k=0;k<12;k++)sparks.push({x:ball.x,y:ball.y,vx:Math.random()*240-120,vy:Math.random()*240-160,life:.4,c:k%2?'#eaff8a':'#ff9a5a'})}
// say = show a message, add = score points, serve = new ball, start = new game
const newBall=(x,y,vx=0,vy=0)=>({x,y,vx,vy,r:9,gate:false,still:0,cool:1,ride:null,noRamp:0});
function serve(){balls.push(newBall(433,818));charge=0}
const eject=()=>newBall(LOCK.x,LOCK.y+22,-120-Math.random()*120,120);

// Every target reports here. This moves the current mission forward
function emit(event){if(tilted)return false;
  const m=MISSIONS[mission];
  if(over||m.event!==event)return false;
  count++;
  if(count>=m.need){
    add(10000);beep(880,.4);say(m.name+' done!',3);
    if(event==='lock'){auto=3;autoT=2;melt=35;say('MULTIBALL: get ready!',2)}
    mission=(mission+1)%MISSIONS.length;count=0;
    rods.forEach(r=>r.down=false);clearWords()}
  return true}
function start(){score=0;left=BALLS;mult=1;melt=0;save=0;over=false;tilted=false;heat=0;balls=[];auto=0;clearWords();mission=0;count=0;rods.forEach(r=>r.down=false);lanes.forEach(l=>l.on=false);serve();say('Hold to launch')}
const inLane=(b)=>b.x>418&&b.y>740;
function release(){const b=balls.find(inLane);
  if(charging&&!over&&b){b.vy=-(1000+charge*580);save=SAVE_SECONDS;beep(110,.3,'sawtooth');say('')}charging=false;charge=0}
// Controls. side: 0 = left flipper, 1 = right flipper, 2 = launcher
let paused=false;
const pauseBtn=document.createElement('button');
pauseBtn.textContent='Pause';
pauseBtn.style.cssText='font:inherit;color:#d9dfd6;background:#1c2830;border:1px solid #59636b;border-radius:4px;padding:2px 12px';
document.querySelector('header').appendChild(pauseBtn);
function togglePause(){
  if(over)return;
  paused=!paused;charging=false;charge=0;flippers.forEach(f=>f.up=false);
  pauseBtn.textContent=paused?'Resume':'Pause';pauseBtn.blur()}
pauseBtn.addEventListener('pointerdown',e=>e.stopPropagation());   // don't also flip
pauseBtn.addEventListener('click',togglePause);
addEventListener('keydown',e=>{if((e.code==='KeyP'||e.code==='Escape')&&!e.repeat)togglePause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused)togglePause()});
// BUMP and TILT. Each bump adds 1 "heat", which cools by 1 every 3 seconds
const TILT_WARN=1.3, TILT_LIMIT=2.2, BUMP_POWER=140;
let heat=0,tilted=false;
function bump(){
  const loose=balls.filter(b=>b.ride===null&&!inLane(b));
  if(over||paused||tilted||!loose.length)return;
  for(const b of loose){b.vy-=BUMP_POWER;b.vx+=(Math.random()-.5)*BUMP_POWER*1.4}
  shake=.25;heat+=1;beep(90,.15,'sawtooth');
  if(heat>TILT_LIMIT){tilted=true;save=0;auto=0;melt=0;
    flippers.forEach(f=>f.up=false);say('TILT!',4);beep(55,1,'sawtooth')}
  else if(heat>TILT_WARN)say('DANGER',1.5)}
const bumpBtn=document.createElement('button');   // for phones
bumpBtn.textContent='BUMP';
bumpBtn.style.cssText='position:fixed;left:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));font:700 18px inherit;color:#ffb13b;background:rgba(10,16,14,.85);border:2px solid #ffb13b;border-radius:30px;padding:12px 18px;touch-action:none';
document.body.appendChild(bumpBtn);
bumpBtn.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();bump()});
function press(side,touch){
  if(paused)return;
  ac=ac||new (window.AudioContext||window.webkitAudioContext)();
  if(over){start();return}
  if(side===2&&!balls.some(inLane)){bump();return}           // Space bumps once the ball is in play
  if(side===2||(touch&&side===1&&balls.some(inLane))){charging=true;return}   // phones launch from the right side
  setFlippers(side,true);beep(70,.05)}
function lift(side,touch){if(side===2||(touch&&side===1))release();if(side<2)setFlippers(side,false)}
const keys={KeyZ:0,ArrowLeft:0,ShiftLeft:0,Slash:1,ArrowRight:1,ShiftRight:1,Space:2};
addEventListener('keydown',e=>{if(e.code in keys){e.preventDefault();if(!e.repeat)press(keys[e.code])}});
addEventListener('keyup',e=>{if(e.code in keys)lift(keys[e.code])});
const touches={};
addEventListener('pointerdown',e=>{const s=e.clientX<innerWidth/2?0:1;touches[e.pointerId]=s;press(s,true)});
for(const t of ['pointerup','pointercancel'])addEventListener(t,e=>{if(e.pointerId in touches){lift(touches[e.pointerId],true);delete touches[e.pointerId]}});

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
  for(const f of flippers){const goal=f.up?f.rest-1:f.rest,speed=FLIP_SPEED*(f.len>50?1.12:f===flippers[3]?1.3:1),   /* upper right gets extra punch */old=f.a;
    f.a+=Math.max(-speed*dt,Math.min(speed*dt,goal-f.a));f.w=(f.a-old)/dt}
  if(over)return;
  for(const b of [...balls]){ball=b;stepBall(dt)}
}
function stepBall(dt){
  if(ball.ride!==null){                           // riding the ramp
    const k=Math.floor(ball.ride),p=ball.path;
    ball.ride+=dt*600/Math.max(2,Math.hypot(p[k+1][0]-p[k][0],p[k+1][1]-p[k][1]));
    const i=Math.floor(ball.ride),t=ball.ride-i;
    const path=ball.path;
    if(i>=path.length-1){ball.ride=null;ball.vx=0;ball.vy=150;return}
    ball.x=path[i][0]+(path[i+1][0]-path[i][0])*t;
    ball.y=path[i][1]+(path[i+1][1]-path[i][1])*t;
    return}
  const oldY=ball.y;
  ball.cool-=dt;
  ball.vy+=GRAVITY*dt;
  const sp=Math.hypot(ball.vx,ball.vy);if(sp>1600){ball.vx*=1600/sp;ball.vy*=1600/sp}
  ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
  const vxIn=ball.vx;                              // sideways speed before any bounce
  for(const w of walls)hit(...closest(w.x1,w.y1,w.x2,w.y2),1,w.e,w.kick);
  if(ball.x<395)ball.gate=true;
  if(ball.gate)hit(...closest(418,130,448,100),1,.4);
  for(const b of bumpers)if(hit(b.x,b.y,b.r,.5,BUMPER_KICK)){b.lit=.15;add(100)}
  for(const r of rods)if(!r.down&&hit(r.x,r.y,r.r,.6)){r.down=true;add(500);beep(520,.15);emit('rod');
    if(rods.every(q=>q.down))setTimeout(()=>rods.forEach(q=>q.down=false),1500)}
  if(MISSIONS[mission].event==='creature')
    for(const c of creatures)if(hit(c.x,c.y,13,.8,200)){add(1000);c.x=c.min+Math.random()*(c.max-c.min);emit('creature')}
  // blue ramp: anything moving up inside the funnel, unless it just bounced off PURGE
  ball.noRamp-=dt;
  const inFunnel=ball.x>46&&ball.x<88&&ball.y>90&&ball.y<148-(ball.x-44)*.35&&!(ball.noRamp>0);
  const atOrange=Math.hypot(ball.x-RAMP2[0][0],ball.y-RAMP2[0][1])<20;
  if((inFunnel&&ball.vy<-100)||(atOrange&&ball.vy<-250)){ball.ride=0;ball.path=inFunnel?RAMP:RAMP2;add(750);beep(440,.3);emit('ramp')}
  for(const w of WORDS)for(const t of w.list)
  {
    const touched=w.event==='purge'                  // inlaid pads: no bounce, just contact
      ? vxIn<-110&&ball.x<30&&ball.y>t.y1-2&&ball.y<t.y2+2
      : hit(...closest(t.x1,t.y1,t.x2,t.y2),3,.7,120)&&ball.y>(t.y1+t.y2)/2;
    if(touched&&!t.on){t.on=true;add(300);beep(600);emit(w.event)}}
  // spinner: faster ball = longer spin
  if(Math.abs(ball.x-spinner.x)<24&&(oldY-spinner.y)*(ball.y-spinner.y)<0)spinner.v=sp/25;
  // ball lock
  if(MISSIONS[mission].event==='lock'&&ball.cool<=0&&Math.hypot(ball.x-LOCK.x,ball.y-LOCK.y)<15){
    const i=balls.indexOf(ball),locking=MISSIONS[mission].event==='lock';
    add(1500);beep(200,.4,'sine');balls.splice(i,1);
    if(locking&&count===0){emit('lock');say('Ball 1 locked',2);serve()}
    else{if(!locking)balls.push(eject());emit('lock')}
    return}
  for(const f of flippers){
    const tx=f.x+f.dir*f.len*Math.cos(f.a),ty=f.y+f.len*Math.sin(f.a),[px,py]=closest(f.x,f.y,tx,ty);
    const w=f.w*f.dir;
    const [r1,r2]=thick(f);
    hit(px,py,r1+(r2-r1)*Math.hypot(px-f.x,py-f.y)/f.len,.25,0,-w*(py-f.y),w*(px-f.x))}
  for(const l of lanes)if(!l.on&&Math.abs(ball.x-l.x)<18&&(oldY-4)*(ball.y-4)<0){l.on=true;add(250);beep(700);
    if(lanes.every(q=>q.on)){mult=Math.min(5,mult+1);lanes.forEach(q=>q.on=false);say('Multiplier x'+mult)}}
  ball.still=(sp<12&&!inLane(ball)&&!flippers.some(f=>f.up))?ball.still+dt:0;
  if(ball.still>2){ball.vy=-300;ball.vx=ball.x<215?150:-150;ball.still=0}
  if(ball.y>880){
    balls.splice(balls.indexOf(ball),1);beep(60,.5,'sawtooth');
    if(balls.length||auto>0)return;                       // multiball: others still alive
    melt=0;tilted=false;heat=0;
    if(save>0){say('Ball saved');serve();save=0}
    else if(--left>0){mult=1;serve();say('Ball lost')}
    else{over=true;best=Math.max(best,score);try{localStorage.setItem('dr-best',best)}catch(e){}
      say('Core offline. Tap to restart',1e9)}}
}
// Things that move on their own, once per frame
function update(dt){
  // multiball: fire one ball at a time up the launch lane
  if(auto>0&&(autoT-=dt)<=0&&!balls.some(inLane)){serve();const b=balls[balls.length-1];b.vy=-1350;auto--;autoT=1.5;beep(110,.3,'sawtooth')}
  shake-=dt;heat=Math.max(0,heat-dt/3);
  for(const q of sparks){q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=300*dt;q.life-=dt}
  sparks=sparks.filter(q=>q.life>0);
  for(const c of creatures){c.x+=c.v*dt;if(c.x<c.min||c.x>c.max){c.v*=-1;c.x=Math.max(c.min,Math.min(c.max,c.x))}}
  spinner.a+=spinner.v*dt;spinner.v*=Math.pow(.4,dt);
  if(spinner.v<1)spinner.v=0;
  while(spinner.a>(spinner.turns+1)*Math.PI){spinner.turns++;add(50);beep(900,.03);emit('spin')}
}
// Wireform ramp, like a real machine: two thick chrome tubes held by wire braces
const RAIL_GAP=12, RAIL_SIZE=5;   // half the ramp width, and tube thickness
function rails(path,color){
  // find a left and right point beside each corner, so the tubes join smoothly
  const sides=[1,-1].map(side=>path.map(([x,y],i)=>{
    const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    return [x-(b[1]-a[1])/len*RAIL_GAP*side, y+(b[0]-a[0])/len*RAIL_GAP*side]}));
  const tube=(pts,c,w)=>{g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.lineJoin='round';
    g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()};
  if(path===RAMP)sides.forEach((pts,k)=>sides[k]=FUNNEL[k].concat(pts.slice(1)));
  g.globalAlpha=.8;
  for(let i=0;i<path.length;i+=STEPS/2)line(...sides[0][i+(path===RAMP?FUNNEL[0].length-1:0)],...sides[1][i+(path===RAMP?FUNNEL[1].length-1:0)],'#56656f',2);   // braces
  for(const pts of sides){
    tube(pts,'#222c33',RAIL_SIZE+2);   // dark edge
    tube(pts,'#aab7bf',RAIL_SIZE);     // chrome
    tube(pts,'#fff',1.2)}              // shine
  g.globalAlpha=1;
  for(const p of [sides[0][0],sides[1][0]])dot(...p,4,color);   // coloured posts mark the entrance
}
function drawExtras(t){
  for(const r of LANE_RAIL){line(...r,'#222c33',7);line(...r,'#aab7bf',5);line(...r,'#fff',1.2)}
  rails(RAMP2,'#ff9a5a');
  text('RAMP',318,262,'#ff9a5a',14);
  for(const w of WORDS)for(const l of w.list){
    line(l.x1,l.y1,l.x2,l.y2,l.on?'#eaff8a':'#5a6b75',w.event==='purge'?5:6);
    text(l.c,l.tx,l.ty,l.on?'#eaff8a':'#6d7f8a',17)}
  rails(RAMP,'#7fd4e0');
  text('RAMP',66,164,'#7fd4e0',14);
  dot(LOCK.x,LOCK.y,15,MISSIONS[mission].event==='lock'?'#c6e24a':'#3b464d');dot(LOCK.x,LOCK.y,10,'#000');
  text('LOCK',LOCK.x,LOCK.y+30,'#59636b',14);
  // bracket posts and arch, then the axle and the swinging plate
  g.save();g.translate(spinner.x,spinner.y);g.rotate(.54);   // tilt to match the alley
  const x=0,y=0,face=Math.cos(spinner.a),h=2+18*Math.abs(face);
  for(const px of [x-19,x+19]){line(px,y,px,y-16,'#aab7bf',3);dot(px,y,4,'#aab7bf')}
  line(x-19,y-16,x+19,y-16,'#aab7bf',3);
  line(x-19,y,x+19,y,'#e8eef2',2);
  g.fillStyle=face>0?'#c6e24a':'#7d2f22';g.fillRect(x-15,y-h/2,30,h);
  g.strokeStyle='#11170c';g.lineWidth=1.5;g.strokeRect(x-15,y-h/2,30,h);
  if(h>13)text('☢',x,y+5,face>0?'#11170c':'#ff9a5a',14);
  g.restore();
  if(MISSIONS[mission].event==='creature')for(const c of creatures){
    for(let k=-1;k<2;k++){const w=3*Math.sin(t/80+k);
      line(c.x-18,c.y+k*9+w,c.x+18,c.y-k*9-w,'#a8436b',3)}
    dot(c.x,c.y,12,'#5c1f3d');dot(c.x-4,c.y-3,2,'#eaff8a');dot(c.x+4,c.y-3,2,'#eaff8a')}
  if(!over){const m=MISSIONS[mission];
    text(m.name,215,462,'#d9dfd6',17);text(count+' / '+m.need,215,480,'#c6e24a',16)}
}

// ===== Drawing =====
// line, dot and text are small helpers. draw() repaints the whole screen.
const line=(x1,y1,x2,y2,c,w)=>{g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()};
const dot=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill()};
const text=(t,x,y,c,s=18)=>{g.fillStyle=c;g.font=`700 ${s}px 'Barlow Condensed',sans-serif`;g.textAlign='center';g.fillText(t,x,y)};
// The background never changes, so paint it once onto a hidden canvas
const bg=document.createElement('canvas');bg.width=460;bg.height=990;
(()=>{const c=bg.getContext('2d');c.translate(0,130);
  const box=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
  box(0,-130,460,990,'#050807');
  for(let y=-180;y<860;y+=60)for(let x=(Math.abs(y/60)%2)*-40;x<460;x+=80){     // grimy hull plates
    box(x+1,y+1,78,58,Math.random()<.5?'#080d0c':'#0a100e');
    box(x+5,y+5,2,2,'#1d2a26');box(x+72,y+52,2,2,'#1d2a26')}
  for(const [x,y] of [[70,470],[290,470],[180,640],[70,240],[290,240]]){       // floor grates
    box(x,y,90,66,'#111916');for(let k=6;k<84;k+=9)box(x+k,y+5,4,56,'#010302')}
  for(let k=0;k<260;k++)box(Math.random()*460,Math.random()*990-130,1+Math.random()*3,1,'rgba(90,110,95,.18)'); // scratches
  c.save();c.beginPath();c.arc(230,100,210,Math.PI,0);c.clip();                 // window into space
  box(0,-130,460,230,'#010203');
  for(let k=0;k<50;k++)box(Math.random()*460,Math.random()*180-110,1.2,1.2,'#53646c');
  c.restore();
  c.save();c.beginPath();c.rect(12,838,406,22);c.clip();                        // worn hazard stripes
  for(let x=-20;x<440;x+=28){c.fillStyle='#4a3f12';c.beginPath();c.moveTo(x,860);c.lineTo(x+14,860);c.lineTo(x+36,838);c.lineTo(x+22,838);c.fill()}
  c.restore();
})();
// x, y, size, colour (r,g,b), pulse speed. Add a line to add a light
const LAMPS=[[20,60,110,'255,40,30',420],[440,420,120,'255,40,30',420],[20,660,100,'255,40,30',420],
             [230,-100,90,'150,255,200',900],[400,760,70,'255,160,40',700]];
function drawAtmosphere(t){
  const soft=(x,y,r,rgb,a)=>{const f=g.createRadialGradient(x,y,0,x,y,r);
    f.addColorStop(0,`rgba(${rgb},${a})`);f.addColorStop(1,`rgba(${rgb},0)`);dot(x,y,r,f)};
  for(const [x,y,r,rgb,speed] of LAMPS){
    const beat=calm?.7:.5+.5*Math.sin(t/speed);
    soft(x,y,r,rgb,.08+.2*beat);dot(x,y,3,`rgba(${rgb},${.4+.6*beat})`)}
  for(let k=0;k<28;k++){                                   // little machine status lights
    const x=k%2?5:453,y=-20+k*31;
    if(calm||Math.sin(t/(300+k*47)+k)>-.3)dot(x,y,1.8,k%5?'#4dffa0':'#ffb13b')}
  for(let k=0;k<7;k++){                                    // drifting fog
    const drift=calm?0:t/(90+k*25);
    soft((k*97+drift)%660-100,180+k*105+Math.sin(drift/40)*20,120,'150,185,165',.075)}
}
const glow=(color,size=14)=>{g.shadowColor=color;g.shadowBlur=size};
const noGlow=()=>g.shadowBlur=0;
const ring=(x,y,r,c,w,a=0,b=7)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(x,y,r,a,b);g.stroke()};

// The reactor core: one segment of the ring lights per finished mission
function drawCore(t){
  const hot=melt>0,c=hot?'#ff5a36':'#7fd4e0',x=215,y=390,beat=Math.sin(t/(hot?90:450));
  const grad=g.createRadialGradient(x,y,2,x,y,46+beat*4);
  grad.addColorStop(0,hot?'#fff1d0':'#d8fbff');grad.addColorStop(.35,c);grad.addColorStop(1,'rgba(0,0,0,0)');
  g.globalAlpha=hot?1:.25+.1*mission;dot(x,y,52,grad);g.globalAlpha=1;
  for(let k=0;k<MISSIONS.length;k++){const step=2*Math.PI/MISSIONS.length,a=k*step-Math.PI/2;
    ring(x,y,56,hot||k<mission?c:'#2a3a44',7,a,a+step-.15)}
  ring(x,y,38,c,2,t/600,t/600+2);ring(x,y,38,c,2,t/600+Math.PI,t/600+5.1);
  text(over?'READY?':hot?'MELTDOWN '+Math.ceil(melt):'x'+mult,x,y+8,'#fff',hot||over?18:24);
}
function draw(t){
  g.save();
  if(shake>0&&!calm)g.translate(Math.random()*6-3,Math.random()*6-3);
  g.translate(0,130);
  g.drawImage(bg,0,-130);
  if(melt>0){g.fillStyle=`rgba(255,40,20,${.12+.08*Math.sin(t/100)})`;g.fillRect(0,-130,460,990)}
  drawAtmosphere(t);
  drawCore(t);
  for(const w of walls){glow(w.kick?'#ff5a36':'#7fd4e0',w.kick?14:6);
    line(w.x1,w.y1,w.x2,w.y2,w.kick?'#ff5a36':'#46534f',w.kick?5:4)}
  if(balls.some(b=>b.gate))line(418,130,448,100,'#7fd4e0',3);
  for(const l of lanes){glow('#c6e24a',l.on?16:0);text(l.c,l.x,4,l.on?'#c6e24a':'#46555f',24)}
  for(const b of bumpers){const on=b.lit>0;glow('#c6e24a',on?30:10);
    dot(b.x,b.y,b.r,on?'#eaff8a':'#33461c');noGlow();
    ring(b.x,b.y,b.r-4,'#c6e24a',2);dot(b.x,b.y,b.r*.62,'#0d140a');text('☢',b.x,b.y+b.r*.34,'#c6e24a',b.r)}
  for(const r of rods){glow('#ff5a36',r.down?0:16);dot(r.x,r.y,r.r,r.down?'#222a30':'#ff5a36');
    noGlow();dot(r.x,r.y,4,r.down?'#10171d':'#ffd9a0')}
  noGlow();
  for(const f of flippers){
    const [r1,r2]=thick(f),a=Math.atan2(Math.sin(f.a),f.dir*Math.cos(f.a)),o=Math.acos((r1-r2)/f.len);
    g.save();g.translate(f.x,f.y);g.rotate(a);
    g.beginPath();g.arc(0,0,r1,o,2*Math.PI-o);g.arc(f.len,0,r2,-o,o);g.closePath();
    g.fillStyle='#e9e6da';g.fill();g.strokeStyle='#c8321f';g.lineWidth=3;g.stroke();
    g.restore();
    dot(f.x,f.y,3.5,'#59636b')}
  noGlow();drawExtras(t);
  if(!over)for(const b of balls){
    for(let k=3;k>0;k--)dot(b.x-b.vx*k*.008,b.y-b.vy*k*.008,b.r-k*1.8,'rgba(170,210,230,.13)');
    const m=g.createRadialGradient(b.x-3,b.y-3,1,b.x,b.y,b.r);
    m.addColorStop(0,'#fff');m.addColorStop(.4,'#b8c4cc');m.addColorStop(1,'#4a555e');dot(b.x,b.y,b.r,m)}
  for(const q of sparks){g.globalAlpha=Math.max(0,q.life*2.5);g.fillStyle=q.c;g.fillRect(q.x,q.y,3,3)}
  g.globalAlpha=1;
  if(charging){glow('#ff5a36');g.fillStyle='#ff5a36';g.fillRect(452,830-charge*120,5,charge*120)}
  if(msgT>0&&msg){glow('#000',8);text(msg,215,510,'#fff',22)}
  noGlow();
  if(paused){g.fillStyle='rgba(0,0,0,.6)';g.fillRect(0,-130,460,990);text('PAUSED',230,370,'#fff',40)}
  g.restore();
  hud.textContent=`Score ${score||0}  |  Balls ${left??BALLS}  |  Best ${best}`;
}
// The game loop: update, draw, then ask the browser to call frame() again
let last=performance.now();
function frame(t){
  const dt=Math.min(.03,(t-last)/1000);last=t;
  if(!paused){
  for(let i=0;i<10;i++)step(dt/10);              // small steps stop the ball tunnelling through walls
  if(charging)charge=Math.min(1,charge+dt);
  melt-=dt;update(dt);
  save-=dt;msgT-=dt;bumpers.forEach(b=>b.lit-=dt);
  }
  draw(t);requestAnimationFrame(frame)}
requestAnimationFrame(frame);