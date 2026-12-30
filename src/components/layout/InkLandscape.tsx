"use client";

import { useEffect, useRef } from "react";

// 按画幅重排山脊、落日与江面。固定种子使各个登录步骤的景物保持一致。
function paint(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !canvas.clientWidth || !canvas.clientHeight) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2, 1600 / Math.max(canvas.clientWidth, canvas.clientHeight));
  const w = canvas.width = Math.round(canvas.clientWidth * dpr);
  const h = canvas.height = Math.round(canvas.clientHeight * dpr);
  const wide = w / h > 1.65;
  let seed = 734;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const wash = ctx.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, "#eae4d6");
  wash.addColorStop(.52, "#f7f3e8");
  wash.addColorStop(1, "#d8d4c4");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
  const sx = w * (wide ? .76 : .63), sy = h * (wide ? .35 : .32);
  const radius = Math.min(h * (wide ? .13 : .072), w * .105);
  ctx.fillStyle = "#c94c32";
  ctx.beginPath();
  ctx.arc(sx, sy, radius, 0, Math.PI * 2);
  ctx.fill();

  // 在远山与近岸之间逐层留出雾气，山脊以不同尺度的折线叠加。
  const ridge = (points: number[], ink: string, strength: number, base: number, roughness: number) => {
    const heights = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      const u = x / w * (points.length - 1), i = Math.floor(u);
      heights[x] = points[i] + (points[i+1] - points[i]) * (u-i);
    }
    for (let step = w / 14; step >= 1; step /= 2) {
      let a = random() - .5, b = random() - .5;
      for (let x = 0; x < w; x++) {
        if (Math.floor(x/step) !== Math.floor((x-1)/step)) { a = b; b = random() - .5; }
        heights[x] += (a + (b-a) * (x/step % 1)) * roughness * Math.pow(14*step/w, .75);
      }
    }
    const fog = ctx.createLinearGradient(0, Math.min(...points)*h, 0, base*h);
    fog.addColorStop(0, ink);
    fog.addColorStop(.55, ink);
    fog.addColorStop(1, "#ebe8db");
    ctx.globalAlpha = strength;
    ctx.fillStyle = fog;
    ctx.beginPath();
    ctx.moveTo(0, base*h);
    for (let x = 0; x < w; x++) ctx.lineTo(x, Math.min(base, heights[x])*h);
    ctx.lineTo(w, base*h);
    ctx.fill();
    ctx.fillStyle = ink;
    for (let x = 0; x < w; x++) {
      const y = heights[x]*h;
      if (y >= base*h) continue;
      ctx.globalAlpha = strength * random() * .27;
      ctx.fillRect(x, y, 1, random() * (base*h-y));
    }
    ctx.globalAlpha = 1;
  }
  ridge([.37,.4,.43,.39,.44,.38,.45,.41,.36,.29,.31,.21], "#888779", .31, .55, .069);
  ridge([.3,.34,.43,.46,.51,.47,.49,.44,.41,.43,.36], "#656c65", .42, .60, .08);
  ridge([.66,.61,.60,.565,.55,.52,.47,.49,.39,.35,.32], "#535e56", .55, .63, .07);
  ridge([.34,.39,.44,.45,.49,.54,.56,.62,.68,.72], "#384741", .76, .67, .066);
  ridge([.72,.72,.71,.695,.68,.65,.61,.60,.56,.48,.46], "#35413e", .78, .707, .05);
  ridge([.52,.55,.61,.63,.67,.69,.70,.73,.76,.80,.86], "#1f302f", .93, .735, .045);
  // 水纹与单帆
  for (let i=0;i<1600;i++) {
    const x = random()*w, y = (.71 + random()*.29)*h;
    ctx.fillStyle = random() > .55 ? "#fffef5" : "#636858";
    ctx.globalAlpha = random()*.18;
    ctx.fillRect(x, y, random()**3*w*.13, random()*dpr);
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(w*.58,h*.797);
  const scale = Math.min(w/680,h/620);
  ctx.scale(scale,scale);
  ctx.fillStyle = "#313631";
  const hull = new Path2D("M-25 -2 Q0 1 25 -3 L19 2 L-18 3 Z M-2 0 L-1 -45 L0 0Z");
  ctx.fill(hull);
  ctx.fillStyle = "#9b3927";
  ctx.fill(new Path2D("M-3 -42 Q-7 -31 -17 -9 L-3 -6Z M1 -34 Q10 -22 12 -9 L1 -7Z"));
  ctx.restore();
  ridge([.79,.84,.88,.9,.94,.96,1.02,1.05,1.06], "#273732", .95, 1.25, .03);
  // 飞雁
  ctx.fillStyle = "#444239";
  for (const [x,y,s] of [[.32,.306,1],[.36,.285,.75],[.40,.30,.49],[.287,.335,.55]]) {
    ctx.save();ctx.translate(w*x,h*y);ctx.scale(scale*s,scale*s);
    ctx.fill(new Path2D("M-11 -5 Q-4 -5 0 0 Q4 -6 12 -6 Q5 -4 0 3 Q-4 -2 -11 -5"));
    ctx.restore();
  }
  const grain = ctx.getImageData(0,0,w,h);
  for (let i=0;i<grain.data.length;i+=4) {
    const dust = (random()+random()-1)*15;
    for (let j=0;j<3;j++) grain.data[i+j] += dust;
  }
  ctx.putImageData(grain,0,0);
}

export function InkLandscape() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => paint(canvas));
    });
    observer.observe(canvas);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
