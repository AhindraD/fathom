"use client";

import { useEffect, useRef } from "react";

/**
 * DepthField: soft underwater light and settling observations for the hero.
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

const float PERIOD = 6.2;

float depthMu(float t) { return 0.5 + 0.08 * sin(t * 0.09) + 0.05 * sin(t * 0.23 + 1.1) + uPull * 0.12; }
float depthSigma(float t) { return 0.16 + 0.04 * sin(t * 0.17 + 0.5); }
float surfaceY(float x, float mu, float sg) {
  float base = min(0.12, uCeil * 0.45);
  float amp = min(0.22 * min(0.14 / sg, 1.15), max(uCeil - base, 0.04));
  return base + amp * exp(-pow(x - mu, 2.0) / (2.0 * sg * sg));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y) * 1.7;
  float t = uTime;
  float ft = t * 0.07;

  vec2 q = vec2(fbm(p + vec2(0.0, -ft)), fbm(p + vec2(5.2, 1.3 - ft)));
  vec2 r = vec2(fbm(p + 2.0 * q + vec2(1.7 + ft * 0.25, 9.2 - ft)), fbm(p + 2.0 * q + vec2(8.3, 2.8 - ft)));
  float f = fbm(p + 1.8 * r);

  float mu = depthMu(t);
  float sg = depthSigma(t);
  float surface = surfaceY(uv.x, mu, sg) + (r.x - 0.5) * 0.06 + (f - 0.5) * 0.04;

  float k = floor(t / PERIOD);
  float ph = fract(t / PERIOD);
  float dx = mu + (hash1(k) - 0.5) * sg * 2.0;
  float landY = surfaceY(dx, mu, sg);
  float fall = 0.32;
  float glow = 0.0;
  if (ph < fall) {
    float u = ph / fall;
    float dy = mix(1.05, landY, u * u);
    vec2 d = vec2((uv.x - dx) * aspect, uv.y - dy);
    float head = exp(-dot(d, d) / 0.00009);
    float trail = exp(-pow(d.x, 2.0) / 0.00005) * smoothstep(0.0, 0.01, d.y) * exp(-d.y / 0.08);
    glow = head * 1.1 + trail * 0.4;
  } else {
    float u = (ph - fall) / (1.0 - fall);
    float dist = abs(uv.x - dx) * aspect;
    float front = u * 0.5;
    float ring = sin((dist - front) * 55.0) * exp(-pow(dist - front, 2.0) / 0.009) * (1.0 - u);
    surface += ring * 0.018;
    vec2 d = vec2((uv.x - dx) * aspect, uv.y - landY);
    glow = exp(-dot(d, d) / (0.0016 + u * 0.012)) * pow(1.0 - u, 2.0);
  }

  float body = smoothstep(surface + 0.03, surface - 0.03, uv.y);
  float depth = clamp((surface - uv.y) / max(surface, 0.05), 0.0, 1.0);
  float rim = exp(-pow((uv.y - surface) / 0.02, 2.0));
  float crest = exp(-pow((uv.y - surface) / 0.007, 2.0));
  float wisp = smoothstep(0.5, 0.72, f) * smoothstep(surface + 0.32, surface, uv.y);

  // Mist canvas behind; teal depth body (depth clarity brand).
  vec3 bg = vec3(0.91, 0.93, 0.95);
  vec3 tealLight = vec3(0.12, 0.65, 0.63);
  vec3 teal = vec3(0.04, 0.43, 0.42);
  vec3 deep = vec3(0.03, 0.22, 0.28);
  vec3 liquid = mix(tealLight, teal, smoothstep(0.0, 0.35, depth));
  liquid = mix(liquid, deep, smoothstep(0.35, 1.0, depth));

  vec3 col = mix(bg, teal * 0.55, wisp * 0.55);
  col = mix(col, liquid, body);
  col += vec3(0.55, 0.9, 0.88) * rim * 0.28 * body;
  col += vec3(0.75, 0.95, 0.93) * crest * 0.35;
  col += vec3(0.85, 0.98, 0.96) * glow * 0.9;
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
    let ceil = 0.36;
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
      ceil = Math.max(0.08, Math.min(0.36, room / r.height));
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
