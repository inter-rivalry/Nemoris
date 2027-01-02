(() => {
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
let W=0,H=0,dpr=1,soundOn=true,toastTimer=0,frame=0;
const tileW=180,tileH=96;
const CHUNK_SIZE=16;
const chunks=new Map();

// --- IMAGE LOADING ---
const imgWood = new Image(); imgWood.src = 'images/wood.png';
const imgStone = new Image(); imgStone.src = 'images/stone.png';
const imgDiamond = new Image(); imgDiamond.src = 'images/diamond.png';
const imgCottage = new Image(); imgCottage.src = 'images/cottage.png';
const imgChest = new Image(); imgChest.src = 'images/chest.png';
const imgTree = new Image(); imgTree.src = 'images/tree.png';
const imgFruit = new Image(); imgFruit.src = 'images/fruit.png';
const imgStaff = new Image(); imgStaff.src = 'images/staff.png';
const imgSword = new Image(); imgSword.src = 'images/sword.png';
const imgPortal = new Image(); imgPortal.src = 'images/dungeon_portal.png';

// --- SOUND ---
const popSound = new Audio("pop.mp3");
popSound.volume = 0.5;

const characters = [
  {id:'zen', name:'ZEN', element:'ice', price:0, color:'#2688e8'},
  {id:'luna', name:'LUNA', element:'fire', price:35, color:'#ff69b4'}
];

// --- CHARACTER LOADER ---
const charImages = {};
characters.forEach(c => {
  charImages[c.id] = { idle: new Image(), walk: [] };
  charImages[c.id].idle.src = `images/${c.id}.png`;
  for(let i=1; i<=4; i++) {
    let img = new Image();
    img.src = `images/${c.id}_walk_${i}.png`;
    charImages[c.id].walk.push(img);
  }
});

// --- STATE ---
let timeOfDay = 0;
let isSleeping = false;
let screenShake = 0;
let moveCooldown = 0;
let demolishMode = false;

let data = {
  inventory: {wood:0, stone:0, crystal:0, health:100, fruit:0},
  hasStaff: false, hasSword: false, hasShield: false,
  placedWalls: [], structures: [], respawnPoint:null, ownedCharacters: ['zen'], activeCharacter: 'zen',
  equippedWeapon: null, equippedShield: false, equippedArmor: false
};

// --- HEALTH HELPERS ---
function clampHealth(value) {
  const hp = Number(value);
  return Math.max(0, Math.min(100, Number.isFinite(hp) ? hp : 100));
}

function loadData() {
  const saved = localStorage.getItem('puniPuniSave');

  if (saved) {
    try {
      let parsed = JSON.parse(saved);
      data = { ...data, ...parsed };

      data.inventory = {
        wood:0,
        stone:0,
        crystal:0,
        health:100,
        fruit:0,
        ...data.inventory
      };

      data.structures = data.structures || [];
      data.placedWalls = data.placedWalls || [];
      data.ownedCharacters = data.ownedCharacters || ['zen'];
      data.respawnPoint = data.respawnPoint || null;
      data.equippedWeapon = data.equippedWeapon || (data.hasStaff ? 'staff' : data.hasSword ? 'sword' : null);
      data.equippedShield = !!data.equippedShield;
      data.equippedArmor = !!data.equippedArmor;

    } catch(e) {
      console.log("Save corrupted.");
    }
  }

  data.inventory.health = clampHealth(data.inventory.health);
  data.inventory.fruit = Math.max(0, Number(data.inventory.fruit) || 0);
}

// Preserve shared dungeon HP while allowing newly collected fruit to be saved.
function saveData(syncShared = true, fruitDelta = 0) {
  if (syncShared) {
    try {
      const latest = JSON.parse(localStorage.getItem('puniPuniSave') || 'null');

      if (latest && latest.inventory) {
        if (latest.inventory.health !== undefined) {
          data.inventory.health = clampHealth(latest.inventory.health);
        }

        if (latest.inventory.fruit !== undefined) {
          data.inventory.fruit = Math.max(0, Number(latest.inventory.fruit) || 0);
        }
      }
    } catch(e) {
      console.log("Could not sync shared inventory.");
    }
  }

  data.inventory.fruit += Math.max(0, Number(fruitDelta) || 0);
  data.inventory.health = clampHealth(data.inventory.health);
  data.inventory.fruit = Math.max(0, Number(data.inventory.fruit) || 0);

  localStorage.setItem('puniPuniSave', JSON.stringify(data));
}

loadData();

// Refresh island data after dungeon changes.
window.refreshMainAfterDungeon = function() {
  try {
    const latest = JSON.parse(localStorage.getItem('puniPuniSave') || 'null');

    if (!latest) return;

    data = { ...data, ...latest };

    data.inventory = {
      wood:0,
      stone:0,
      crystal:0,
      health:100,
      fruit:0,
      ...latest.inventory
    };

    data.inventory.health = clampHealth(data.inventory.health);
    data.inventory.fruit = Math.max(0, Number(data.inventory.fruit) || 0);

    updateUI();
  } catch(e) {
    console.log("Could not refresh island save.");
  }
};

// Death systems can call this to return the player to the crafted cottage.
window.respawnMainPlayer = function(){
  const home=data.respawnPoint || (data.structures.find(s=>s.type==='cottage') || null);
  if(home){ player.x=home.x; player.y=home.y; player.dir='down'; }
  updateUI();
};

// Listen for changes made by the dungeon iframe.
window.addEventListener('storage', e => {
  if (e.key === 'puniPuniSave') {
    window.refreshMainAfterDungeon();
  }
});

// Consume one fruit for 10 HP.
function useFruit() {
  window.refreshMainAfterDungeon();

  if (data.inventory.fruit <= 0) {
    toast("No fruit available!");
    return;
  }

  if (data.inventory.health >= 100) {
    toast("Your HP is already full!");
    return;
  }

  data.inventory.fruit--;
  data.inventory.health = clampHealth(data.inventory.health + 10);

  saveData(false);
  updateUI();
  toast("+10 HP restored!");
}

// Make the fruit counter clickable.
if ($('fruit')) {
  $('fruit').style.cursor = 'pointer';
  $('fruit').title = 'Click to use 1 fruit and restore 10 HP';
  $('fruit').addEventListener('click', useFruit);
}

let player={x:14,y:15,dir:'down'};
if(data.respawnPoint && Number.isFinite(data.respawnPoint.x) && Number.isFinite(data.respawnPoint.y)){
  player.x=data.respawnPoint.x; player.y=data.respawnPoint.y;
} else {
  const savedHome=data.structures.find(s=>s.type==='cottage');
  if(savedHome){ data.respawnPoint={x:savedHome.x,y:savedHome.y}; player.x=savedHome.x; player.y=savedHome.y; saveData(false); }
}

// --- INFINITE CHUNK WORLD ---
function hashTile(x,y){
  let n=Math.sin(x*127.1+y*311.7+918.37)*43758.5453;
  return n-Math.floor(n);
}

function makeTile(x,y){
  const r=hashTile(x,y);
  let kind='empty';
  if(r<0.08) kind='tree';
  else if(r<0.15) kind='logs';
  else if(r<0.20) kind='rock';
  else if(r<0.24) kind='fruit';
  else if(r<0.26) kind='crystal';
  else if(r<0.35) kind='flower';
  else if(r<0.45) kind='empty';

  const terrain=(Math.abs((x+y*0.58)%9-4.5)<1.15 ||
    Math.abs((x-y*0.42+800)%11-5.5)<1.0) ? 'dirt' : 'grass';

  return {kind,covered:(kind!=='flower' && kind!=='empty'),terrain,popping:false,popAt:0,popDone:false};
}

function getTile(x,y){
  const cx=Math.floor(x/CHUNK_SIZE),cy=Math.floor(y/CHUNK_SIZE);
  const key=cx+','+cy;
  let chunk=chunks.get(key);
  if(!chunk){
    chunk=[];
    for(let ly=0;ly<CHUNK_SIZE;ly++){
      chunk[ly]=[];
      for(let lx=0;lx<CHUNK_SIZE;lx++){
        chunk[ly][lx]=makeTile(cx*CHUNK_SIZE+lx,cy*CHUNK_SIZE+ly);
      }
    }
    chunks.set(key,chunk);
  }
  return chunk[((y%CHUNK_SIZE)+CHUNK_SIZE)%CHUNK_SIZE][((x%CHUNK_SIZE)+CHUNK_SIZE)%CHUNK_SIZE];
}

function initMap(){
  for(let y=player.y-12;y<=player.y+12;y++){
    for(let x=player.x-12;x<=player.x+12;x++) getTile(x,y);
  }
  getTile(14,14).kind='empty'; getTile(14,14).covered=false;
  getTile(14,15).kind='empty'; getTile(14,15).covered=false;
}

initMap();

function resize(){
  dpr=Math.min(devicePixelRatio||1,2);
  W=window.innerWidth;
  H=window.innerHeight;
  canvas.width=W*dpr;
  canvas.height=H*dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);
}

addEventListener('resize',resize);
resize();

function iso(x,y){
  return { x:(x-y)*tileW/2, y:(x+y)*tileH/2 };
}

function screen(x,y){
  let p=iso(x-player.x,y-player.y);
  return { x:W/2+p.x, y:H*.53+p.y };
}

function polygon(points,fill,stroke,lw=1){
  ctx.beginPath();
  points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.closePath();
  ctx.fillStyle=fill;
  ctx.fill();
  if(stroke){ ctx.lineWidth=lw; ctx.strokeStyle=stroke; ctx.stroke(); }
}

function drawMapTile(x,y){
  let p=screen(x,y),z=getTile(x,y),halfW=tileW/2,halfH=tileH/2;
  const gap=1;

  const diamond=[
    {x:p.x,y:p.y-halfH+gap},
    {x:p.x+halfW-gap,y:p.y},
    {x:p.x,y:p.y+halfH-gap},
    {x:p.x-halfW+gap,y:p.y}
  ];

  const dirt=z.terrain==='dirt';

  if(dirt){
    let dy=12;
    const sunkenDiamond=[
      {x:p.x,y:p.y-halfH+gap+dy},
      {x:p.x+halfW-gap,y:p.y+dy},
      {x:p.x,y:p.y+halfH-gap+dy},
      {x:p.x-halfW+gap,y:p.y+dy}
    ];

    polygon([
      {x:p.x-halfW+gap,y:p.y+dy},
      {x:p.x,y:p.y+halfH-gap+dy},
      {x:p.x,y:p.y+halfH-gap},
      {x:p.x-halfW+gap,y:p.y}
    ],'#a88652','#8c6c3d');

    polygon([
      {x:p.x,y:p.y+halfH-gap+dy},
      {x:p.x+halfW-gap,y:p.y+dy},
      {x:p.x+halfW-gap,y:p.y},
      {x:p.x,y:p.y+halfH-gap}
    ],'#8c6c3d','#73552e');

    polygon(sunkenDiamond,'#d1b078','#b89556',1);

  } else {
    const depth=22;
    polygon([
      {x:p.x-halfW,y:p.y},
      {x:p.x,y:p.y+halfH},
      {x:p.x,y:p.y+halfH+depth},
      {x:p.x-halfW,y:p.y+depth}
    ],'#6b9e46','#588537');

    polygon([
      {x:p.x,y:p.y+halfH},
      {x:p.x+halfW,y:p.y},
      {x:p.x+halfW,y:p.y+depth},
      {x:p.x,y:p.y+halfH+depth}
    ],'#538236','#416b28');

    polygon(diamond,'#8cd166',null,0);

    ctx.strokeStyle='#9ee076';
    ctx.lineWidth=4;
    ctx.beginPath();
    ctx.moveTo(p.x-halfW+6,p.y+2);
    ctx.lineTo(p.x-25,p.y+halfH-4);
    ctx.lineTo(p.x,p.y+halfH-2);
    ctx.lineTo(p.x+25,p.y+halfH-4);
    ctx.lineTo(p.x+halfW-6,p.y+2);
    ctx.stroke();
  }

  if(z.covered){
    if(z.kind!=='empty') drawObject(p,z.kind,x,y);
    drawBubble(p,z);
    if(z.popping) drawPopBurst(p,z);
    return;
  }

  drawObject(p,z.kind,x,y);
}

// --- BUBBLE ---
function drawBubble(p,z){
  const radius=tileW/2-35;
  let progress=z.popping ? Math.min(1,(performance.now()-z.popAt)/500) : 0;
  let scaleX=1,scaleY=1;

  if(z.popping){
    if(progress<0.2){ scaleX=1+progress*1.5; scaleY=1-progress*0.5; }
    else { scaleX=Math.max(0,1.3*(1-(progress-0.2)/0.8)); scaleY=Math.max(0,0.9*(1-(progress-0.2)/0.8)); }
  }

  ctx.save();
  ctx.translate(p.x,p.y-radius*0.5);
  ctx.scale(scaleX,scaleY);

  ctx.beginPath();
  ctx.arc(0,0,radius,Math.PI,0);
  ctx.lineTo(radius,radius*0.4);
  ctx.ellipse(0,radius*0.4,radius,radius*0.4,0,0,Math.PI,false);
  ctx.lineTo(-radius,0);
  ctx.closePath();

  const glassGrad=ctx.createLinearGradient(-radius,-radius,radius,0);
  glassGrad.addColorStop(0,'rgba(255,255,255,0.4)');
  glassGrad.addColorStop(0.5,'rgba(200,255,255,0.1)');
  glassGrad.addColorStop(1,'rgba(150,220,255,0.2)');

  ctx.fillStyle=glassGrad;
  ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,0.95)';
  ctx.lineWidth=3;
  ctx.stroke();

  if(!z.popping){
    ctx.beginPath();
    ctx.ellipse(-radius*0.4,-radius*0.5,radius*0.25,radius*0.15,-0.4,0,Math.PI*2);
    ctx.fillStyle='rgba(255,255,255,0.9)';
    ctx.fill();

    const t=performance.now()*0.001;
    for(let i=0;i<6;i++){
      const seed=i*12.9898+78.233;
      const n1=Math.sin(seed)*43758.5453;
      const rx1=n1-Math.floor(n1);
      const n2=Math.sin(seed+3.1)*43758.5453;
      const ry1=n2-Math.floor(n2);

      const gx=(rx1-0.5)*radius*1.5;
      const gy=-ry1*radius*0.8;
      const tw=0.5+0.5*Math.sin(t*4+i*1.7);
      const hue=(t*100+i*60)%360;

      ctx.save();
      ctx.globalAlpha=0.4+tw*0.6;
      ctx.fillStyle=`hsl(${hue},100%,80%)`;
      ctx.beginPath();
      ctx.arc(gx,gy,1.5+tw*2,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawPopBurst(p,z){
  const t=Math.min(1,(performance.now()-z.popAt)/500);
  if(t>=1)return;
  const N=30;
  for(let i=0;i<N;i++){
    const a=(i/N)*Math.PI*2;
    const speed=60+Math.random()*100;
    const vx=Math.cos(a)*speed;
    const vy=Math.sin(a)*speed*0.6-50;
    const px=p.x+vx*t;
    const py=p.y-40+vy*t+120*t*t;
    const r=(1-t)*5+1;
    const hue=(i*15+t*300)%360;

    ctx.save();
    ctx.globalAlpha=1-t;
    ctx.fillStyle=`hsl(${hue},100%,75%)`;
    ctx.beginPath();
    ctx.arc(px,py,r,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
  }
}

function drawObject(p,kind,x,y){
  let bob=Math.sin(frame*.045+x+y)*3;
  ctx.save();
  ctx.translate(p.x,p.y-20+bob);

  const drawImg=(img,w,h)=>{
    if(img.complete&&img.naturalWidth>0){ ctx.drawImage(img,-w/2,-h/2,w,h); }
  };

  if(kind==='tree')drawImg(imgTree,80,80);

  if(kind==='flower'){
    ctx.fillStyle='#fff9e8';
    for(let a=0;a<5;a++){
      let an=a*Math.PI*2/5;
      ctx.beginPath();
      ctx.arc(Math.cos(an)*8,Math.sin(an)*8,6,0,Math.PI*2);
      ctx.fill();
    }
    ctx.fillStyle='#f5c94d';
    ctx.beginPath();
    ctx.arc(0,0,5,0,Math.PI*2);
    ctx.fill();
  }

  if(kind==='logs')drawImg(imgWood,60,60);
  if(kind==='rock')drawImg(imgStone,60,60);
  if(kind==='crystal')drawImg(imgDiamond,60,60);
  if(kind==='fruit')drawImg(imgFruit,60,60);
  ctx.restore();
}

function drawStructures(){
  data.structures.forEach(s=>{
    let p=screen(s.x,s.y);

    if(s.type==='cottage'){
      ctx.save();
      ctx.translate(p.x,p.y-30);
      if(imgCottage.complete&&imgCottage.naturalWidth>0){ ctx.drawImage(imgCottage,-110,-160,220,220); }
      ctx.restore();

    } else if(s.type==='chest'){
      ctx.save();
      ctx.translate(p.x,p.y-15);
      if(imgChest.complete&&imgChest.naturalWidth>0){ ctx.drawImage(imgChest,-30,-40,60,60); }
      ctx.restore();

    } else if(s.type==='portal'){
      ctx.save();
      ctx.translate(p.x,p.y-30);
      if(imgPortal.complete&&imgPortal.naturalWidth>0){ ctx.drawImage(imgPortal,-110,-160,220,220); }
      ctx.restore();
    }
  });
}

function drawCharacter(){
  const styleId=data.activeCharacter;
  const images=charImages[styleId];
  if(!images)return;
  if(moveCooldown>0)moveCooldown--;

  let bob=moveCooldown>0
    ? -Math.sin((moveCooldown/10)*Math.PI)*12
    : Math.sin(frame*0.05)*2;

  let p=screen(player.x,player.y);
  let feetScreenPos=screen(player.x,player.y);

  ctx.save();
  ctx.translate(feetScreenPos.x,feetScreenPos.y-20);
  let shadowScale=1-(bob*-0.02);
  ctx.scale(shadowScale,shadowScale);
  ctx.fillStyle='rgba(30,50,30,0.3)';
  ctx.beginPath();
  ctx.ellipse(0,22,28,10,0,0,Math.PI*2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(p.x,p.y-20+bob);

  let currentImg=images.idle;
  if(moveCooldown>0&&images.walk.length===4){
    let frameIndex=Math.floor(((10-moveCooldown)/10)*4);
    if(frameIndex>3)frameIndex=3;
    if(images.walk[frameIndex]&&images.walk[frameIndex].complete){ currentImg=images.walk[frameIndex]; }
  }

  if(currentImg&&currentImg.complete&&currentImg.naturalWidth>0){
    const dw=220,dh=260;
    ctx.drawImage(currentImg,-dw/2,22-dh,dw,dh);
  } else {
    ctx.fillStyle='#ffb8d2';
    ctx.beginPath();
    ctx.arc(0,0,30,0,Math.PI*2);
    ctx.fill();
  }

  // Draw equipped weapon (or fallback to owned)
  const showStaff = data.equippedWeapon ? data.equippedWeapon === 'staff' : data.hasStaff;
  const showSword = data.equippedWeapon ? data.equippedWeapon === 'sword' : (!data.hasStaff && data.hasSword);

  if(showStaff){
    if(imgStaff.complete&&imgStaff.naturalWidth>0){ ctx.drawImage(imgStaff,30,-20,50,50); }
  } else if(showSword){
    if(imgSword.complete&&imgSword.naturalWidth>0){ ctx.drawImage(imgSword,30,-10,40,40); }
  }

  ctx.restore();
}

function move(dx,dy){
  if(moveCooldown>0)return;
  let nx=player.x+dx;
  let ny=player.y+dy;
  const destination=getTile(nx,ny);

  if(data.placedWalls.some(w=>w.x===nx&&w.y===ny)){
    toast('🧱 Wall!');
    return;
  }

  if(isStructureAt(nx,ny)){
    toast('🚧 Blocked!');
    return;
  }

  player.dir=dx<0?'left':dx>0?'right':dy<0?'up':'down';
  player.x=nx;
  player.y=ny;
  moveCooldown=10;

  if(destination.covered&&!destination.popping){ popAt(nx,ny); }
}

function isStructureAt(nx,ny){
  return data.structures.some(s=>{
    if(s.type==='cottage'||s.type==='portal'){
      return (nx===s.x||nx===s.x+1)&&(ny===s.y||ny===s.y+1);
    }
    return s.x===nx&&s.y===ny;
  });
}

function popAt(x,y){
  let z=getTile(x,y);
  if(!z||!z.covered||z.popping)return;

  let dist=Math.abs(x-player.x)+Math.abs(y-player.y);
  if(dist>2){ toast('Explore a little closer first!'); return; }

  const targetDx=x-player.x;
  const targetDy=y-player.y;

  z.popping=true;
  z.popAt=performance.now();

  if(soundOn){
    popSound.currentTime=0;
    popSound.play().catch(e=>console.log("Audio play blocked:",e));
  }

  setTimeout(()=>{
    if(!z.popping)return;
    const foundKind=z.kind;
    z.covered=false;
    z.popping=false;

    const rewards={
      tree:['wood',2,'Wood'],
      logs:['wood',2,'Wood'],
      rock:['stone',1,'Stone'],
      fruit:['fruit',1,'Fruit'],
      crystal:['crystal',1,'Crystal']
    };

    if(rewards[foundKind]){
      let [k,n,label]=rewards[foundKind];
      data.inventory[k]+=n;
      toast('✦ +'+n+' '+label);
    } else if(foundKind==='empty'){
      toast('Nothing...');
    }

    z.kind='empty';
    saveData(true, foundKind==='fruit' ? 1 : 0);
    updateUI();

    if(targetDx!==0||targetDy!==0){
      if(Math.abs(targetDx)>=Math.abs(targetDy)){ move(Math.sign(targetDx),0); }
      else { move(0,Math.sign(targetDy)); }
    }
  },500);
}

canvas.addEventListener('pointerdown',e=>{
  let rect=canvas.getBoundingClientRect();
  let mx=e.clientX-rect.left;
  let my=e.clientY-rect.top;
  let best=null,bd=Infinity;

  for(let y=Math.floor(player.y)-10;y<=Math.floor(player.y)+10;y++){
    for(let x=Math.floor(player.x)-10;x<=Math.floor(player.x)+10;x++){
      let p=screen(x,y);
      let d=Math.hypot((mx-p.x)/1.2,my-(p.y-12));
      if(d<bd){ bd=d; best={x,y}; }
    }
  }

  if(best&&bd<85){
    let dx=best.x-player.x;
    let dy=best.y-player.y;
    let dist=Math.abs(dx)+Math.abs(dy);

    if(demolishMode){
      let structIndex=data.structures.findIndex(s=>{
        if(s.type==='cottage'||s.type==='portal'){
          return (best.x===s.x||best.x===s.x+1)&&(best.y===s.y||best.y===s.y+1);
        }
        return s.x===best.x&&s.y===best.y;
      });

      let wallIndex=data.placedWalls.findIndex(w=>w.x===best.x&&w.y===best.y);

      if(structIndex!==-1){
        let removedStructure=data.structures[structIndex];
        let type=removedStructure.type;
        data.structures.splice(structIndex,1);

        if(type==='cottage'){
          if(data.respawnPoint && data.respawnPoint.x===removedStructure.x && data.respawnPoint.y===removedStructure.y) data.respawnPoint=null;
          data.inventory.wood+=10; data.inventory.stone+=4;
          toast('Cottage demolished');
        }
        if(type==='portal'){
          data.inventory.wood+=25; data.inventory.stone+=15; data.inventory.crystal+=5;
          toast('Portal demolished');
        }
        if(type==='chest'){
          data.inventory.wood+=7; data.inventory.stone+=2;
          toast('Chest demolished');
        }
        saveData(); updateUI(); return;
      }

      if(wallIndex!==-1){
        data.placedWalls.splice(wallIndex,1);
        data.inventory.stone+=2;
        toast('Wall demolished');
        saveData(); updateUI(); return;
      }

      toast('Nothing to demolish here.');
      return;
    }

    if(getTile(best.x,best.y).covered){
      if(dist>2){ toast('Explore a little closer first!'); return; }
      popAt(best.x,best.y);
    } else if(dist===1){
      move(dx,dy);
    }
  }
});

function renderHeroes(){
  $('heroes-list').innerHTML='';
  characters.filter(c=>data.ownedCharacters.includes(c.id)).forEach(c=>{
    const card=document.createElement('div');
    card.className='character-card';
    if(data.activeCharacter===c.id){ card.style.border='3px solid #8d78d2'; }

    card.innerHTML=`
      <div class="character-avatar" style="background-image: url('images/${c.id}.png');"></div>
      <b>${c.name}</b>
      <small>${data.activeCharacter===c.id?'Equipped':'Ready'}</small>
    `;

    const btn=document.createElement('button');
    btn.textContent=data.activeCharacter===c.id?'Equipped':'Equip';
    btn.disabled=data.activeCharacter===c.id;

    btn.onclick=()=>{
      data.activeCharacter=c.id;
      toast(c.name+' equipped!');
      saveData(); renderHeroes(); updateUI();
    };

    card.appendChild(btn);
    $('heroes-list').appendChild(card);
  });
}

$('btn-heroes').onclick=()=>{ renderHeroes(); $('panel-heroes').classList.add('open'); };

$('shop-open').onclick=()=>{
  $('shop-diamonds').textContent=data.inventory.crystal;
  $('panel-shop').classList.add('open');

  let html='';
  characters.forEach(c=>{
    const owned=data.ownedCharacters.includes(c.id);
    html+=`
      <div class="character-card" style="${owned?'opacity:0.5':''}">
        <div class="character-avatar" style="background-image: url('images/${c.id}.png');"></div>
        <b>${c.name}</b>
        <small>${owned?'Owned':'💎 '+c.price}</small>
        ${!owned?`<button onclick="buyChar('${c.id}', ${c.price})">Unlock</button>`:''}
      </div>
    `;
  });
  $('character-list').innerHTML=html;
};

$('build').onclick=()=>{ updateUI(); $('panel-craft').classList.add('open'); };

$('craft-staff').onclick=()=>{
  if(data.inventory.wood>=10&&!data.hasStaff){
    data.inventory.wood-=10;
    data.hasStaff=true;
    if(!data.equippedWeapon) data.equippedWeapon='staff';
    toast('🪄 Staff crafted!');
    updateUI(); saveData(); $('panel-craft').classList.remove('open');
  }
};

$('craft-sword').onclick=()=>{
  if(data.inventory.wood>=10&&data.inventory.stone>=5&&!data.hasSword){
    data.inventory.wood-=10; data.inventory.stone-=5;
    data.hasSword=true;
    if(!data.equippedWeapon) data.equippedWeapon='sword';
    toast('🗡️ Sword crafted!');
    updateUI(); saveData(); $('panel-craft').classList.remove('open');
  }
};

$('craft-shield').onclick=()=>{
  if(data.inventory.wood>=10&&data.inventory.stone>=5&&!data.hasShield){
    data.inventory.wood-=10; data.inventory.stone-=5;
    data.hasShield=true;
    toast('🛡️ Shield crafted!');
    updateUI(); saveData(); $('panel-craft').classList.remove('open');
  }
};

$('craft-cottage').onclick=()=>{
  if(data.inventory.wood>=20&&data.inventory.stone>=8){
    if(isStructureAt(player.x,player.y)){ toast('Not enough space!'); return; }
    data.inventory.wood-=20; data.inventory.stone-=8;
    data.structures.push({type:'cottage',x:player.x,y:player.y});
    data.respawnPoint={x:player.x,y:player.y};
    toast('🏡 Cottage built! Respawn point set!');
    updateUI(); saveData(); $('panel-craft').classList.remove('open');
  }
};

$('craft-chest').onclick=()=>{
  if(data.inventory.wood>=15&&data.inventory.stone>=5){
    data.inventory.wood-=15; data.inventory.stone-=5;
    data.structures.push({type:'chest',x:player.x,y:player.y});
    toast('🧰 Chest built!');
    updateUI(); saveData(); $('panel-craft').classList.remove('open');
  }
};

$('craft-wall').onclick=()=>{
  if(data.inventory.stone>=5){
    data.inventory.stone-=5;
    data.placedWalls.push({x:player.x,y:player.y});
    toast('🧱 Wall built!');
    updateUI(); saveData(); $('panel-craft').classList.remove('open');
  }
};

$('craft-portal').onclick=()=>{
  if(data.inventory.wood>=50&&data.inventory.stone>=30&&data.inventory.crystal>=10){
    if(isStructureAt(player.x,player.y)){ toast('Not enough space!'); return; }
    data.inventory.wood-=50; data.inventory.stone-=30; data.inventory.crystal-=10;
    data.structures.push({type:'portal',x:player.x,y:player.y});
    toast('🌑 Dungeon Portal built!');
    updateUI(); saveData(); $('panel-craft').classList.remove('open');
  }
};

window.buyChar=(id,price)=>{
  if(data.inventory.crystal>=price){
    data.inventory.crystal-=price;
    data.ownedCharacters.push(id);
    data.activeCharacter=id;
    toast('Unlocked!');
    updateUI(); saveData(); $('shop-open').click();
  } else { toast('Not enough diamonds!'); }
};

document.querySelectorAll('[data-dir]').forEach(b=>{
  let act=()=>{
    let d=b.dataset.dir;
    move(d==='left'?-1:d==='right'?1:0, d==='up'?-1:d==='down'?1:0);
  };
  b.addEventListener('pointerdown',e=>{ e.preventDefault(); act(); });
});

addEventListener('keydown',e=>{
  let k=e.key.toLowerCase();
  if(['arrowup','w'].includes(k))move(0,-1);
  if(['arrowdown','s'].includes(k))move(0,1);
  if(['arrowleft','a'].includes(k))move(-1,0);
  if(['arrowright','d'].includes(k))move(1,0);
});

$('btn-demolish').onclick=()=>{
  demolishMode=!demolishMode;
  if(demolishMode){
    $('btn-demolish').style.background='#e74c3c';
    $('btn-demolish').style.color='#fff';
    toast('Demolish Mode: ON');
  } else {
    $('btn-demolish').style.background='#fff';
    $('btn-demolish').style.color='#e74c3c';
    toast('Demolish Mode: OFF');
  }
};

function toast(msg){
  $('toast').textContent=msg;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1800);
}

function updateUI(){
  data.inventory.health=clampHealth(data.inventory.health);
  $('health').textContent=data.inventory.health;
  $('wood').textContent=data.inventory.wood;
  $('stone').textContent=data.inventory.stone;
  $('crystal').textContent=data.inventory.crystal;
  $('fruit').textContent=data.inventory.fruit;

  let nearPortal=data.structures.some(s=>
    s.type==='portal'&&Math.abs(s.x-player.x)<=2&&Math.abs(s.y-player.y)<=2
  );
  $('btn-enter-dungeon').style.display=nearPortal?'block':'none';
}

function draw(){
  ctx.clearRect(0,0,W,H);
  ctx.save();

  if(screenShake>0){
    const sx=(Math.random()-0.5)*screenShake;
    const sy=(Math.random()-0.5)*screenShake;
    ctx.translate(sx,sy);
    screenShake*=0.85;
    if(screenShake<0.5)screenShake=0;
  }

  let sky=ctx.createLinearGradient(0,0,0,H);
  if(timeOfDay<0.4){
    sky.addColorStop(0,'#c5edff'); sky.addColorStop(.42,'#d9edc0'); sky.addColorStop(1,'#b8d985');
  } else if(timeOfDay<0.6){
    sky.addColorStop(0,'#ff9a9e'); sky.addColorStop(.42,'#fecfef'); sky.addColorStop(1,'#a1c4fd');
  } else if(timeOfDay<0.9){
    sky.addColorStop(0,'#0f2027'); sky.addColorStop(.42,'#203a43'); sky.addColorStop(1,'#2c5364');
  } else {
    sky.addColorStop(0,'#ffb8d2'); sky.addColorStop(.42,'#ffeaa7'); sky.addColorStop(1,'#b8d985');
  }

  ctx.fillStyle=sky;
  ctx.fillRect(0,0,W,H);

  for(let sum=0;sum<20;sum++){
    for(let dx=-10;dx<=10;dx++){
      let dy=sum-10-dx;
      let x=Math.round(player.x)+dx;
      let y=Math.round(player.y)+dy;
      let p=screen(x,y);
      if(p.x>-tileW&&p.x<W+tileW&&p.y>-tileH*3&&p.y<H+tileH*2){ drawMapTile(x,y); }
    }
  }

  drawStructures();

  let home=data.structures.find(s=>s.type==='cottage');
  if(home){
    let hPos=screen(home.x,home.y);
    let pPos=screen(player.x,player.y);
    let angle=Math.atan2(hPos.y-pPos.y,hPos.x-pPos.x);
    let dist=Math.hypot(hPos.x-pPos.x,hPos.y-pPos.y);
    if(dist>150){
      ctx.save();
      ctx.translate(pPos.x+Math.cos(angle)*80,pPos.y-30+Math.sin(angle)*80);
      ctx.rotate(angle+Math.PI/2);
      ctx.fillStyle='rgba(255,215,0,0.8)';
      ctx.beginPath();
      ctx.moveTo(0,-15); ctx.lineTo(10,10); ctx.lineTo(-10,10);
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }

  drawCharacter();
  ctx.restore();

  if(!isSleeping){
    timeOfDay+=1/7200;
    if(timeOfDay>=1)timeOfDay=0;

    if(timeOfDay>0.6&&timeOfDay<0.62){
      isSleeping=true;
      $('sleep-overlay').style.display='flex';

      setTimeout(()=>{
        for(const [key,chunk] of chunks){
          const [cx,cy]=key.split(',').map(Number);
          for(let ly=0;ly<CHUNK_SIZE;ly++){
            for(let lx=0;lx<CHUNK_SIZE;lx++){
              const x=cx*CHUNK_SIZE+lx,y=cy*CHUNK_SIZE+ly,z=chunk[ly][lx];
              if(z.kind==='flower')continue;
              const fresh=makeTile(x,y);
              z.kind=fresh.kind;
              z.covered=fresh.covered;
              z.popping=false;
            }
          }
        }

        const home=data.respawnPoint || data.structures.find(s=>s.type==='cottage');
        if(home){ player.x=home.x; player.y=home.y; }

        timeOfDay=0;
        isSleeping=false;
        $('sleep-overlay').style.display='none';
        toast('☀️ A new day begins!');
      },3000);
    }
  }

  let icon=$('sky-indicator');
  if(timeOfDay<0.4)icon.textContent='☀️';
  else if(timeOfDay<0.6)icon.textContent='🌅';
  else if(timeOfDay<0.9)icon.textContent='🌙';
  else icon.textContent='🌄';

  updateUI();
  frame++;
  requestAnimationFrame(draw);
}

// --- LOADOUT PANEL ---
function hasArmorFromSave() {
  try {
    const dungeonSave = JSON.parse(localStorage.getItem('puniPuniDungeon') || '{}');
    return !!dungeonSave.hasArmor;
  } catch (e) { return false; }
}

function renderLoadout() {
  const panel = $('panel-loadout');
  if (!panel) {
    // Create loadout panel dynamically if not in HTML
    openLoadoutFallback();
    return;
  }
  const list = $('loadout-list');
  if (!list) return;
  list.innerHTML = '';

  const hasArmor = hasArmorFromSave();
  if (!data.equippedWeapon) {
    data.equippedWeapon = data.hasStaff ? 'staff' : (data.hasSword ? 'sword' : null);
  }

  // Weapon section
  const weaponBox = document.createElement('div');
  weaponBox.style.cssText = 'margin-bottom:14px;padding:10px;border-radius:10px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15);';
  weaponBox.innerHTML = '<div style="font-weight:bold;margin-bottom:8px;">Weapon</div>';

  const makeWeaponBtn = (id, label, owned, desc) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = `<b>${label}</b><br><small>${desc}</small>`;
    btn.style.cssText = 'display:block;width:100%;text-align:left;padding:10px 12px;margin-bottom:6px;border-radius:8px;border:2px solid '+(data.equippedWeapon===id?'#8d78d2':'#444')+';background:'+(data.equippedWeapon===id?'#3b2e63':'#22283a')+';color:'+(owned?'#fff':'#777')+';cursor:'+(owned?'pointer':'not-allowed')+';font-size:14px;';
    btn.disabled = !owned;
    btn.onclick = () => { if (owned) { data.equippedWeapon = id; renderLoadout(); } };
    return btn;
  };

  weaponBox.appendChild(makeWeaponBtn('sword', '🗡️ Sword', data.hasSword, 'Normal attack (1 dmg per hit)'));
  weaponBox.appendChild(makeWeaponBtn('staff', '🪄 Magic Staff', data.hasStaff, '+12% attack damage'));
  list.appendChild(weaponBox);

  // Defense section
  const defBox = document.createElement('div');
  defBox.style.cssText = 'margin-bottom:14px;padding:10px;border-radius:10px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15);';
  defBox.innerHTML = '<div style="font-weight:bold;margin-bottom:8px;">Defense</div>';

  const makeToggle = (key, label, owned, desc) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = `<b>${label}</b> — ${data[key] ? '<span style="color:#7CFC00;">EQUIPPED</span>' : '<span style="color:#aaa;">OFF</span>'}<br><small>${desc}</small>`;
    btn.style.cssText = 'display:block;width:100%;text-align:left;padding:10px 12px;margin-bottom:6px;border-radius:8px;border:2px solid '+(data[key]?'#2ecc71':'#444')+';background:'+(data[key]?'#1e4a2f':'#22283a')+';color:'+(owned?'#fff':'#777')+';cursor:'+(owned?'pointer':'not-allowed')+';font-size:14px;';
    btn.disabled = !owned;
    btn.onclick = () => { if (owned) { data[key] = !data[key]; renderLoadout(); } };
    return btn;
  };

  defBox.appendChild(makeToggle('equippedShield', '🛡️ Shield', data.hasShield, 'Reduce damage by 10%'));
  defBox.appendChild(makeToggle('equippedArmor', '🥋 Ancient Armor', hasArmor, 'Reduce damage by 35%'));
  list.appendChild(defBox);

  // Potions placeholder (future)
  const potBox = document.createElement('div');
  potBox.style.cssText = 'margin-bottom:14px;padding:10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px dashed rgba(255,255,255,0.2);color:#888;font-size:13px;text-align:center;';
  potBox.textContent = '🧪 Potions coming in a future update';
  list.appendChild(potBox);
}

function openLoadoutPanel() {
  if (!data.hasSword && !data.hasStaff) {
    toast('You need a sword or magic staff to enter the dungeon!');
    return;
  }
  const panel = $('panel-loadout');
  if (!panel) {
    // If HTML panel doesn't exist yet, use fallback simple prompt/confirm
    openLoadoutFallback();
    return;
  }
  renderLoadout();
  panel.classList.add('open');
}

function openLoadoutFallback() {
  // Fallback if HTML doesn't have panel-loadout yet:
  // Use equipped defaults and save before opening
  if (!data.equippedWeapon) {
    data.equippedWeapon = data.hasStaff ? 'staff' : 'sword';
  }
  saveData(false);
  $('dungeon-frame').style.display='block';
}

$('btn-enter-dungeon').onclick=()=>{
  if(!data.hasSword && !data.hasStaff){
    toast('You need a sword or magic staff to enter the dungeon!');
    return;
  }
  openLoadoutPanel();
};

// Wire up buttons inside loadout panel if present
if ($('loadout-enter')) {
  $('loadout-enter').onclick = () => {
    // Sync equip flags to main data for dungeon
    data.equippedShield = !!data.equippedShield;
    data.equippedArmor = !!data.equippedArmor;
    saveData(false);
    $('panel-loadout').classList.remove('open');
    $('dungeon-frame').style.display='block';
  };
}
if ($('loadout-cancel')) {
  $('loadout-cancel').onclick = () => {
    $('panel-loadout').classList.remove('open');
  };
}
if ($('loadout-close')) {
  $('loadout-close').onclick = () => {
    $('panel-loadout').classList.remove('open');
  };
}

updateUI();
draw();

})();
