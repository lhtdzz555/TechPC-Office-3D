import * as THREE from 'three';

export interface OfficeMaterialLibrary {
  baseSlab: THREE.MeshStandardMaterial;
  plinthDark: THREE.MeshStandardMaterial;
  marbleCream: THREE.MeshStandardMaterial;
  slateDark: THREE.MeshStandardMaterial;
  woodWalnut: THREE.MeshStandardMaterial;
  woodOak: THREE.MeshStandardMaterial;
  esdLight: THREE.MeshStandardMaterial;
  warehouseFloor: THREE.MeshStandardMaterial;
  wallWhite: THREE.MeshStandardMaterial;
  wallTrimDark: THREE.MeshStandardMaterial;
  glassMullionBlack: THREE.MeshStandardMaterial;
  glassPanel: THREE.MeshPhysicalMaterial;
  brassMetal: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  warehouseBlue: THREE.MeshStandardMaterial;
  leatherDark: THREE.MeshStandardMaterial;
  cognacLeather: THREE.MeshStandardMaterial;
  fabricBeige: THREE.MeshStandardMaterial;
  ledBlue: THREE.MeshStandardMaterial;
  ledWarm: THREE.MeshStandardMaterial;
  goldEmissiveTrim: THREE.MeshStandardMaterial;
  foliageGreen: THREE.MeshStandardMaterial;
  foliageBright: THREE.MeshStandardMaterial;
  cardboardBox: THREE.MeshStandardMaterial;
  cyberScreenMat: THREE.MeshStandardMaterial;
  monitorScreenMat: THREE.MeshStandardMaterial;
  pegboardMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeMarbleTexture(
  baseHex: string,
  veinHex: string,
  seamHex: string,
  repeat: [number, number],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle soft cloud blotches
    for (let i = 0; i < 26; i++) {
      const x = (i * 97) % 512;
      const y = (i * 151) % 512;
      const grad = ctx.createRadialGradient(x, y, 8, x, y, 120);
      grad.addColorStop(0, veinHex);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);
    }

