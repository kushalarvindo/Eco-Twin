import { createContext, useContext } from "react";
import * as THREE from "three";

export const CampusTextureContext = createContext<CampusTextureSet | null>(
  null,
);
export const useCampusTextures = () => useContext(CampusTextureContext);

function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  return [c, c.getContext("2d")!];
}

function toTexture(
  canvas: HTMLCanvasElement,
  {
    srgb = true,
    repeatX = 1,
    repeatY = 1,
    anisotropy = 8,
  }: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
  } = {},
) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface CampusTextureSet {
  stuccoMap: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  terracottaMap: THREE.CanvasTexture;
  terracottaBump: THREE.CanvasTexture;
  paverMap: THREE.CanvasTexture;
  paverBump: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  roofMap: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  windowMap: THREE.CanvasTexture;
  windowRoughness: THREE.CanvasTexture;
  windowBump: THREE.CanvasTexture;
  solarMap: THREE.CanvasTexture;
  graniteMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createCampusTextureSet(maxAnisotropy = 8): CampusTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const rng = createRng(196308); // 1963 RVCE founding year seed

  // 1. Troweled institutional stucco + architectural control grooves (WorldUV units -> tile every 1.4 units)
  const [stuccoC, sCtx] = makeCanvas(512);
  const [stuccoBC, sbCtx] = makeCanvas(512);
  sCtx.fillStyle = "#f2f0ea";
  sCtx.fillRect(0, 0, 512, 512);
  sbCtx.fillStyle = "#888888";
  sbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = rng() * 512,
      y = rng() * 512,
      r = 1 + rng() * 3.5;
    const shade = 228 + Math.floor(rng() * 26);
    sCtx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
    sCtx.fillRect(x, y, r, r);
    const bShade = 112 + Math.floor(rng() * 44);
    sbCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    sbCtx.fillRect(x, y, r, r);
  }
  sCtx.strokeStyle = "rgba(130, 126, 114, 0.22)";
  sbCtx.strokeStyle = "rgba(55, 55, 55, 0.7)";
  sCtx.lineWidth = 2;
  sbCtx.lineWidth = 3;
  for (let y = 128; y <= 512; y += 128) {
    sCtx.beginPath();
    sCtx.moveTo(0, y);
    sCtx.lineTo(512, y);
    sCtx.stroke();
    sbCtx.beginPath();
    sbCtx.moveTo(0, y);
    sbCtx.lineTo(512, y);
    sbCtx.stroke();
  }

  // 2. Terracotta & burnt brick cladding (EEE ground floor & hostel balcony spandrels)
  const [terraC, tCtx] = makeCanvas(512);
  const [terraBC, tbCtx] = makeCanvas(512);
  tCtx.fillStyle = "#c9bfb2";
  tCtx.fillRect(0, 0, 512, 512);
  tbCtx.fillStyle = "#484848";
  tbCtx.fillRect(0, 0, 512, 512);
  const rows = 16,
    cols = 8,
    bh = 512 / rows,
    bw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? bw * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + offset + 2,
        by = r * bh + 2;
      const tone = 0.85 + rng() * 0.28;
      const rr = Math.min(255, Math.round(154 * tone)),
        gg = Math.min(255, Math.round(70 * tone)),
        bb = Math.min(255, Math.round(52 * tone));
      tCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
      tCtx.fillRect(bx, by, bw - 4, bh - 4);
      tbCtx.fillStyle = "#d8d8d8";
      tbCtx.fillRect(bx, by, bw - 4, bh - 4);
    }
  }

  // 3. Bengaluru interlocking concrete block pavers (grey & subtle slate variation)
  const [paverC, pCtx] = makeCanvas(512);
  const [paverBC, pbCtx] = makeCanvas(512);
  pCtx.fillStyle = "#7b7f7d";
  pCtx.fillRect(0, 0, 512, 512);
  pbCtx.fillStyle = "#3c3c3c";
  pbCtx.fillRect(0, 0, 512, 512);
  const pr = 12,
    pc = 6,
    ph = 512 / pr,
    pw = 512 / pc;
  for (let r = 0; r < pr; r++) {
    const shift = r % 2 === 1 ? pw * 0.5 : 0;
    for (let c = -1; c <= pc; c++) {
      const px = c * pw + shift + 2.5,
        py = r * ph + 2.5;
      const v = Math.floor(170 + (rng() - 0.5) * 34);
      const warm = rng() > 0.82 ? 12 : 0;
      pCtx.fillStyle = `rgb(${v + warm},${v},${v - Math.floor(warm * 0.6)})`;
      pCtx.fillRect(px, py, pw - 5, ph - 5);
      pCtx.strokeStyle = "rgba(255,255,255,0.12)";
      pCtx.lineWidth = 1;
      pCtx.strokeRect(px + 1, py + 1, pw - 7, ph - 7);
      pbCtx.fillStyle = "#e2e2e2";
      pbCtx.fillRect(px, py, pw - 5, ph - 5);
    }
  }

  // 4. Asphalt aggregate road surface
  const [asphC, aCtx] = makeCanvas(512);
  const [asphBC, abCtx] = makeCanvas(512);
  aCtx.fillStyle = "#52575b";
  aCtx.fillRect(0, 0, 512, 512);
  abCtx.fillStyle = "#7e7e7e";
  abCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const x = rng() * 512,
      y = rng() * 512,
      sz = 1 + rng() * 2.2;
    const g = Math.floor(58 + rng() * 56);
    aCtx.fillStyle = `rgb(${g},${g + 2},${g + 4})`;
    aCtx.fillRect(x, y, sz, sz);
    const bg = Math.floor(85 + rng() * 90);
    abCtx.fillStyle = `rgb(${bg},${bg},${bg})`;
    abCtx.fillRect(x, y, sz, sz);
  }

  // 5. Segmented campus stone curbstones (alternating grey & weathered whitewash)
  const [curbC, cCtx] = makeCanvas(512);
  cCtx.fillStyle = "#b8b3a6";
  cCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) {
    cCtx.fillStyle = i % 2 === 0 ? "#dcdad1" : "#7b7f7c";
    cCtx.fillRect(i * 64, 0, 62, 512);
    cCtx.fillStyle = "rgba(35, 35, 35, 0.25)";
    cCtx.fillRect(i * 64 + 62, 0, 2, 512);
  }

  // 6. Textured Bengaluru campus grass turf
  const [grassC, gCtx] = makeCanvas(512);
  const [grassBC, gbCtx] = makeCanvas(512);
  gCtx.fillStyle = "#87a968";
  gCtx.fillRect(0, 0, 512, 512);
  gbCtx.fillStyle = "#777777";
  gbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const x = rng() * 512,
      y = rng() * 512,
      h = 2 + rng() * 4;
    const darkPatch = rng() > 0.45;
    gCtx.fillStyle = darkPatch
      ? `rgb(${95 + Math.floor(rng() * 35)},${132 + Math.floor(rng() * 40)},${68 + Math.floor(rng() * 28)})`
      : `rgb(${135 + Math.floor(rng() * 40)},${168 + Math.floor(rng() * 40)},${96 + Math.floor(rng() * 35)})`;
    gCtx.fillRect(x, y, 1.8, h);
    const bv = darkPatch ? 68 : 165;
    gbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    gbCtx.fillRect(x, y, 1.8, h);
  }

  // 7. Cool-roof concrete screed / waterproof china-mosaic squares
  const [roofC, rCtx] = makeCanvas(512);
  const [roofBC, rbCtx] = makeCanvas(512);
  rCtx.fillStyle = "#dad5c8";
  rCtx.fillRect(0, 0, 512, 512);
  rbCtx.fillStyle = "#626262";
  rbCtx.fillRect(0, 0, 512, 512);
  const tileN = 8,
    ts = 512 / tileN;
  for (let y = 0; y < tileN; y++) {
    for (let x = 0; x < tileN; x++) {
      const tone = Math.floor(216 + (rng() - 0.5) * 16);
      rCtx.fillStyle = `rgb(${tone},${tone - 3},${tone - 9})`;
      rCtx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
      rbCtx.fillStyle = "#cfcfcf";
      rbCtx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
    }
  }

  // 8. Architectural multi-pane aluminum window assembly (mullions + interior blinds + fresnel sky tint)
  const [winC, wCtx] = makeCanvas(256);
  const [winRC, wrCtx] = makeCanvas(256);
  const [winBC, wbCtx] = makeCanvas(256);
  // Dark anodized aluminum perimeter frame
  wCtx.fillStyle = "#20282e";
  wCtx.fillRect(0, 0, 256, 256);
  wrCtx.fillStyle = "#888888"; // medium rough metallic frame
  wrCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = "#e0e0e0";
  wbCtx.fillRect(0, 0, 256, 256);

  // Two vertical glass panes separated by center mullion + horizontal transom bar
  const paneGrad = wCtx.createLinearGradient(0, 14, 0, 242);
  paneGrad.addColorStop(0, "#508aa6");
  paneGrad.addColorStop(0.45, "#264e63");
  paneGrad.addColorStop(0.65, "#193647");
  paneGrad.addColorStop(1, "#325866");
  for (const px of [14, 134]) {
    wCtx.fillStyle = paneGrad;
    wCtx.fillRect(px, 14, 108, 228);
    wrCtx.fillStyle = "#181818"; // glossy reflective glass
    wrCtx.fillRect(px, 14, 108, 228);
    wbCtx.fillStyle = "#484848"; // recessed pane
    wbCtx.fillRect(px, 14, 108, 228);
    // Subtle venetian blind horizontal hints in upper portion
    wCtx.fillStyle = "rgba(210, 224, 232, 0.14)";
    for (let by = 24; by < 118; by += 14) {
      wCtx.fillRect(px + 4, by, 100, 4);
    }
  }
  // Center horizontal sliding track bar
  wCtx.fillStyle = "#2b353c";
  wCtx.fillRect(10, 152, 236, 10);
  wrCtx.fillStyle = "#7a7a7a";
  wrCtx.fillRect(10, 152, 236, 10);
  wbCtx.fillStyle = "#c8c8c8";
  wbCtx.fillRect(10, 152, 236, 10);

  // 9. Crystalline Solar PV cell grid
  const [solC, solCtx] = makeCanvas(256);
  solCtx.fillStyle = "#d3dce4";
  solCtx.fillRect(0, 0, 256, 256);
  solCtx.fillStyle = "#163558";
  solCtx.fillRect(6, 6, 244, 244);
  for (let cy = 0; cy < 6; cy++) {
    for (let cx = 0; cx < 4; cx++) {
      solCtx.fillStyle = (cx + cy) % 2 === 0 ? "#1b426b" : "#183b60";
      solCtx.fillRect(10 + cx * 59, 10 + cy * 40, 56, 37);
      solCtx.fillStyle = "rgba(210, 230, 248, 0.32)";
      solCtx.fillRect(10 + cx * 59 + 27, 10 + cy * 40, 2, 37);
    }
  }

  // 10. Flamed Sadarahalli grey granite plinth texture
  const [granC, grCtx] = makeCanvas(256);
  grCtx.fillStyle = "#7c7e76";
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const x = rng() * 256,
      y = rng() * 256,
      r = 1 + rng() * 2.5;
    const v = rng() > 0.5 ? 165 : 88;
    grCtx.fillStyle = `rgba(${v},${v},${v - 4},0.45)`;
    grCtx.fillRect(x, y, r, r);
  }

  const stuccoMap = toTexture(stuccoC, { repeatX: 0.7, repeatY: 0.7, anisotropy: aniso });
  const stuccoBump = toTexture(stuccoBC, { srgb: false, repeatX: 0.7, repeatY: 0.7, anisotropy: aniso });
  const terracottaMap = toTexture(terraC, { repeatX: 1.4, repeatY: 1.4, anisotropy: aniso });
  const terracottaBump = toTexture(terraBC, { srgb: false, repeatX: 1.4, repeatY: 1.4, anisotropy: aniso });
  const paverMap = toTexture(paverC, { repeatX: 1, repeatY: 1, anisotropy: aniso });
  const paverBump = toTexture(paverBC, { srgb: false, repeatX: 1, repeatY: 1, anisotropy: aniso });
  const asphaltMap = toTexture(asphC, { repeatX: 1, repeatY: 1, anisotropy: aniso });
  const asphaltBump = toTexture(asphBC, { srgb: false, repeatX: 1, repeatY: 1, anisotropy: aniso });
  const curbMap = toTexture(curbC, { repeatX: 1, repeatY: 1, anisotropy: aniso });
  const grassMap = toTexture(grassC, { repeatX: 1, repeatY: 1, anisotropy: aniso });
  const grassBump = toTexture(grassBC, { srgb: false, repeatX: 1, repeatY: 1, anisotropy: aniso });
  const roofMap = toTexture(roofC, { repeatX: 0.9, repeatY: 0.9, anisotropy: aniso });
  const roofBump = toTexture(roofBC, { srgb: false, repeatX: 0.9, repeatY: 0.9, anisotropy: aniso });
  const windowMap = toTexture(winC, { repeatX: 1, repeatY: 1, anisotropy: aniso });
  const windowRoughness = toTexture(winRC, { srgb: false, repeatX: 1, repeatY: 1, anisotropy: aniso });
  const windowBump = toTexture(winBC, { srgb: false, repeatX: 1, repeatY: 1, anisotropy: aniso });
  const solarMap = toTexture(solC, { repeatX: 1, repeatY: 1, anisotropy: aniso });
  const graniteMap = toTexture(granC, { repeatX: 1.2, repeatY: 1.2, anisotropy: aniso });

  const all = [
    stuccoMap,
    stuccoBump,
    terracottaMap,
    terracottaBump,
    paverMap,
    paverBump,
    asphaltMap,
    asphaltBump,
    curbMap,
    grassMap,
    grassBump,
    roofMap,
    roofBump,
    windowMap,
    windowRoughness,
    windowBump,
    solarMap,
    graniteMap,
  ];

  return {
    stuccoMap,
    stuccoBump,
    terracottaMap,
    terracottaBump,
    paverMap,
    paverBump,
    asphaltMap,
    asphaltBump,
    curbMap,
    grassMap,
    grassBump,
    roofMap,
    roofBump,
    windowMap,
    windowRoughness,
    windowBump,
    solarMap,
    graniteMap,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}

