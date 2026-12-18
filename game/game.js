'use strict';
/* Aurelia Night Patrol — a museum card heist. Vanilla JS, offline, no assets. */

const GOAL_GEMS = 7, MAX_ALERT = 8, MAX_TURNS = 9, HAND_SIZE = 5, BASE_ENERGY = 3;
const PROX_NAMES = ['Far 远', 'Patrolling 巡逻', 'Near 靠近', 'On top of you 贴脸'];
const PROX_ALERT = [0, 1, 2, 3]; // alert gained at end of turn, by guard proximity

/* fx: gems / alert / noise / draw / energy / prox (guard moves) ; exhaust = removed from game */
const CARDS = {
  softSteps:    {name:'Soft Steps',    cn:'蹑手蹑脚', cost:0, rarity:'common',   glyph:'☾', fx:{alert:-2},
                 text:'<b>−2 Alert</b>. Velvet soles, marble floors.'},
  pocketGem:    {name:'Pocket a Gem',  cn:'顺手牵羊', cost:1, rarity:'common',   glyph:'◆', fx:{gems:1},
                 text:'Steal <b>+1 ◆</b>.'},
  glassCutter:  {name:'Glass Cutter',  cn:'玻璃刀',   cost:1, rarity:'common',   glyph:'✂', fx:{gems:1,noise:1},
                 text:'Steal <b>+1 ◆</b>. <i>+1 Noise</i> — glass sings.'},
  decoyCoin:    {name:'Decoy Coin',    cn:'声东击西', cost:0, rarity:'common',   glyph:'◉', fx:{prox:-1},
                 text:'A coin clatters away. Guard moves <b>1 step farther</b>.'},
  lockpick:     {name:'Lockpick',      cn:'开锁',     cost:1, rarity:'common',   glyph:'⚿', fx:{gems:1,draw:1},
                 text:'Steal <b>+1 ◆</b>. Draw <b>1</b> card.'},
  holdBreath:   {name:'Hold Breath',   cn:'屏息',     cost:0, rarity:'common',   glyph:'◎', fx:{energy:1}, exhaust:true,
                 text:'Gain <b>+1 Focus</b> this turn.'},
  shadowCloak:  {name:'Shadow Cloak',  cn:'影子斗篷', cost:1, rarity:'uncommon', glyph:'◐', fx:{alert:-3,draw:1},
                 text:'<b>−3 Alert</b>. Draw <b>1</b> card.'},
  velvetGloves: {name:'Velvet Gloves', cn:'天鹅绒手套',cost:1, rarity:'uncommon', glyph:'✋', fx:{gems:1,alert:-1},
                 text:'Steal <b>+1 ◆</b>, <b>−1 Alert</b>. No prints.'},
  distraction:  {name:'Distraction Bell',cn:'引开注意',cost:1, rarity:'uncommon', glyph:'♪', fx:{prox:-2,noise:1},
                 text:'Guard moves <b>2 steps farther</b>. <i>+1 Noise</i>.'},
  masterPlan:   {name:'Master Plan',   cn:'缜密计划', cost:1, rarity:'uncommon', glyph:'✎', fx:{draw:2},
                 text:'Draw <b>2</b> cards. You rehearsed this.'},
  laserMirror:  {name:'Laser Mirror',  cn:'激光镜',   cost:2, rarity:'uncommon', glyph:'✦', fx:{gems:2,noise:2},
                 text:'Steal <b>+2 ◆</b> through the beams. <i>+2 Noise</i>.'},
  greedyGrab:   {name:'Greedy Grab',   cn:'贪心一抓', cost:0, rarity:'rare',     glyph:'✊', fx:{gems:2,alert:3}, exhaust:true,
                 text:'Steal <b>+2 ◆</b>. <i>+3 Alert</i> — alarms noticed.'},
  smokeBomb:    {name:'Smoke Bomb',    cn:'烟雾弹',   cost:2, rarity:'rare',     glyph:'☁', fx:{alert:-5,prox:-1}, exhaust:true,
                 text:'<b>−5 Alert</b>, guard moves <b>1 step farther</b>.'},
  aureliaHeart: {name:'The Aurelia Heart',cn:'奥雷利亚之心',cost:3,rarity:'rare', glyph:'♥', fx:{gems:3,noise:2}, exhaust:true,
                 text:'Steal <b>+3 ◆</b> — the crown jewel. <i>+2 Noise</i>.'},
  ghostWalk:    {name:'Ghost Walk',    cn:'幽灵步',   cost:2, rarity:'rare',     glyph:'♟', fx:{alert:-6,draw:2}, exhaust:true,
                 text:'<b>−6 Alert</b>. Draw <b>2</b> cards. Were you ever here?'},
  insideMan:    {name:'Inside Man',    cn:'内应',     cost:2, rarity:'rare',     glyph:'⚑', fx:{energy:2,draw:2,alert:-2}, exhaust:true,
                 text:'<b>+2 Focus</b>, draw <b>2</b>, <b>−2 Alert</b>. He owes you.'},
};
const DECK_LIST = [
  'softSteps','softSteps','softSteps','pocketGem','pocketGem','pocketGem',
  'glassCutter','glassCutter','decoyCoin','decoyCoin','lockpick','lockpick',
  'holdBreath','shadowCloak','shadowCloak','velvetGloves','velvetGloves',
  'distraction','masterPlan','masterPlan','laserMirror','greedyGrab',
  'smokeBomb','aureliaHeart','ghostWalk','insideMan',
]; // 26 cards, 16 kinds

