/** Seeded flakes and branching edge crystals; patterns don't flicker
 *  between frames. Canvas coordinates are CSS pixels. */
const random = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
export function paintSnow(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, amount: number) {
  if (amount <= .01) return;
  ctx.save(); ctx.fillStyle = '#f0f7ff';
  for (let i=0;i<Math.round(120*amount);i++) {
    const depth=.3+random(i+5)*.7, x=(random(i+9)*width+Math.sin(time*.25+i)*22+time*depth*8+width)%(width+12)-6;
    const y=(random(i+81)*height+time*(12+depth*30))%(height+12)-6;
    ctx.globalAlpha=.25+depth*.65; ctx.beginPath();ctx.ellipse(x,y,.7+depth*1.7,.9+depth*1.8,0,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}
export function paintFrost(ctx: CanvasRenderingContext2D, width: number, height: number, amount: number) {
  if(amount<=.01) return;
  ctx.save();ctx.lineCap='round';
  const reach=Math.min(width,height)*(.14+amount*.18);
  for(const [x,y,rotation] of [[0,0,0],[width,0,Math.PI/2],[width,height,Math.PI],[0,height,-Math.PI/2]]) {
    ctx.save();ctx.translate(x,y);ctx.rotate(rotation);
    const fog=ctx.createRadialGradient(0,0,0,0,0,reach*1.45);fog.addColorStop(0,`rgba(220,239,255,${amount*.65})`);fog.addColorStop(.5,`rgba(218,236,251,${amount*.15})`);fog.addColorStop(1,'rgba(220,240,255,0)');
    ctx.fillStyle=fog;ctx.fillRect(-reach*1.5,-reach*1.5,reach*3,reach*3);
    ctx.strokeStyle=`rgba(229,246,255,${amount*.52})`;ctx.lineWidth=.8;
    for(let ray=0;ray<12;ray++){
      const angle=.05+ray/11*1.47,len=reach*(.45+random(ray+14)*.6),dx=Math.cos(angle),dy=Math.sin(angle);
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(dx*len,dy*len);
      for(let twig=1;twig<7;twig++){const p=twig/7,len2=len*(1-p)*.21,px=dx*len*p,py=dy*len*p;for(const side of [-1,1]){const a=angle+side*.65;ctx.moveTo(px,py);ctx.lineTo(px-Math.cos(a)*len2,py-Math.sin(a)*len2);}}
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
