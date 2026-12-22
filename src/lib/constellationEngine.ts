import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  people,
  edges as allEdges,
  branchById,
  peopleById,
  aliveInYear,
  aliveInEra,
  relativesOf,
  isConnected,
  connectionCount,
  YEAR_MIN,
  YEAR_MAX,
} from './archive';
import type { Branch, Edge, Person } from './types';

const FOV = 38;
const MID_YEAR = (YEAR_MIN + YEAR_MAX) / 2;
const X_SPAN = 120;
const xForYear = (year: number): number => ((year - MID_YEAR) / (YEAR_MAX - YEAR_MIN)) * X_SPAN;
const TAU = Math.PI * 2;

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);

/** A star under the pointer, in viewport pixels. */
export interface ConstellationPick {
  id: number;
  x: number;
  y: number;
}

export interface ConstellationOptions {
  container: HTMLElement;
  /** Called when a star is clicked. */
  onPick?: ((id: number) => void) | null;
  /** Called when the hovered star changes, with viewport coordinates. */
  onHover?: ((pick: ConstellationPick | null) => void) | null;
  reducedMotion?: boolean;
  ambient?: boolean;
  theme?: string;
}

export interface ConstellationState {
  branch: string;
  era: string;
  year: number | null;
  selectedId: number | null;
}

export interface ConstellationDebug {
  render: { frame: number; calls: number; triangles: number; points: number; lines: number };
  targetAlpha: number[];
  liveAlpha: number[];
  liveSize: number[];
  currentSize: number[];
  uReveal: number;
  uScale: number;
  cameraDistance: number;
  pointsVisible: boolean;
  appearanceDirty: boolean;
  drawRange: THREE.BufferGeometry['drawRange'];
  programs: number | undefined;
}

/** The handle returned by createConstellation(). */
export interface ConstellationEngine {
  update(nextState: Partial<ConstellationState>): void;
  focusPerson(id: number): void;
  overview(instant?: boolean): void;
  getState(): ConstellationState;
  isUserInteracting(): boolean;
  debug(): ConstellationDebug;
  dispose(): void;
}

interface Nebula {
  pos: [number, number, number];
  scale: number;
  color: number;
  opacity: number;
}

interface LabelPalette {
  sub: string;
  shadow: string;
  shadowBlur: number;
  subBlur: number;
}

interface Palette {
  nebulas: Nebula[];
  nebulaBlend: THREE.Blending;
  stars: string[];
  starSizeBase: number;
  starSizeVar: number;
  starAlphaBase: number;
  starAlphaVar: number;
  coreColor: [number, number, number];
  coreStrength: number;
  pointBlend: THREE.Blending;
  ringColour: string;
  ringOpacity: (century: number) => number;
  ringBlend: THREE.Blending;
  label: string;
  labelOpacity: number;
  labelPalette: LabelPalette;
  branchLerp: number;
  edgeColour: string;
  edgeOpacity: number;
  edgeBlend: THREE.Blending;
  highlightColour: string;
  highlightBlend: THREE.Blending;
  ringStroke: string;
}

interface Flight {
  start: number;
  duration: number;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
}

interface PointerDown {
  x: number;
  y: number;
  t: number;
  id: number;
}

interface OverviewSettings {
  target: THREE.Vector3;
  position: THREE.Vector3;
  distance: number;
}

interface HoverHit {
  id: number;
  sx: number;
  sy: number;
}

/** Position in the 3D field. Uploaded trees always carry one; fall back to the origin. */
const posOf = (p: Person): [number, number, number] => p.pos || [0, 0, 0];

function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VERT = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aAlpha;
  uniform float uScale;
  uniform float uTime;
  uniform float uReveal;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.86 + 0.14 * sin(uTime * 1.15 + position.x * 0.37 + position.y * 0.53 + position.z * 0.29);
    float perspective = 140.0 / max(1.0, -mv.z);
    gl_PointSize = clamp(aSize * uScale * perspective * (0.9 + 0.1 * twinkle), 1.0, 46.0);
    vColor = aColor;
    vAlpha = aAlpha * twinkle * uReveal;
  }
`;

const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  uniform vec3 uCoreColor;
  uniform float uCoreStrength;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    if (d > 1.0) discard;
    float core = 1.0 - smoothstep(0.0, 0.5, d);
    float halo = pow(max(0.0, 1.0 - d), 2.0);
    float a = (core * 1.15 + halo * 0.5) * vAlpha;
    if (a < 0.002) discard;
    vec3 col = vColor * (0.9 + core * 0.55) + uCoreColor * (core * core * uCoreStrength * min(1.0, vAlpha));
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  }
`;

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The 2D canvas is not available.');
  return ctx;
}

function makeGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = context2d(c);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.07)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

function makeRingTexture(colour = '#ffdfa8'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = context2d(c);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = colour;
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(64, 64, 44, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(64, 64, 44, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
  return new THREE.CanvasTexture(c);
}

function makeLabelSprite(
  text: string,
  subtext: string,
  colour: string,
  opacity = 0.86,
  palette: Partial<LabelPalette> = {},
): THREE.Sprite {
  const { sub = 'rgba(214, 206, 191, 0.72)', shadow = 'rgba(0,0,0,0.65)', shadowBlur = 12, subBlur = 6 } = palette;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = context2d(c);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = shadow;
  ctx.shadowBlur = shadowBlur;
  ctx.fillStyle = colour;
  ctx.font = '500 68px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(text, 256, subtext ? 62 : 82);
  if (subtext) {
    ctx.shadowBlur = subBlur;
    ctx.fillStyle = sub;
    ctx.font = '600 24px "Manrope", Arial, sans-serif';
    ctx.fillText(subtext.toUpperCase(), 256, 122);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(11.5, 3.6, 1);
  sprite.renderOrder = 3;
  return sprite;
}

function createRenderer(): THREE.WebGLRenderer | null {
  try {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    return renderer.getContext() ? renderer : null;
  } catch {
    return null;
  }
}

export function createConstellation({
  container,
  onPick,
  onHover,
  reducedMotion = false,
  ambient = false,
  theme,
}: ConstellationOptions): ConstellationEngine | null {
  const created = createRenderer();
  if (!created) return null;
  const renderer = created;

  const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'constellation-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.style.touchAction = 'none';
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 900);

  /* ---------- Theme palette ---------- */
  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  const activeTheme = theme || docEl?.dataset.theme || 'dark';
  const LIGHT = activeTheme === 'light';
  const accentId = docEl?.dataset.accent || 'gold';
  const readVar = (name: string, fallback: string): string => {
    try {
      return (docEl ? getComputedStyle(docEl).getPropertyValue(name).trim() : '') || fallback;
    } catch {
      return fallback;
    }
  };
  const goldCss = readVar('--gold', LIGHT ? '#9a6a1e' : '#e8b56a');
  const highlightCss = readVar('--highlight', LIGHT ? '#7e5112' : '#ffe2ac');
  const pal: Palette = LIGHT
    ? {
        nebulas: [
          { pos: [-78, -26, -150], scale: 235, color: 0x9aa4dc, opacity: 0.16 },
          { pos: [74, 28, -170], scale: 220, color: 0xd9a67a, opacity: 0.12 },
          { pos: [4, -66, -185], scale: 250, color: 0x86bcc4, opacity: 0.1 },
        ],
        nebulaBlend: THREE.NormalBlending,
        stars: ['#6b6a80', '#7b83a8', '#9a7a4f', '#8a90a6'],
        starSizeBase: 1.5,
        starSizeVar: 3.6,
        starAlphaBase: 0.14,
        starAlphaVar: 0.26,
        coreColor: [0.13, 0.11, 0.08],
        coreStrength: 0.3,
        pointBlend: THREE.NormalBlending,
        ringColour: accentId === 'gold' ? '#9a6a1e' : goldCss,
        ringOpacity: (century) => (century === 1800 ? 0.4 : 0.24),
        ringBlend: THREE.NormalBlending,
        label: '#33291b',
        labelOpacity: 0.88,
        labelPalette: { sub: 'rgba(66, 60, 50, 0.8)', shadow: 'rgba(243, 238, 228, 0.92)', shadowBlur: 8, subBlur: 4 },
        branchLerp: 0.36,
        edgeColour: accentId === 'gold' ? '#8a6a3a' : goldCss,
        edgeOpacity: 0.46,
        edgeBlend: THREE.NormalBlending,
        highlightColour: accentId === 'gold' ? '#7e5112' : highlightCss,
        highlightBlend: THREE.NormalBlending,
        ringStroke: accentId === 'gold' ? '#9a6a1e' : goldCss,
      }
    : {
        nebulas: [
          { pos: [-78, -26, -150], scale: 235, color: 0x4547a8, opacity: 0.19 },
          { pos: [74, 28, -170], scale: 220, color: 0xa25c3d, opacity: 0.13 },
          { pos: [4, -66, -185], scale: 250, color: 0x2e6f8f, opacity: 0.09 },
        ],
        nebulaBlend: THREE.AdditiveBlending,
        stars: ['#f2e7d0', '#c9d4ff', '#f4cf9a', '#9fa9d6'],
        starSizeBase: 2.1,
        starSizeVar: 5.6,
        starAlphaBase: 0.2,
        starAlphaVar: 0.45,
        coreColor: [1.0, 0.95, 0.84],
        coreStrength: 0.6,
        pointBlend: THREE.AdditiveBlending,
        ringColour: accentId === 'gold' ? '#c6a56b' : goldCss,
        ringOpacity: (century) => (century === 1800 ? 0.2 : 0.11),
        ringBlend: THREE.AdditiveBlending,
        label: accentId === 'gold' ? '#e9d6b3' : highlightCss,
        labelOpacity: 0.82,
        labelPalette: { sub: 'rgba(214, 206, 191, 0.72)', shadow: 'rgba(0,0,0,0.65)', shadowBlur: 12, subBlur: 6 },
        branchLerp: 0,
        edgeColour: accentId === 'gold' ? '#d9b26c' : goldCss,
        edgeOpacity: 0.32,
        edgeBlend: THREE.AdditiveBlending,
        highlightColour: accentId === 'gold' ? '#ffd997' : highlightCss,
        highlightBlend: THREE.AdditiveBlending,
        ringStroke: accentId === 'gold' ? '#ffdfa8' : highlightCss,
      };

  let width = Math.max(1, container.clientWidth);
  let height = Math.max(1, container.clientHeight);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.85;
  controls.screenSpacePanning = true;
  controls.minDistance = 9;
  controls.maxDistance = 360;
  controls.autoRotate = true;
  controls.autoRotateSpeed = ambient ? 0.32 : 0.42;
  controls.enabled = !ambient;
  controls.enablePan = !ambient;
  controls.enableZoom = !ambient;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

  if (reducedMotion) {
    controls.autoRotate = false;
    controls.enableDamping = false;
  }

  /* ---------- Backdrop: soft nebula wash ---------- */
  const glowTex = makeGlowTexture();
  const nebulaGroup = new THREE.Group();
  const nebulas = pal.nebulas;
  for (const n of nebulas) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: n.color,
      transparent: true,
      opacity: n.opacity,
      blending: pal.nebulaBlend,
      depthWrite: false,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(...n.pos);
    sprite.scale.set(n.scale, n.scale, 1);
    sprite.renderOrder = -10;
    nebulaGroup.add(sprite);
  }
  scene.add(nebulaGroup);

  /* ---------- Starfield ---------- */
  const starCount = 1100;
  const srand = seededRandom(0x51a7f13d);
  const sPos = new Float32Array(starCount * 3);
  const sCol = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  const sAlpha = new Float32Array(starCount);
  const starPalette = pal.stars.map((hex) => new THREE.Color(hex));
  for (let i = 0; i < starCount; i++) {
    const theta = srand() * TAU;
    const phi = Math.acos(2 * srand() - 1);
    const r = 110 + Math.pow(srand(), 0.7) * 250;
    sPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    sPos[i * 3 + 1] = Math.cos(phi) * r * 0.72;
    sPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r - 40;
    const col = starPalette[Math.floor(srand() * starPalette.length)];
    sCol[i * 3] = col.r;
    sCol[i * 3 + 1] = col.g;
    sCol[i * 3 + 2] = col.b;
    sSize[i] = pal.starSizeBase + Math.pow(srand(), 3) * pal.starSizeVar;
    sAlpha[i] = pal.starAlphaBase + srand() * pal.starAlphaVar;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(sCol, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  starGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sAlpha, 1));
  const starMat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uScale: { value: 1 },
      uTime: { value: 0 },
      uReveal: { value: 0.3 },
      uCoreColor: { value: new THREE.Vector3(...pal.coreColor) },
      uCoreStrength: { value: pal.coreStrength },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: pal.pointBlend,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = -5;
  scene.add(stars);

  /* ---------- Century rings and labels (visible in the wide view) ---------- */
  const ringsGroup = new THREE.Group();
  const centuryCounts = new Map<number, number>();
  for (const p of people) {
    if (!p.by) continue;
    const c = Math.floor(p.by / 100) * 100;
    centuryCounts.set(c, (centuryCounts.get(c) || 0) + 1);
  }
  for (const [century, count] of [...centuryCounts.entries()].sort((a, b) => a[0] - b[0])) {
    const cx = xForYear(century + 50);
    const pts: number[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      pts.push(cx, Math.sin(a) * 11.5, Math.cos(a) * 11.5);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(pal.ringColour),
      transparent: true,
      opacity: pal.ringOpacity(century),
      depthWrite: false,
      blending: pal.ringBlend,
    });
    ringsGroup.add(new THREE.LineLoop(geo, mat));
    const sprite = makeLabelSprite(
      `${century}s`,
      `${count.toLocaleString('en-GB')} born`,
      pal.label,
      pal.labelOpacity,
      pal.labelPalette,
    );
    sprite.position.set(cx, 14.6, -2.8);
    ringsGroup.add(sprite);
  }
  scene.add(ringsGroup);

  /* ---------- The lives ---------- */
  const count = people.length;
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const baseSizes = new Float32Array(count);
  const targetAlpha = new Float32Array(count);
  const currentAlpha = new Float32Array(count);
  const targetSize = new Float32Array(count);
  const currentSize = new Float32Array(count);
  const branchColours: Record<string, THREE.Color> = {};
  for (const b of Object.values(branchById) as Branch[]) branchColours[b.id] = new THREE.Color(b.colour);
  const inkLerp = new THREE.Color('#333849');
  const connectedLookup = new Uint8Array(count);
  const directLookup = new Uint8Array(count);

  for (const p of people) {
    const i = p.id;
    const [px, py, pz] = posOf(p);
    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;
    const c = (branchColours[p.branch] || branchColours.archive).clone();
    if (pal.branchLerp > 0) c.lerp(inkLerp, pal.branchLerp);
    c.convertLinearToSRGB();
    colours[i * 3] = c.r;
    colours[i * 3 + 1] = c.g;
    colours[i * 3 + 2] = c.b;
    const connected = isConnected(p);
    connectedLookup[i] = connected ? 1 : 0;
    directLookup[i] = p.direct ? 1 : 0;
    let base;
    if (connected) {
      base = 8.0 + Math.min(6, connectionCount(p)) * 0.28;
      if (p.direct) base += 2.0;
    } else {
      base = p.direct ? 7.4 : 5.6;
    }
    baseSizes[i] = base;
    sizes[i] = base;
    currentSize[i] = base;
    targetSize[i] = base;
  }

  const pointGeo = new THREE.BufferGeometry();
  pointGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  pointGeo.setAttribute('aColor', new THREE.BufferAttribute(colours, 3));
  pointGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  pointGeo.setAttribute('aAlpha', new THREE.BufferAttribute(currentAlpha, 1));
  const pointMat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uScale: { value: 1 },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uCoreColor: { value: new THREE.Vector3(...pal.coreColor) },
      uCoreStrength: { value: pal.coreStrength },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: pal.pointBlend,
  });
  const points = new THREE.Points(pointGeo, pointMat);
  points.frustumCulled = false;
  points.renderOrder = 1;
  scene.add(points);

  /* ---------- Documented links ---------- */
  const edgePositions = new Float32Array(allEdges.length * 6);
  const edgeColours = new Float32Array(allEdges.length * 6);
  const edgeWarm = new THREE.Color(pal.edgeColour);
  allEdges.forEach((edge: Edge, i: number) => {
    const a = peopleById.get(edge.s);
    const b = peopleById.get(edge.t);
    if (!a || !b) return;
    edgePositions.set(posOf(a), i * 6);
    edgePositions.set(posOf(b), i * 6 + 3);
  });
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
  edgeGeo.setAttribute('color', new THREE.BufferAttribute(edgeColours, 3));
  const edgeMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: pal.edgeOpacity,
    depthWrite: false,
    blending: pal.edgeBlend,
  });
  const baseLines = new THREE.LineSegments(edgeGeo, edgeMat);
  baseLines.frustumCulled = false;
  baseLines.renderOrder = 0;
  scene.add(baseLines);

  const highlightPositions = new Float32Array(allEdges.length * 6);
  const highlightGeo = new THREE.BufferGeometry();
  highlightGeo.setAttribute('position', new THREE.BufferAttribute(highlightPositions, 3));
  highlightGeo.setDrawRange(0, 0);
  const highlightMat = new THREE.LineBasicMaterial({
    color: new THREE.Color(pal.highlightColour),
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    blending: pal.highlightBlend,
  });
  const highlightLines = new THREE.LineSegments(highlightGeo, highlightMat);
  highlightLines.frustumCulled = false;
  highlightLines.renderOrder = 2;
  scene.add(highlightLines);

  /* ---------- Selection ring ---------- */
  const ringTex = makeRingTexture(pal.ringStroke);
  const ringMat = new THREE.SpriteMaterial({
    map: ringTex,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    depthTest: false,
    blending: LIGHT ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const ring = new THREE.Sprite(ringMat);
  ring.visible = false;
  ring.renderOrder = 5;
  scene.add(ring);

  /* ---------- State and appearance ---------- */
  let state: ConstellationState = { branch: 'all', era: 'all', year: null, selectedId: null };
  let focusRelatives: ReturnType<typeof relativesOf> | null = null;
  let appearanceDirty = true;
  const started = performance.now();
  let flight: Flight | null = null;
  let hoveredId: number | null = null;
  let pointerDown: PointerDown | null = null;
  let userInteracted = false;
  let disposed = false;
  let rafId = 0;
  let lastFrame = performance.now();
  const pointer = { x: 0, y: 0, inside: false };
  const projectVec = new THREE.Vector3();

  const isFiltering = (): boolean => state.branch !== 'all' || state.year != null || (state.era !== '' && state.era !== 'all');

  function matchesFilter(p: Person): boolean {
    if (state.branch !== 'all' && p.branch !== state.branch) return false;
    if (state.year != null) return aliveInYear(p, state.year);
    if (state.era && state.era !== 'all') return aliveInEra(p, state.era);
    return true;
  }

  function computeTargets() {
    const selectedId = state.selectedId;
    const focus = focusRelatives?.focusIds || null;
    const filtering = isFiltering();
    for (const p of people) {
      const i = p.id;
      const connected = connectedLookup[i] === 1;
      const baseAlpha = connected ? 1 : 0.64;
      let visibility = 1;
      let sizeMult = 1;
      if (selectedId != null) {
        if (i === selectedId) {
          visibility = connected ? 1.75 : 2.25;
          sizeMult = 1.95;
        } else if (focus && focus.has(i)) {
          visibility = 0.97;
          sizeMult = 1.36;
        } else {
          visibility = connected ? 0.045 : 0.018;
          sizeMult = 0.82;
        }
      } else if (filtering) {
        if (matchesFilter(p)) {
          visibility = 1;
          sizeMult = 1.08;
        } else {
          visibility = connected ? 0.045 : 0.022;
          sizeMult = 0.78;
        }
      } else if (ambient) {
        visibility = 1;
        sizeMult = 1;
      }
      targetAlpha[i] = baseAlpha * visibility;
      targetSize[i] = baseSizes[i] * sizeMult;
    }

    // Base edges: hide the full web when a person is selected; show only the
    // illuminated documented links instead.
    for (let e = 0; e < allEdges.length; e++) {
      const edge = allEdges[e];
      const pa = peopleById.get(edge.s);
      const pb = peopleById.get(edge.t);
      let active = 1;
      if (selectedId != null) active = 0;
      else if (filtering) active = pa && pb && matchesFilter(pa) && matchesFilter(pb) ? 1 : 0.08;
      // Parent-child edges carry the same warm thread, with a slight dim for archive-only links.
      const g = active * 0.95;
      for (let v = 0; v < 2; v++) {
        edgeColours[(e * 2 + v) * 3] = edgeWarm.r * g;
        edgeColours[(e * 2 + v) * 3 + 1] = edgeWarm.g * g;
        edgeColours[(e * 2 + v) * 3 + 2] = edgeWarm.b * g;
      }
    }
    edgeGeo.attributes.color.needsUpdate = true;

    // Highlight lines for the selected person's documented family.
    // Write the six floats (two xyz points) for each edge straight into the
    // buffer; pushing the position arrays themselves would nest them and
    // turn the vertex data into NaN.
    highlightPositions.fill(0);
    let highlightFloats = 0;
    if (selectedId != null && focusRelatives) {
      for (const edge of focusRelatives.highlightEdges) {
        const a = peopleById.get(edge.s);
        const b = peopleById.get(edge.t);
        if (!a || !b) continue;
        const pa = posOf(a);
        const pb = posOf(b);
        highlightPositions[highlightFloats++] = pa[0];
        highlightPositions[highlightFloats++] = pa[1];
        highlightPositions[highlightFloats++] = pa[2];
        highlightPositions[highlightFloats++] = pb[0];
        highlightPositions[highlightFloats++] = pb[1];
        highlightPositions[highlightFloats++] = pb[2];
      }
    }
    highlightGeo.attributes.position.needsUpdate = true;
    highlightGeo.setDrawRange(0, highlightFloats / 3);
    highlightMat.opacity = selectedId != null && highlightFloats ? 0.86 : 0;

    if (selectedId != null) {
      const p = peopleById.get(selectedId);
      if (p) {
        const [x, y, z] = posOf(p);
        ring.position.set(x, y, z);
        ring.visible = true;
      }
    } else {
      ring.visible = false;
    }
    appearanceDirty = true;
  }

  function update(nextState: Partial<ConstellationState>): void {
    const selectionChanged = nextState.selectedId !== state.selectedId;
    state = { ...state, ...nextState };
    if (selectionChanged) {
      focusRelatives = state.selectedId != null ? relativesOf(state.selectedId) : null;
    }
    computeTargets();
  }

  /* ---------- Camera ---------- */
  function overviewSettings(): OverviewSettings {
    const aspect = width / height;
    const mobile = aspect < 0.82;
    // Small uploaded trees sit close together in world space. Frame their own
    // bounds so a handful of lives still reads as a constellation, not pinpricks
    // at the edge of a fixed wide view.
    if (people.length > 0 && people.length <= 40) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const p of people) {
        const [x, y, z] = p.pos || [0, 0, 0];
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
      const halfW = (maxX - minX) / 2;
      const halfH = (maxY - minY) / 2;
      const halfZ = (maxZ - minZ) / 2;
      const tan = Math.tan((FOV * Math.PI) / 360);
      const dW = (halfW + 13) / (tan * aspect * (mobile ? 0.8 : 0.84));
      const dH = (halfH + 11) / (tan * 0.84);
      const distance = clamp(Math.max(dW, dH, halfZ * 0.5 + 26), 24, 300);
      const target = new THREE.Vector3((minX + maxX) / 2 + (mobile ? 2 : 5), (minY + maxY) / 2, (minZ + maxZ) / 2);
      const dir = new THREE.Vector3(mobile ? 0.07 : 0.08, 0.24, 1).normalize();
      return { target, position: target.clone().addScaledVector(dir, distance), distance };
    }
    const fitWidth = mobile ? 96 : 126;
    const dW = fitWidth / (2 * Math.tan((FOV * Math.PI) / 360) * aspect * 0.88);
    const dH = 102 / (2 * Math.tan((FOV * Math.PI) / 360) * 0.84);
    const distance = clamp(mobile ? dW : Math.max(dW, dH), 135, 300);
    // Desktop: nudge the field left so the layers panel does not sit on the brightest arm.
    const target = mobile ? new THREE.Vector3(13, 0.5, 0) : new THREE.Vector3(9, 0.5, 0);
    const dir = new THREE.Vector3(mobile ? 0.07 : 0.08, 0.24, 1).normalize();
    return { target, position: target.clone().addScaledVector(dir, distance), distance };
  }

  function setOverviewInstant() {
    const o = overviewSettings();
    controls.target.copy(o.target);
    camera.position.copy(o.position);
    controls.update();
  }

  function flyTo(position: readonly number[], distance: number, duration = 1150): void {
    const target = new THREE.Vector3(position[0], position[1], position[2]);
    const currentDir = camera.position.clone().sub(controls.target);
    if (currentDir.lengthSq() < 0.01) currentDir.set(0.08, 0.24, 1);
    currentDir.normalize();
    // Keep a pleasant three-quarter perspective for close-ups.
    if (currentDir.y < 0.1) currentDir.y = 0.16;
    currentDir.normalize();
    const endPos = target.clone().addScaledVector(currentDir, distance);
    flight = {
      start: performance.now(),
      duration: reducedMotion ? 150 : duration,
      fromTarget: controls.target.clone(),
      toTarget: target,
      fromPos: camera.position.clone(),
      toPos: endPos,
    };
    controls.autoRotate = false;
    controls.enabled = false;
  }

  function focusPerson(id: number): void {
    const p = peopleById.get(id);
    if (!p || ambient) return;
    controls.autoRotate = false;
    const aspect = width / height;
    const distance = aspect < 0.82 ? 37 : clamp(27 + Math.min(12, (p.pos ? Math.hypot(p.pos[1], p.pos[2]) : 0) * 0.18), 25, 44);
    flyTo(posOf(p), distance, 1200);
  }

  function overview(instant = false): void {
    if (ambient) return;
    controls.autoRotate = false;
    if (instant) {
      flight = null;
      controls.enabled = true;
      setOverviewInstant();
      return;
    }
    const o = overviewSettings();
    flyTo(o.target.toArray(), o.distance, 1100);
  }

  /* ---------- Picking ---------- */
  function pickAt(x: number, y: number, threshold = 14): HoverHit | null {
    let best: HoverHit | null = null;
    let bestScore = Infinity;
    for (const p of people) {
      const [px, py, pz] = posOf(p);
      projectVec.set(px, py, pz).project(camera);
      if (projectVec.z < -1 || projectVec.z > 1) continue;
      const sx = (projectVec.x * 0.5 + 0.5) * width;
      const sy = (-projectVec.y * 0.5 + 0.5) * height;
      const dx = sx - x;
      const dy = sy - y;
      const d = Math.hypot(dx, dy);
      const limit = threshold + (connectedLookup[p.id] ? 5 : 0);
      if (d > limit) continue;
      let score = d;
      if (connectedLookup[p.id]) score -= 2.4;
      if (directLookup[p.id]) score -= 0.8;
      // When a filter is active, prefer visible lives over dimmed ones.
      if (state.selectedId == null && isFiltering() && !matchesFilter(p)) score += 9;
      if (state.selectedId != null && state.selectedId !== p.id && !focusRelatives?.focusIds.has(p.id)) score += 8;
      if (score < bestScore) {
        bestScore = score;
        best = { id: p.id, sx, sy };
      }
    }
    return best;
  }

  function emitHover(hit: HoverHit | null): void {
    const id = hit ? hit.id : null;
    if (id === hoveredId) return;
    hoveredId = id;
    renderer.domElement.style.cursor = id != null ? 'pointer' : 'grab';
    if (onHover) onHover(hit ? { id: hit.id, x: clamp(hit.sx, 140, Math.max(141, width - 140)), y: hit.sy } : null);
  }

  function localPoint(e: PointerEvent): { x: number; y: number } {
    const rect = renderer.domElement.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  const onPointerDown = (e: PointerEvent): void => {
    if (ambient) return;
    const pt = localPoint(e);
    pointerDown = { x: pt.x, y: pt.y, t: performance.now(), id: e.pointerId };
    userInteracted = true;
    controls.autoRotate = false;
  };
  const onPointerMove = (e: PointerEvent): void => {
    if (ambient) return;
    const pt = localPoint(e);
    pointer.x = pt.x;
    pointer.y = pt.y;
    pointer.inside = true;
    if (e.pointerType === 'touch' || e.buttons > 0) {
      emitHover(null);
      return;
    }
    emitHover(pickAt(pt.x, pt.y, 14));
  };
  const onPointerUp = (e: PointerEvent): void => {
    if (ambient) return;
    const pt = localPoint(e);
    const down = pointerDown;
    pointerDown = null;
    if (!down || down.id !== e.pointerId) return;
    const moved = Math.hypot(pt.x - down.x, pt.y - down.y);
    const dt = performance.now() - down.t;
    if (moved > 7 || dt > 650) return;
    const hit = pickAt(pt.x, pt.y, e.pointerType === 'touch' ? 24 : 14);
    if (hit) {
      if (onPick) onPick(hit.id);
      if (e.pointerType === 'touch') emitHover(null);
    }
  };
  const onPointerLeave = (): void => {
    pointer.inside = false;
    if (!ambient) emitHover(null);
  };
  const onWheel = (): void => {
    userInteracted = true;
    controls.autoRotate = false;
  };
  const onControlsStart = (): void => {
    userInteracted = true;
    controls.autoRotate = false;
  };

  if (!ambient) {
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });
    controls.addEventListener('start', onControlsStart);
  }

  /* ---------- Resize ---------- */
  let resizeObserver: ResizeObserver | undefined;
  function resize(): void {
    const rect = container.getBoundingClientRect();
    const nw = Math.max(1, Math.round(rect.width));
    const nh = Math.max(1, Math.round(rect.height));
    const first = width === 1 && height === 1;
    width = nw;
    height = nh;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const scale = pixelRatio * (height / 900) * 0.95;
    pointMat.uniforms.uScale.value = scale;
    starMat.uniforms.uScale.value = scale;
    if (first && !ambient) {
      setOverviewInstant();
    }
  }
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
  }
  window.addEventListener('resize', resize);

  if (ambient) {
    const o = overviewSettings();
    controls.target.copy(o.target);
    camera.position.copy(o.position);
    controls.autoRotate = !reducedMotion;
    controls.enabled = false;
  } else {
    resize();
    setOverviewInstant();
  }
  resize();
  if (ambient) setOverviewInstant();
  if (!ambient) {
    // After the first resize, set the real overview once more.
    setOverviewInstant();
  }

  /* ---------- Render loop ---------- */
  function animate(now: number): void {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    const elapsed = (now - started) / 1000;

    const revealDuration = ambient ? 3000 : 2000;
    const reveal = reducedMotion ? 1 : easeOut(clamp((now - started) / revealDuration, 0, 1));
    pointMat.uniforms.uReveal.value = reveal;
    starMat.uniforms.uReveal.value = 0.35 + reveal * 0.65;
    pointMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
    starMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed * 0.45;

    if (flight) {
      const t = clamp((now - flight.start) / flight.duration, 0, 1);
      const e = easeInOut(t);
      controls.target.lerpVectors(flight.fromTarget, flight.toTarget, e);
      camera.position.lerpVectors(flight.fromPos, flight.toPos, e);
      camera.lookAt(controls.target);
      if (t >= 1) {
        flight = null;
        controls.enabled = !ambient;
        controls.update();
      }
    } else {
      if (ambient && !reducedMotion) {
        // Gentle drift around the overview target.
        const o = overviewSettings();
        const angle = elapsed * 0.045;
        const base = o.position.clone().sub(o.target);
        base.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(angle) * 0.16);
        camera.position.copy(o.target).add(base);
        camera.lookAt(o.target);
      } else {
        controls.update();
      }
    }

    // Smoothly blend selection/filter changes so the scene breathes rather than snaps.
    if (appearanceDirty) {
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 7.5);
      let stillMoving = false;
      const alphaAttr = pointGeo.attributes.aAlpha;
      const sizeAttr = pointGeo.attributes.aSize;
      for (let i = 0; i < count; i++) {
        const da = targetAlpha[i] - currentAlpha[i];
        const ds = targetSize[i] - currentSize[i];
        if (Math.abs(da) > 0.0015) {
          currentAlpha[i] += da * k;
          stillMoving = true;
        } else currentAlpha[i] = targetAlpha[i];
        if (Math.abs(ds) > 0.01) {
          currentSize[i] += ds * k;
          stillMoving = true;
        } else currentSize[i] = targetSize[i];
        sizes[i] = currentSize[i];
      }
      alphaAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      if (!stillMoving) appearanceDirty = false;
    }

    if (ring.visible) {
      const pulse = reducedMotion ? 0 : Math.sin(now * 0.0032) * 0.09;
      const cameraDistance = camera.position.distanceTo(ring.position);
      const scale = clamp(cameraDistance * 0.022, 1.5, 7.5) * (1 + pulse);
      ring.scale.set(scale, scale, 1);
      ringMat.opacity = 0.82 + pulse * 0.8;
    }

    if (!ambient) {
      const camDist = camera.position.distanceTo(controls.target);
      ringsGroup.visible = camDist > 86 && state.selectedId == null;
    } else {
      // The opening sky stays pure: no century scaffolding behind the headline.
      ringsGroup.visible = false;
    }
    if (ringsGroup.visible) {
      for (const child of ringsGroup.children) {
        const sprite = child as THREE.Sprite;
        if (sprite.isSprite) sprite.material.opacity = 0.82;
      }
    }

    stars.rotation.y += reducedMotion ? 0 : dt * 0.0035;
    renderer.render(scene, camera);
  }

  computeTargets();
  rafId = requestAnimationFrame(animate);

  const api: ConstellationEngine = {
    update,
    focusPerson,
    overview,
    getState: () => state,
    isUserInteracting: () => userInteracted,
    debug(): ConstellationDebug {
      return {
        render: { ...renderer.info.render },
        targetAlpha: Array.from(targetAlpha.slice(0, 8)),
        liveAlpha: Array.from(pointGeo.attributes.aAlpha.array.slice(0, 8)),
        liveSize: Array.from(pointGeo.attributes.aSize.array.slice(0, 8)),
        currentSize: Array.from(currentSize.slice(0, 8)),
        uReveal: pointMat.uniforms.uReveal.value,
        uScale: pointMat.uniforms.uScale.value,
        cameraDistance: camera.position.distanceTo(controls.target),
        pointsVisible: points.visible,
        appearanceDirty,
        drawRange: pointGeo.drawRange,
        programs: renderer.info.programs?.length,
      };
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', resize);
      if (!ambient) {
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointercancel', onPointerUp);
        renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
        renderer.domElement.removeEventListener('wheel', onWheel);
        controls.removeEventListener('start', onControlsStart);
      }
      controls.dispose();
      scene.traverse((obj) => {
        const renderable = obj as THREE.Mesh;
        if (renderable.geometry) renderable.geometry.dispose();
        if (renderable.material) {
          const mats = Array.isArray(renderable.material) ? renderable.material : [renderable.material];
          for (const mat of mats) {
            const textured = mat as THREE.Material & { map?: THREE.Texture | null };
            if (textured.map) textured.map.dispose();
            mat.dispose();
          }
        }
      });
      ringTex.dispose();
      glowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    },
  };
  return api;
}