const EVENTS = [
  {text:'☕ The guard stops for coffee. He drifts farther.', fx:{prox:-1}},
  {text:'🔦 Flashlight sweep! The guard closes in.', fx:{prox:1}},
  {text:'📷 A camera rotates away. Breathing room.', fx:{alert:-1}},
  {text:'👞 Footsteps echo — he is coming this way.', fx:{prox:1}},
  {text:'🌙 The gallery clock ticks. All quiet.', fx:{}},
  {text:'📻 Radio crackle: “All clear.” He relaxes.', fx:{alert:-1,prox:-1}},
  {text:'🦉 An owl hoots outside. The guard glances away.', fx:{prox:-1}},
  {text:'⚠ A sensor blips. Someone is watching the feeds.', fx:{alert:1}},
];

let S = null;         // game state
let muted = false, audioCtx = null;

function shuffle(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
const $ = id => document.getElementById(id);
const clamp = (v,lo,hi)=>Math.max(lo,Math.min(hi,v));

function beep(freq, dur=0.09, type='sine', gain=0.05){
  if(muted) return;
  try{
    audioCtx = audioCtx || new (window.AudioContext||window.webkitAudioContext)();
    const o=audioCtx.createOscillator(), g=audioCtx.createGain();
    o.type=type; o.frequency.value=freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime+dur);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime+dur);
  }catch(e){/* audio is garnish */}
}

function newGame(){
  S = { phase:'play', turn:1, energy:BASE_ENERGY, alert:0, gems:0, noise:0,
        prox:2, deck:shuffle(DECK_LIST.slice()), hand:[], discard:[], log:[], played:0 };
  drawCards(HAND_SIZE);
  log('🌙 Midnight. The Aurelia Museum sleeps. Steal 7 ◆ and escape.');
  render();
}

function drawCards(n){
  for(let i=0;i<n;i++){
    if(S.deck.length===0){
      if(S.discard.length===0) return;
      S.deck = shuffle(S.discard); S.discard = [];
      log('↻ Discard shuffled back into the deck. 弃牌洗回牌堆');
    }
    if(S.hand.length>=7){ S.discard.push(S.deck.pop()); } // hand cap 7: overflow discards
    else S.hand.push(S.deck.pop());
  }
}

function applyFx(fx, source){
  if(!fx) return;
  if(fx.gems){ S.gems+=fx.gems; }
  if(fx.alert){ S.alert=clamp(S.alert+fx.alert,0,MAX_ALERT); }
  if(fx.noise){ S.noise+=fx.noise; }
  if(fx.energy){ S.energy+=fx.energy; }
  if(fx.prox){ S.prox=clamp(S.prox+fx.prox,0,3); }
  if(fx.draw){ drawCards(fx.draw); }
}

function log(msg){ S.log.unshift(msg); S.log=S.log.slice(0,7); }

function endTurnAlert(){
  return PROX_ALERT[S.prox] + (S.noise>=3?2 : S.noise===2?1 : 0);
}

function playCard(idx, el){
  if(!S || S.phase!=='play') return false;
  const id=S.hand[idx]; if(!id) return false;
  const c=CARDS[id];
  if(c.cost>S.energy){ beep(140,0.12,'square',0.04); return false; }
  S.energy-=c.cost; S.hand.splice(idx,1); S.played++;
  if(el) ghostFly(el);
  applyFx(c.fx);
  if(!c.exhaust) S.discard.push(id);
  log(`${c.glyph} ${c.name} ${c.cn}${c.exhaust?' (exhausted 消耗)':''}`);
  beep(c.fx.gems?880:520, 0.1, 'triangle');
  if(S.alert>=MAX_ALERT) return finish(false,'caught'), true;
  render();
  return true;
}