    // Diagonal marble veins
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = veinHex;
    for (let v = 0; v < 14; v++) {
      ctx.lineWidth = (v % 3) + 0.8;
      ctx.beginPath();
      let x = (v * 73) % 512;
      let y = 0;
      ctx.moveTo(x, y);
      for (let s = 1; s <= 6; s++) {
        x += (v % 2 === 0 ? 1 : -1) * (18 + ((v * s * 13) % 28));
        y = s * 86;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Tile grid seams
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = seamHex;
    ctx.lineWidth = 2;
    for (const pos of [0, 128, 256, 384]) {
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(512, pos);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWoodTexture(baseHex: string, streakHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = streakHex;
    for (let i = 0; i < 60; i++) {
      ctx.globalAlpha = 0.08 + (i % 4) * 0.04;
      ctx.lineWidth = 1 + (i % 2);
      const x = (i * 19) % 256;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 4, 85, x - 4, 170, x + 2, 256);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCyberShowcaseTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 512, 256);
    bg.addColorStop(0, '#071429');
    bg.addColorStop(0.5, '#0F2A54');
    bg.addColorStop(1, '#091B38');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    // Flowing glowing blue-cyan energy ribbons
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = i % 2 === 0 ? '#38BDF8' : '#2563EB';
      ctx.lineWidth = 4 - i * 0.5;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(0, 180 - i * 16);
      ctx.bezierCurveTo(140, 80 + i * 14, 340, 210 - i * 18, 512, 90 + i * 12);
      ctx.stroke();
    }

    // Stylized glowing PC chassis outline on right
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 3;
    ctx.strokeRect(330, 48, 120, 160);
    ctx.strokeStyle = '#60A5FA';
    for (const cy of [88, 128, 168]) {
      ctx.beginPath();
      ctx.arc(390, cy, 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMonitorUiTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0F1E36';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#1E3A5F';
    ctx.fillRect(8, 8, 52, 112);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(68, 12, 85, 42);
    ctx.fillStyle = '#06B6D4';
    ctx.fillRect(160, 12, 86, 42);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(68, 62, 178, 54);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(76, 102);
    ctx.lineTo(116, 86);
    ctx.lineTo(160, 94);
    ctx.lineTo(234, 72);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePegboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#94A3B8';
    for (let x = 10; x < 250; x += 14) {
      for (let y = 10; y < 120; y += 14) {
        ctx.fillRect(x, y, 3, 3);
      }
    }
    // Silhouettes of screwdrivers/pliers/calipers
    ctx.fillStyle = '#1E293B';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(24 + i * 36, 24, 8, 44);
      ctx.fillStyle = i % 2 === 0 ? '#2563EB' : '#DC2626';
      ctx.fillRect(22 + i * 36, 20, 12, 16);
      ctx.fillStyle = '#1E293B';
    }
    ctx.fillRect(30, 82, 190, 26);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createOfficeMaterialLibrary(): OfficeMaterialLibrary {
  const createdMats: THREE.Material[] = [];
  const createdTexs: THREE.Texture[] = [];

  const regM = <T extends THREE.Material>(m: T): T => {
    createdMats.push(m);
    return m;
  };
  const regT = <T extends THREE.Texture>(t: T): T => {
    createdTexs.push(t);
    return t;
  };

  const creamMarbleTex = regT(makeMarbleTexture('#DDD4C7', '#F6F2EB', '#B8ADA0', [6, 5]));
  const neroMarbleTex = regT(makeMarbleTexture('#262D38', '#94A3B8', '#151B24', [4, 4]));
  const walnutTex = regT(makeWoodTexture('#5D3A22', '#3B2212'));
  const oakTex = regT(makeWoodTexture('#CA9F70', '#9F7448'));
  const cyberTex = regT(makeCyberShowcaseTexture());
  const monitorTex = regT(makeMonitorUiTexture());
  const pegboardTex = regT(makePegboardTexture());

  const baseSlab = regM(
    new THREE.MeshStandardMaterial({ color: '#D6CFC4', roughness: 0.35, metalness: 0.05 }),
  );
  const plinthDark = regM(
    new THREE.MeshStandardMaterial({ color: '#111D30', roughness: 0.45, metalness: 0.25 }),
  );
  const marbleCream = regM(
    new THREE.MeshStandardMaterial({
      map: creamMarbleTex,
      roughness: 0.17,
      metalness: 0.06,
    }),
  );
  const slateDark = regM(
    new THREE.MeshStandardMaterial({
      map: neroMarbleTex,
      roughness: 0.18,
      metalness: 0.14,
    }),
  );
  const woodWalnut = regM(
    new THREE.MeshStandardMaterial({
      map: walnutTex,
      roughness: 0.36,
      metalness: 0.05,
    }),
  );
  const woodOak = regM(
    new THREE.MeshStandardMaterial({
      map: oakTex,
      roughness: 0.44,
      metalness: 0.04,
    }),
  );
  const esdLight = regM(
    new THREE.MeshStandardMaterial({ color: '#DDE5EE', roughness: 0.36, metalness: 0.08 }),
  );
  const warehouseFloor = regM(
    new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.58, metalness: 0.12 }),
  );
  const wallWhite = regM(
    new THREE.MeshStandardMaterial({ color: '#ECEFF4', roughness: 0.55, metalness: 0.04 }),
  );
  const wallTrimDark = regM(
    new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.35, metalness: 0.45 }),
  );
  const glassMullionBlack = regM(
    new THREE.MeshStandardMaterial({ color: '#1B2432', roughness: 0.26, metalness: 0.72 }),
  );
  const glassPanel = regM(
    new THREE.MeshPhysicalMaterial({
      color: '#D6F1FF',
      transparent: true,
      opacity: 0.26,
      roughness: 0.05,
      metalness: 0.08,
      reflectivity: 0.9,
      depthWrite: false,
    }),
  );
  const brassMetal = regM(
    new THREE.MeshStandardMaterial({ color: '#D4A853', roughness: 0.25, metalness: 0.84 }),
  );
  const steelDark = regM(
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.58 }),
  );
  const warehouseBlue = regM(
    new THREE.MeshStandardMaterial({ color: '#1E40AF', roughness: 0.4, metalness: 0.45 }),
  );
  const leatherDark = regM(
    new THREE.MeshStandardMaterial({ color: '#1E2430', roughness: 0.4, metalness: 0.1 }),
  );
  const cognacLeather = regM(
    new THREE.MeshStandardMaterial({ color: '#8C5832', roughness: 0.42, metalness: 0.08 }),
  );
  const fabricBeige = regM(
    new THREE.MeshStandardMaterial({ color: '#DDD1C2', roughness: 0.82, metalness: 0.02 }),
  );
  const ledBlue = regM(
    new THREE.MeshStandardMaterial({
      color: '#06B6D4',
      emissive: '#0EA5E9',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  const ledWarm = regM(
    new THREE.MeshStandardMaterial({
      color: '#FDE68A',
      emissive: '#F59E0B',
      emissiveIntensity: 1.0,
      roughness: 0.3,
    }),
  );
  const goldEmissiveTrim = regM(
    new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      emissive: '#F59E0B',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  const foliageGreen = regM(
    new THREE.MeshStandardMaterial({ color: '#2F6F3E', roughness: 0.68, metalness: 0.02 }),
  );
  const foliageBright = regM(
    new THREE.MeshStandardMaterial({ color: '#4C9A42', roughness: 0.64, metalness: 0.02 }),
  );
  const cardboardBox = regM(
    new THREE.MeshStandardMaterial({ color: '#C89E63', roughness: 0.78, metalness: 0.02 }),
  );
  const cyberScreenMat = regM(
    new THREE.MeshStandardMaterial({
      map: cyberTex,
      emissiveMap: cyberTex,
      emissive: '#FFFFFF',
      emissiveIntensity: 1.15,
      roughness: 0.15,
    }),
  );
  const monitorScreenMat = regM(
    new THREE.MeshStandardMaterial({
      map: monitorTex,
      emissiveMap: monitorTex,
      emissive: '#FFFFFF',
      emissiveIntensity: 0.85,
      roughness: 0.2,
    }),
  );
  const pegboardMat = regM(
    new THREE.MeshStandardMaterial({
      map: pegboardTex,
      roughness: 0.55,
      metalness: 0.1,
    }),
  );

  return {
    baseSlab,
    plinthDark,
    marbleCream,
    slateDark,
    woodWalnut,
    woodOak,
    esdLight,
    warehouseFloor,
    wallWhite,
    wallTrimDark,
    glassMullionBlack,
    glassPanel,
    brassMetal,
    steelDark,
    warehouseBlue,
    leatherDark,
    cognacLeather,
    fabricBeige,
    ledBlue,
    ledWarm,
    goldEmissiveTrim,
    foliageGreen,
    foliageBright,
    cardboardBox,
    cyberScreenMat,
    monitorScreenMat,
    pegboardMat,
    dispose: () => {
      for (const m of createdMats) m.dispose();
      for (const t of createdTexs) t.dispose();
    },
  };
}
