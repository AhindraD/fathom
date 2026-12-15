"use client";

import { useEffect, useRef } from "react";

/**
 * DepthField: dark stepped depth with smooth parabolic crowns and punchy drops.
 * Half-resolution, ~30fps, paused off-screen. Reduced motion: one still frame.
 * No WebGL: canvas stays empty (progressive enhancement).
 */

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uPull;
uniform float uCeil;

float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

float mound(float x, float mu, float halfW, float amp) {
  float t = abs(x - mu) / max(halfW, 0.001);
  // Softer crown: wider falloff, flatter peak (higher power on the smoothstep wing).
  float w = clamp(1.0 - t, 0.0, 1.0);
  float s = w * w * (3.0 - 2.0 * w);
  return amp * s * s;
}
float terraceY(float x, float pull) {
  float xp = clamp(x - pull * 0.07, 0.0, 1.0);
  float loft = max(uCeil, 0.34);
  float floorY = loft * 0.16;
  float valley = loft * 0.24;
  // Two wider, taller crowns with smooth ascend/descend.
  float crowns = max(
    mound(xp, 0.32, 0.34, loft * 0.82),
    mound(xp, 0.72, 0.30, loft * 0.70)
  );
  float y = floorY + crowns;
  // Soft valley between crowns — keep drops readable without cliffs.
  float notch = smoothstep(0.45, 0.52, xp) * (1.0 - smoothstep(0.56, 0.63, xp));
  y = mix(y, valley, notch * 0.55);
  y = mix(floorY, y, smoothstep(0.0, 0.08, xp));
  y = mix(y, floorY, smoothstep(0.92, 1.0, xp));
  return clamp(y, floorY, loft);
}

const float PERIOD = 14.0;

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y) * 1.5;
  float t = uTime;
  float ft = t * 0.018;

  vec2 q = vec2(fbm(p + vec2(0.0, -ft)), fbm(p + vec2(5.2, 1.3 - ft)));
  vec2 r = vec2(fbm(p + 1.4 * q + vec2(1.7, 9.2)), fbm(p + 1.4 * q + vec2(8.3, 2.8)));
  float f = fbm(p + 1.2 * r);

  float surface = terraceY(uv.x, uPull) + (r.x - 0.5) * 0.012 + (f - 0.5) * 0.008;
  surface = min(surface, uCeil);

  float k = floor(t / PERIOD);
  float ph = fract(t / PERIOD);
  float dx = 0.20 + hash1(k) * 0.55 + uPull * 0.04;
  float landY = terraceY(dx, uPull);
  float fall = 0.22;
  float glow = 0.0;
  if (ph < 0.35) {
    float local = ph / 0.35;
    if (local < fall) {
      float u = local / fall;
      float dy = mix(1.02, landY, u * u);
      vec2 d = vec2((uv.x - dx) * aspect, uv.y - dy);
      glow = exp(-dot(d, d) / 0.0001) * 0.75;
    } else {
      float u = (local - fall) / (1.0 - fall);
      vec2 d = vec2((uv.x - dx) * aspect, uv.y - landY);
      glow = exp(-dot(d, d) / (0.002 + u * 0.02)) * pow(1.0 - u, 2.0) * 0.55;
    }
  }

  float body = smoothstep(surface + 0.024, surface - 0.024, uv.y);
  float depth = clamp((surface - uv.y) / max(surface, 0.08), 0.0, 1.0);
  float rim = exp(-pow((uv.y - surface) / 0.022, 2.0));
  float crest = exp(-pow((uv.y - surface) / 0.012, 2.0));
  float wisp = smoothstep(0.58, 0.78, f) * smoothstep(surface + 0.22, surface, uv.y) * 0.35;

  vec3 bg = vec3(0.043, 0.059, 0.071);
  vec3 tealLight = vec3(0.18, 0.78, 0.74);
  vec3 teal = vec3(0.05, 0.42, 0.40);
  vec3 deep = vec3(0.01, 0.06, 0.09);
  vec3 liquid = mix(tealLight, teal, smoothstep(0.0, 0.3, depth));
  liquid = mix(liquid, deep, smoothstep(0.28, 1.0, depth));

  vec3 col = mix(bg, teal * 0.28, wisp);
  col = mix(col, liquid, body);
  col += vec3(0.5, 0.92, 0.88) * rim * 0.28 * body;
  col += vec3(0.78, 0.96, 0.94) * crest * 0.28;
  col += vec3(0.88, 0.98, 0.96) * glow * 0.65;
  col *= 0.68 + 0.32 * smoothstep(1.0, 0.28, uv.y);
  gl_FragColor = vec4(col, 1.0);
}`;

const VERT = `attribute vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;
const SCALE = 0.45;
const FPS = 30;

export function DepthField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!canvas || !gl) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uPull = gl.getUniformLocation(prog, "uPull");
    const uCeil = gl.getUniformLocation(prog, "uCeil");

    let raf = 0;
    let last = 0;
    let visible = false;
    let pull = 0;
    let pullTarget = 0;
    let ceil = 0.48;
    const t0 = performance.now();

    const draw = (now: number) => {
      pull += (pullTarget - pull) * 0.05;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, 40.5 + (reduce ? 0 : (now - t0) / 1000));
      gl.uniform1f(uPull, pull);
      gl.uniform1f(uCeil, ceil);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / FPS) return;
      last = now;
      draw(now);
    };
    const start = () => {
      if (reduce || raf || !visible) return;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const area = canvas.closest("section") ?? canvas;
    const ceilingEl = area.querySelector<HTMLElement>("[data-depth-ceiling]");
    const measureCeil = () => {
      const r = area.getBoundingClientRect();
      if (!ceilingEl || !r.height) return;
      const room = r.bottom - ceilingEl.getBoundingClientRect().bottom - 28;
      ceil = Math.max(0.34, Math.min(0.62, room / r.height));
    };

    const resize = () => {
      measureCeil();
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      canvas.width = Math.max(64, Math.round(rect.width * SCALE));
      canvas.height = Math.max(64, Math.round(rect.height * SCALE));
      draw(performance.now());
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pullTarget = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
    };
    const onLeave = () => {
      pullTarget = 0;
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    if (ceilingEl) ro.observe(ceilingEl);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
      else stop();
    });
    io.observe(canvas);
    area.addEventListener("pointermove", onMove as EventListener);
    area.addEventListener("pointerleave", onLeave);
    resize();
    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      area.removeEventListener("pointermove", onMove as EventListener);
      area.removeEventListener("pointerleave", onLeave);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden data-testid="depth-field" />;
}