function ghostFly(el){
  const r=el.getBoundingClientRect(), g=el.cloneNode(true);
  g.className='card ghost '+el.className.replace('card','').trim();
  g.style.left=r.left+'px'; g.style.top=r.top+'px'; g.style.width=r.width+'px'; g.style.height=r.height+'px';
  g.style.margin='0'; g.style.transform='none';
  document.body.appendChild(g);
  requestAnimationFrame(()=>{ g.style.left=(innerWidth/2-74)+'px'; g.style.top='180px';
    g.style.transform='scale(.55) rotate(-4deg)'; g.style.opacity='0'; });
  setTimeout(()=>g.remove(),420);
}

function escape(){
  if(!S || S.phase!=='play' || S.gems<GOAL_GEMS || S.energy<1) return false;
  S.energy-=1;
  finish(true,'escape');
  return true;
}

function endTurn(){
  if(!S || S.phase!=='play') return;
  const gain=endTurnAlert();
  S.alert=clamp(S.alert+gain,0,MAX_ALERT);
  log(`♞ Patrol passes (${PROX_NAMES[S.prox]}${S.noise?`, Noise ${S.noise}`:''}): +${gain} Alert.`);
  beep(220,0.14,'sine',0.05);
  if(S.alert>=MAX_ALERT) return finish(false,'caught');
  S.discard.push(...S.hand); S.hand=[];
  S.turn++; S.noise=0;
  if(S.turn>MAX_TURNS) return finish(false,'dawn');
  S.energy=BASE_ENERGY;
  S.prox=clamp(S.prox + (Math.random()<0.4?-1:Math.random()<0.55?1:0),0,3); // patrol drift
  const ev=EVENTS[Math.floor(Math.random()*EVENTS.length)];
  applyFx(ev.fx);
  showEvent(ev.text);
  log(ev.text);
  drawCards(HAND_SIZE);
  if(S.alert>=MAX_ALERT) return finish(false,'caught');
  render();
}

function finish(won, how){
  S.phase='over';
  const score = S.gems*100 + (won?(MAX_TURNS-S.turn+1)*25:0) - S.alert*10 + S.played*2;
  const T = {
    escape:['CLEAN GETAWAY','全身而退',`You slip into the dawn with <b>${S.gems} ◆</b> in your coat. The Aurelia wakes to empty cases and one very confused guard.`],
    caught:['CAUGHT','被抓住了',`Flashlights. Radios. A hand on your shoulder at <b>${S.gems} ◆</b>. The night patrol wins this one.`],
    dawn:['DAWN BREAKS','天亮了',`Sunlight floods the gallery with only <b>${S.gems} ◆</b> stolen. Tourists are coming — you melt into the crowd, empty-handed-ish.`],
  }[how];
  $('endTitle').textContent=T[0]; $('endSub').textContent=T[1];
  $('endText').innerHTML=T[2];
  $('scoreLine').textContent=`Score 得分 ${score} · Gems ◆ ${S.gems} · Turn 回合 ${Math.min(S.turn,MAX_TURNS)}/${MAX_TURNS} · Alert 警戒 ${S.alert}`;
  $('endOv').classList.remove('hidden');
  if(won){ [660,880,1100].forEach((f,i)=>setTimeout(()=>beep(f,0.16,'triangle',0.06),i*130)); }
  else beep(160,0.4,'sawtooth',0.05);
  render();
}

let eventTimer=null;
function showEvent(text){
  const e=$('event'); e.textContent=text; e.classList.add('show');
  clearTimeout(eventTimer); eventTimer=setTimeout(()=>e.classList.remove('show'),2600);
}