export function createCampusEnvironment(
  gl: THREE.WebGLRenderer,
  dark: boolean,
): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  if (dark) {
    grad.addColorStop(0, "#315370");
    grad.addColorStop(0.46, "#86a7b3");
    grad.addColorStop(0.51, "#4e6d4d");
    grad.addColorStop(1, "#37443a");
  } else {
    grad.addColorStop(0, "#5c9ed6");
    grad.addColorStop(0.42, "#cfe4f2");
    grad.addColorStop(0.5, "#f0efe6");
    grad.addColorStop(0.54, "#5d824b");
    grad.addColorStop(1, "#6f7769");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Bright sun glint highlight for metallic and glass specular reflections
  const sun = ctx.createRadialGradient(86, 34, 1, 86, 34, 24);
  sun.addColorStop(0, dark ? "rgba(255,245,220,0.85)" : "rgba(255,253,240,1)");
  sun.addColorStop(1, "rgba(255,250,235,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(60, 10, 52, 52);

  // Soft treeline horizon band for realistic glass lower reflections
  ctx.fillStyle = dark ? "rgba(44, 68, 42, 0.85)" : "rgba(74, 110, 62, 0.85)";
  const rng = createRng(404);
  for (let x = 0; x < 256; x += 6) {
    const h = 4 + rng() * 9;
    ctx.beginPath();
    ctx.arc(x, 65, h, Math.PI, 0);
    ctx.fill();
  }

  const equirect = new THREE.CanvasTexture(c);
  equirect.colorSpace = THREE.SRGBColorSpace;
  equirect.mapping = THREE.EquirectangularReflectionMapping;

  const pmrem = new THREE.PMREMGenerator(gl);
  pmrem.compileEquirectangularShader();
  const envTarget = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return envTarget.texture;
}

export function applyWorldPlanarUVs(
  geom: THREE.BufferGeometry,
  tileUnits: number,
) {
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / tileUnits, pos.getZ(i) / tileUnits);
  }
  uv.needsUpdate = true;
}

export function applyShapeWorldUVs(
  geom: THREE.BufferGeometry,
  tileUnits: number,
) {
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / tileUnits, pos.getY(i) / tileUnits);
  }
  uv.needsUpdate = true;
}

export function createSignTexture(
  title: string,
  subtitle = "",
  bg = "#1f2e24",
  fg = "#f3f5ef",
  accent = "#b89f54",
) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 34px sans-serif";
  ctx.fillText(title, 256, subtitle ? 48 : 64, 468);
  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.font = "600 22px sans-serif";
    ctx.fillText(subtitle, 256, 88, 468);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
