(function(){
'use strict';
// Draw once at high resolution so the hero can be resized without shipping an image library.
let art;
globalThis.PhiScenery=()=>{
  if(art)return art;
  const canvas=document.createElement('canvas'); canvas.width=2100;canvas.height=560;
  const ctx=canvas.getContext('2d');
  if(!ctx)return '';
  let seed=17513;
  const rnd=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
  ctx.scale(2.8,2.8);
  const grad=(axis,colors)=>{
    const g=ctx.createLinearGradient(...axis);colors.forEach(([x,c])=>g.addColorStop(x,c));return g;
  };
  const poly=(path,color)=>{
    ctx.fillStyle=color;ctx.beginPath();path.forEach(([x,y])=>ctx.lineTo(x,y));ctx.closePath();ctx.fill();
  };
  const line=(path,color,width)=>{
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();path.forEach(([x,y])=>ctx.lineTo(x,y));ctx.stroke();
  };
  ctx.fillStyle=grad([0,0,0,200],[[0,'#d6e8e6'],[.5,'#f4ead0'],[.73,'#f4eadc'],[1,'#bdded6']]);
  ctx.fillRect(0,0,750,200);
  const glow=ctx.createRadialGradient(528,65,25,528,65,150);
  glow.addColorStop(0,'#ffe2ab69');glow.addColorStop(1,'#fff9ec00');ctx.fillStyle=glow;ctx.fillRect(300,0,450,200);
  ctx.beginPath();ctx.arc(533,59,23.5,0,Math.PI*2);ctx.fillStyle='#edb475';ctx.fill();
  for(let i=0;i<42;i++){
    const x=375+rnd()*400,y=rnd()*105,w=10+rnd()*120;
    ctx.fillStyle=`rgba(255,255,248,${rnd()*.48})`;
    ctx.beginPath();ctx.ellipse(x,y,w/2,rnd()*.9,0,0,Math.PI*2);ctx.fill();
  }
  const ridge=(vertices,amp)=>{
    const p=[vertices[0]];
    function split(a,b,f){
      const [x,y]=a,[u,v]=b;
      if(u-x<1.3){p.push(b);return;}
      const d=rnd()*.42+.29;const q=[x+(u-x)*d, y+(v-y)*d+(rnd()-.5)*f];
      split(a,q,f*.64);split(q,b,f*.64);
    }
    vertices.slice(1).forEach((q,i)=>split(vertices[i],q,amp));return p;
  };
  function hills(v,tint,bottom,amp=9){
    const a=ridge(v,amp);
    poly([...a,[800,bottom],[v[0][0],bottom]],tint);return a;
  }
  hills([[175,128],[290,105],[351,88],[385,95],[422,79],[435,75],[486,96],[532,77],[565,82],[612,58],[624,62],[647,50],[682,62],[711,49],[761,71]],'#c3d5ca',148);
  hills([[185,145],[285,122],[365,110],[402,95],[434,98],[470,90],[500,97],[544,110],[590,89],[619,91],[680,65],[717,84],[767,60]],'#9fbeb3',143,13);
  hills([[180,144],[283,126],[344,123],[385,99],[420,110],[453,106],[519,124],[545,132],[589,105],[640,101],[702,80],[762,87]],'#77a599',146,9);
  const haze=grad([0,101,0,148],[[0,'#f2f7eb00'],[.94,'#ebf2dfbb'],[1,'#dae9e3a0']]);
  ctx.fillStyle=haze;ctx.fillRect(160,101,600,50);
  ctx.fillStyle=grad([0,137,0,205],[[0,'#e7eee0'],[1,'#9dc5bb']]);ctx.fillRect(130,137,620,70);
  for(let i=0;i<136;i++){
    const x=235+rnd()*550,y=138+rnd()*68;
    line([[x,y],[x+rnd()*41,y]],rnd()<.35?'#5284773b':'#fff9dd88',.15+rnd()*.67);
  }
  for(let i=0;i<60;i++){
    const x=533+(rnd()-.5)*55,y=138+rnd()*62;
    line([[x,y],[x+2+rnd()*16,y]],'#ffedc68a',.3+rnd()*.7);
  }
  const pine=(x,y,h,col)=>{
    const b=x+(rnd()-.5)*h*.06;
    line([[b,y-h],[x,y]],col,Math.max(.3,h*.018));
    const spread=.13+rnd()*.1;
    for(let k=0;k<17;k++){
      const f=k/19;
      const p=b+(x-b)*f,t=y-h+h*f;
      const w=h*(.012+(f*.76+.2)*spread*(.48+.56*rnd()));
      poly([[p,t-h*.12],[p+w*.63,t],[p+w,t+h*.045],[p+w*.45,t+h*.036],[p+w*.86,t+h*.082],[p,t+h*.042],[p-w*.93,t+h*.071],[p-w*.56,t+h*.025],[p-w,t+h*.035],[p-w*.5,t]],col);
    }
  };
  const distant=ridge([[299,148],[340,123],[367,114],[430,135],[490,140],[521,142]],6);
  poly([...distant,[300,142]],'#659287');distant.forEach(([x,y],i)=>{if(i%3===0)pine(x,y+1,1+rnd()*5,'#659287');});
  const right=ridge([[547,147],[596,136],[618,126],[630,128],[657,109],[692,94],[712,109],[755,101]],6);
  poly([...right,[757,150]],'#4d8479');
  right.forEach(([x,y],i)=>{if(i%2===0)pine(x,y+1,2+rnd()**2*10,'#4d8479');});
  const shore=ridge([[577,167],[609,155],[650,148],[696,136],[751,113]],6);
  poly([...shore,[760,175],[639,172]],'#32695e');
  shore.forEach(([x,y],i)=>{if(i%2===0)pine(x,y+3,(x-572)/9*(.4+rnd()*1.9),'#32695e');});
  const near=ridge([[457,206],[527,197],[557,191],[599,191],[662,169],[715,161],[758,143]],7);
  poly([...near,[780,205]],'#23574d');
  near.forEach(([x,y],i)=>{if(i%4===0)pine(x,y+3,Math.max(1,(x-565)*.2*(.28+rnd())),'#23574d');});
  [[643,186,44],[700,181,83],[676,176,61],[727,170,114],[752,164,74],[615,198,29]].forEach(([x,y,h])=>pine(x,y,h,'#18483e'));
  ctx.lineCap='round';
  [[444,49,6],[462,56,4],[469,37,5],[585,38,3]].forEach(([x,y,r])=>{
    ctx.beginPath();ctx.moveTo(x-r,y-2);ctx.quadraticCurveTo(x-2,y-2,x,y+1);ctx.quadraticCurveTo(x+2,y-2,x+r,y-3);ctx.strokeStyle='#486e64';ctx.lineWidth=.95;ctx.stroke();
  });
  ctx.fillStyle=grad([0,0,750,0],[[0,'#edf4ef'],[.28,'#edf4ef'],[.43,'#edf4efe8'],[.55,'#edf4ef78'],[.73,'#edf4ef00']]);
  ctx.fillRect(0,0,750,200);
  const img=ctx.getImageData(0,0,canvas.width,canvas.height);
  for(let i=0;i<img.data.length;i+=4){
    const n=(rnd()-.5)*10;img.data[i]+=n;img.data[i+1]+=n;img.data[i+2]+=n;
  }
  ctx.putImageData(img,0,0);
  art=canvas.toDataURL('image/webp',.93);
  return art;
};
})();