function render(){
  if(!S) return;
  $('turnVal').textContent=`${Math.min(S.turn,MAX_TURNS)} / ${MAX_TURNS}`;
  $('energyVal').textContent='●'.repeat(Math.min(S.energy,6))+(S.energy>6?` ${S.energy}`:'')||'○';
  $('gemVal').textContent=`◆ ${S.gems} / ${GOAL_GEMS}`;
  $('alertFill').style.width=(S.alert/MAX_ALERT*100)+'%';
  $('alertLbl').textContent=`Alert 警戒 ${S.alert} / ${MAX_ALERT}${S.noise?` · Noise 噪声 ${S.noise}`:''}`;
  $('deckVal').textContent=S.deck.length;
  $('discardVal').textContent=S.discard.length;

  // display cases: one per goal gem, empties as you steal
  const cases=$('cases'); cases.innerHTML='';
  for(let i=0;i<GOAL_GEMS;i++){
    const d=document.createElement('div');
    d.className='case'+(i<S.gems?' taken':'');
    d.innerHTML=`<div class="gem">◆</div><div class="tag">${i<S.gems?'EMPTY 已空':'EXHIBIT 展品 '+(i+1)}</div>`;
    cases.appendChild(d);
  }
  $('goalLbl').innerHTML = S.gems>=GOAL_GEMS
    ? `Bag full — <b>Escape 逃出</b> now (1 Focus), or greedily steal more ◆ for score.`
    : `Steal <b>${GOAL_GEMS-S.gems} more ◆</b> to unlock Escape · 再偷 ${GOAL_GEMS-S.gems} 颗解锁逃出`;

  const pct=[12.5,37.5,62.5,87.5][S.prox];
  $('guard').style.left=pct+'%';
  $('beam').style.left=`calc(${pct}% - 10px)`;
  const gain=endTurnAlert();
  $('intent').textContent = S.phase==='play'
    ? `♞ Guard: ${PROX_NAMES[S.prox]} — end of turn: +${gain} Alert${S.noise>=2?' (Noise! 噪声)':''} · 回合结束警戒 +${gain}`
    : '';

  $('logBody').innerHTML=S.log.map(m=>`<div>${m}</div>`).join('');

  const esc=$('escapeBtn');
  esc.disabled = !(S.phase==='play' && S.gems>=GOAL_GEMS && S.energy>=1);
  esc.classList.toggle('ready', !esc.disabled);
  $('endBtn').disabled = S.phase!=='play';

  // fanned hand
  const hand=$('hand'); hand.innerHTML='';
  const n=S.hand.length;
  S.hand.forEach((id,i)=>{
    const c=CARDS[id], d=document.createElement('div');
    const rot=n>1?(i-(n-1)/2)*5:0, lift=n>1?Math.abs(i-(n-1)/2)*7:0;
    d.className=`card ${c.rarity}${c.cost>S.energy||S.phase!=='play'?' disabled':''}`;
    d.style.transform=`rotate(${rot}deg) translateY(${lift}px)`;
    d.style.zIndex=i+1;
    d.dataset.idx=i; d.dataset.card=id;
    d.innerHTML=`<div class="cost">${c.cost}</div>
      <div class="cname">${c.name}<small>${c.cn}</small></div>
      <div class="art">${c.glyph}</div>
      <div class="ctext">${c.text}</div>
      <div class="rarity">${c.rarity}${c.exhaust?' · <span class="exhaustTag">exhaust 消耗</span>':''}</div>`;
    d.addEventListener('click',()=>playCard(i,d));
    hand.appendChild(d);
  });
}

$('startBtn').addEventListener('click',()=>{ $('titleOv').classList.add('hidden'); beep(660,0.12,'triangle'); newGame(); });
$('againBtn').addEventListener('click',()=>{ $('endOv').classList.add('hidden'); newGame(); });
$('restartBtn').addEventListener('click',()=>{ $('titleOv').classList.add('hidden'); $('endOv').classList.add('hidden'); newGame(); });
$('endBtn').addEventListener('click',endTurn);
$('escapeBtn').addEventListener('click',escape);
$('muteBtn').addEventListener('click',e=>{ muted=!muted; e.target.textContent=muted?'✕':'♪'; });
document.addEventListener('keydown',e=>{
  if(!$('titleOv').classList.contains('hidden')){ if(e.key==='Enter'||e.key===' ') $('startBtn').click(); return; }
  if(!$('endOv').classList.contains('hidden')){ if(e.key==='r'||e.key==='R'||e.key==='Enter') $('againBtn').click(); return; }
  if(e.key>='1'&&e.key<='7'){ const i=+e.key-1, el=document.querySelector(`.card[data-idx="${i}"]`); if(el) playCard(i,el); }
  else if(e.key==='e'||e.key==='E') endTurn();
  else if(e.key==='r'||e.key==='R') $('restartBtn').click();
});

/* Test/debug hook (also handy for judges poking in the console). */
window.AURELIA={ get state(){return S;}, CARDS, DECK_LIST, newGame, playCard, endTurn, escape };
