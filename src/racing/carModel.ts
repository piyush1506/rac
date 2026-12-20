import * as THREE from 'three';
import { CarId, PlowTier, getCarSpec } from './types';
import {
  createDoorLiveryTexture,
  createGrilleMeshTexture,
  createNameTagTexture,
  createNoseEmblemTexture,
  createPlowStripeTexture,
  createTireSidewallTexture,
  createWindshieldBannerTexture,
} from './textures';

export interface SupercarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  frontWheelPivots: THREE.Group[];
  wheels: THREE.Group[];
  tailLightMat: THREE.MeshStandardMaterial;
  headlightConeMats: THREE.MeshBasicMaterial[];
  nitroFlames: THREE.Mesh[];
  paintMat: THREE.MeshPhysicalMaterial;
  nameSprite: THREE.Sprite | null;
  setPaint: (hex: string) => void;
  setBraking: (active: boolean) => void;
  setHeadlightAlpha: (alpha: number) => void;
  setNitroActive: (active: boolean, t: number) => void;
  setCockpitHide: (mode: 'chase' | 'cockpit' | 'hood') => void;
  setPlow: (tier: PlowTier, angleDeg: number) => void;
  setPlowImpact: (bounce: number) => void;
  dispose: () => void;
}

export interface CarBuildShared {
  carbonTex: THREE.Texture;
  shadowTex: THREE.Texture;
  glowTex: THREE.Texture;
  headlightBeamTex?: THREE.Texture;
}

// Module-level cached procedural decal textures shared across spawned cars
let _grilleTex: THREE.CanvasTexture | null = null;
let _bannerTex: THREE.CanvasTexture | null = null;
let _liveryTex: THREE.CanvasTexture | null = null;
let _tireSideTex: THREE.CanvasTexture | null = null;
let _emblemTex: THREE.CanvasTexture | null = null;
let _plowStripeTex: THREE.CanvasTexture | null = null;

function getSharedDecals() {
  if (!_grilleTex) _grilleTex = createGrilleMeshTexture();
  if (!_bannerTex) _bannerTex = createWindshieldBannerTexture('13');
  if (!_liveryTex) _liveryTex = createDoorLiveryTexture('13');
  if (!_tireSideTex) _tireSideTex = createTireSidewallTexture();
  if (!_emblemTex) _emblemTex = createNoseEmblemTexture();
  if (!_plowStripeTex) _plowStripeTex = createPlowStripeTexture();
  return {
    grilleTex: _grilleTex,
    bannerTex: _bannerTex,
    liveryTex: _liveryTex,
    tireSideTex: _tireSideTex,
    emblemTex: _emblemTex,
    plowStripeTex: _plowStripeTex,
  };
}

/**
 * Helper: extrude a 2D side profile (sx = world +Z forward, sy = world +Y up)
 * centered symmetrically on world X = 0 without shifting (Y, Z).
 */
function extrudeSideProfile(
  shape: THREE.Shape,
  width: number,
  bevelThickness = 0.05,
  bevelSize = 0.035,
  bevelSegments = 3,
): THREE.ExtrudeGeometry {
  const innerDepth = Math.max(0.02, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevelThickness > 0,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 16,
  });
  // Map shape (sx, sy, depth) -> world (-depth, +sy, +sx)
  geo.rotateY(-Math.PI / 2);
  geo.translate(innerDepth * 0.5, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek widebody motorsport race car with real carved wheel arches,
 * tapered fastback greenhouse, interior roll cage & driver helmet, tri-bar DRLs,
 * recessed honeycomb grille, splitter tie-rods, race livery decals, and forged wheels.
 */
export function createSupercar(
  carId: CarId,
  paintHex: string,
  shared: CarBuildShared,
  label?: { name: string; isAI: boolean },
): SupercarRig {
  const spec = getCarSpec(carId);
  const style = spec.bodyStyle;
  const isGt4 = style === 'coupe';
  const decals = getSharedDecals();

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Dimensions tuned for aggressive widebody GT4 stance (+Z forward, Y=0 ground)
  const frontZ = isGt4 ? 1.38 : 1.36;
  const rearZ = isGt4 ? -1.36 : -1.34;
  const wheelR = 0.365;
  const archR = 0.425;
  const noseLen = style === 'hyper' ? 2.42 : isGt4 ? 2.34 : 2.26;
  const tailLen = style === 'hyper' ? -2.32 : isGt4 ? -2.24 : -2.14;
  const beltY = isGt4 ? 0.84 : style === 'rally' ? 0.86 : 0.74;
  const roofY = isGt4 ? 1.28 : style === 'rally' ? 1.30 : style === 'hyper' ? 1.08 : 1.12;
  const bodyW = isGt4 ? 1.98 : style === 'rally' ? 2.0 : 1.94;
  const trackFrontX = bodyW * 0.46;
  const trackRearX = bodyW * 0.475;

  // Soft radial contact shadow flush on tarmac
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shared.shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 5.6), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.032;
  root.add(shadowPlane);

  // High-gloss metallic clearcoat automotive PBR paint
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    metalness: 0.56,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: shared.carbonTex,
    color: '#1b2029',
    metalness: 0.35,
    roughness: 0.42,
  });

  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: '#11151d',
    metalness: 0.18,
    roughness: 0.58,
  });

  const stripeMat = new THREE.MeshStandardMaterial({
    color: style === 'rally' ? '#f59e0b' : '#10141b',
    metalness: 0.25,
    roughness: 0.46,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const stripePinMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.45,
    roughness: 0.28,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const underWellMat = new THREE.MeshStandardMaterial({
    color: '#080a0e',
    metalness: 0.1,
    roughness: 0.92,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0d1929',
    metalness: 0.22,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#dbe3ec',
    metalness: 0.95,
    roughness: 0.14,
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: isGt4 ? '#1d222b' : style === 'rally' ? '#d4a64a' : '#2a303a',
    metalness: 0.85,
    roughness: 0.26,
  });

  const lipMat = new THREE.MeshStandardMaterial({
    color: isGt4 ? '#64748b' : '#cbd5e1',
    metalness: 0.92,
    roughness: 0.2,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: '#13161a',
    metalness: 0.04,
    roughness: 0.9,
  });

  const tireSideMat = new THREE.MeshStandardMaterial({
    map: decals.tireSideTex,
    color: '#ffffff',
    metalness: 0.06,
    roughness: 0.82,
  });

  const brakeDiscMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    metalness: 0.88,
    roughness: 0.3,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: style === 'hyper' ? '#06b6d4' : '#ef4444',
    metalness: 0.35,
    roughness: 0.32,
  });

  // Signature warm amber DRL tri-bar LEDs on GT4 Mustang (cool white xenon on others)
  const drlMat = new THREE.MeshStandardMaterial({
    color: isGt4 ? '#ff9900' : '#f8fafc',
    emissive: isGt4 ? '#ff6a00' : '#e0f2fe',
    emissiveIntensity: isGt4 ? 4.8 : 3.2,
    roughness: 0.1,
  });

  const projectorMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#bae6fd',
    emissiveIntensity: 3.0,
    roughness: 0.1,
  });

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: '#ff2b2b',
    emissive: '#dc2626',
    emissiveIntensity: 2.2,
    roughness: 0.18,
  });

  // 1. Dark recessed chassis core & solid inner wheel wells (eliminates hollow arch gaps)
  const coreUnder = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW - 0.56, 0.54, noseLen - tailLen - 0.36),
    underWellMat,
  );
  coreUnder.position.set(0, 0.45, (noseLen + tailLen) * 0.5);
  coreUnder.castShadow = true;
  bodyGroup.add(coreUnder);

  // Dark inner cylindrical fender liners framing every tire tightly
  const wellGeo = new THREE.CylinderGeometry(archR + 0.015, archR + 0.015, 0.42, 18, 1, true, 0, Math.PI);
  wellGeo.rotateZ(Math.PI / 2);
  wellGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const wz of [frontZ, rearZ]) {
      const liner = new THREE.Mesh(wellGeo, underWellMat);
      liner.position.set(side * (bodyW * 0.4), wheelR, wz);
      bodyGroup.add(liner);
    }
  }

  // 2. Main Sculpted Lower Body Shell WITH real carved wheel-arch cutouts!
  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(tailLen + 0.06, 0.27);
  lowerShape.lineTo(rearZ - archR + 0.03, 0.22);
  lowerShape.absarc(rearZ, wheelR, archR, Math.PI + 0.34, -0.34, true);
  lowerShape.lineTo(frontZ - archR + 0.03, 0.21);
  lowerShape.absarc(frontZ, wheelR, archR, Math.PI + 0.34, -0.34, true);
  lowerShape.lineTo(noseLen - 0.06, 0.20);
  // Crisp aggressive front bumper nose
  lowerShape.lineTo(noseLen + 0.02, 0.34);
  lowerShape.quadraticCurveTo(noseLen + 0.04, 0.56, noseLen - 0.14, 0.67);
  // Sculpted long muscular hood leading toward cowl
  lowerShape.lineTo(frontZ + 0.34, isGt4 ? 0.77 : 0.71);
  lowerShape.lineTo(0.68, beltY);
  // Flat taut beltline across door rising subtly over muscular rear haunch
  lowerShape.lineTo(-0.55, beltY + 0.02);
  lowerShape.quadraticCurveTo(rearZ + 0.28, beltY + 0.08, rearZ - 0.16, beltY + 0.04);
  lowerShape.lineTo(tailLen + 0.08, 0.80);
  lowerShape.lineTo(tailLen, 0.72);
  lowerShape.lineTo(tailLen + 0.02, 0.34);
  lowerShape.closePath();

  const lowerShellGeo = extrudeSideProfile(lowerShape, bodyW, 0.065, 0.04, 3);
  const mainShell = new THREE.Mesh(lowerShellGeo, paintMat);
  mainShell.castShadow = true;
  mainShell.receiveShadow = true;
  bodyGroup.add(mainShell);

  // Subtle sculpted upper hood power-dome bulge & clean nose crest
  const hoodLen = isGt4 ? 1.56 : 1.38;
  const hoodZ = isGt4 ? 1.42 : 1.34;
  const hoodSlope = isGt4 ? 0.11 : 0.135;
  const hoodDome = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.68, 0.055, hoodLen), paintMat);
  hoodDome.position.set(0, beltY - 0.088, hoodZ);
  hoodDome.rotation.x = hoodSlope;
  hoodDome.castShadow = true;
  bodyGroup.add(hoodDome);

  // Twin subtle sculpted widebody muscular rear haunch shoulders
  for (const side of [-1, 1]) {
    const haunchShape = new THREE.Shape();
    haunchShape.moveTo(rearZ - archR - 0.24, 0.34);
    haunchShape.lineTo(rearZ - archR + 0.03, 0.24);
    haunchShape.absarc(rearZ, wheelR, archR + 0.008, Math.PI + 0.28, -0.28, true);
    haunchShape.lineTo(rearZ + archR + 0.26, 0.32);
    haunchShape.quadraticCurveTo(rearZ + archR + 0.12, beltY + 0.05, rearZ - 0.1, beltY + 0.06);
    haunchShape.quadraticCurveTo(rearZ - archR - 0.15, beltY - 0.02, rearZ - archR - 0.24, 0.34);
    const haunchGeo = extrudeSideProfile(haunchShape, 0.14, 0.035, 0.025, 2);
    const haunch = new THREE.Mesh(haunchGeo, paintMat);
    haunch.position.x = side * (bodyW * 0.465);
    haunch.castShadow = true;
    bodyGroup.add(haunch);

    const frontShoulderShape = new THREE.Shape();
    frontShoulderShape.moveTo(frontZ - archR - 0.16, 0.32);
    frontShoulderShape.lineTo(frontZ - archR + 0.02, 0.22);
    frontShoulderShape.absarc(frontZ, wheelR, archR + 0.008, Math.PI + 0.28, -0.28, true);
    frontShoulderShape.lineTo(frontZ + archR + 0.18, 0.3);
    frontShoulderShape.quadraticCurveTo(frontZ + 0.22, beltY - 0.06, frontZ - 0.08, beltY - 0.01);
    frontShoulderShape.quadraticCurveTo(frontZ - archR - 0.1, beltY - 0.06, frontZ - archR - 0.16, 0.32);
    const fsGeo = extrudeSideProfile(frontShoulderShape, 0.12, 0.03, 0.022, 2);
    const fShoulder = new THREE.Mesh(fsGeo, paintMat);
    fShoulder.position.x = side * (bodyW * 0.455);
    fShoulder.castShadow = true;
    bodyGroup.add(fShoulder);
  }

  // Twin GT4 matte-black center racing stripes + thin silver pinstripes flush atop hood
  const stripeW = 0.21;
  const stripeGap = 0.09;
  for (const side of [-1, 1]) {
    const sx = side * (stripeGap * 0.5 + stripeW * 0.5);
    const hStripe = new THREE.Mesh(new THREE.BoxGeometry(stripeW, 0.022, hoodLen + 0.06), stripeMat);
    hStripe.position.set(sx, beltY - 0.014, hoodZ + 0.01);
    hStripe.rotation.x = hoodSlope;
    bodyGroup.add(hStripe);

    const outerPin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, hoodLen + 0.06), stripePinMat);
    outerPin.position.set(sx + side * (stripeW * 0.5 + 0.018), beltY - 0.013, hoodZ + 0.01);
    outerPin.rotation.x = hoodSlope;
    bodyGroup.add(outerPin);

    // Continuation stripe down rear decklid
    const tStripe = new THREE.Mesh(new THREE.BoxGeometry(stripeW, 0.02, 0.62), stripeMat);
    tStripe.position.set(sx, beltY + 0.028, tailLen + 0.34);
    tStripe.rotation.x = -0.06;
    bodyGroup.add(tStripe);
  }

  // Recessed carbon hood heat-extractor louvers & quick-release hood pins
  for (const side of [-1, 1]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.024, 0.38), matteBlackMat);
    vent.position.set(side * 0.48, beltY - 0.022, hoodZ + 0.14);
    vent.rotation.x = hoodSlope;
    bodyGroup.add(vent);

    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 10), chromeMat);
    pin.position.set(side * 0.58, beltY - 0.088, noseLen - 0.44);
    pin.rotation.x = hoodSlope;
    bodyGroup.add(pin);
  }

  // 3. Sculpted Fastback Coupe Greenhouse (with realistic inward tumblehome + roll cage!)
  const canopyGroup = new THREE.Group();
  const roofFrontZ = isGt4 ? -0.02 : -0.14;
  const roofRearZ = isGt4 ? -0.82 : -0.96;
  const wsBaseZ = isGt4 ? 0.68 : 0.78;
  const rgBaseZ = isGt4 ? -1.86 : -1.78;

  // Gloss black painted roof cap with twin subtle accent stripes
  const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.66, 0.07, roofFrontZ - roofRearZ + 0.14), matteBlackMat);
  roofPanel.position.set(0, roofY - 0.02, (roofFrontZ + roofRearZ) * 0.5);
  roofPanel.castShadow = true;
  canopyGroup.add(roofPanel);

  for (const side of [-1, 1]) {
    const rPin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.074, roofFrontZ - roofRearZ + 0.12), paintMat);
    rPin.position.set(side * 0.16, roofY - 0.019, (roofFrontZ + roofRearZ) * 0.5);
    canopyGroup.add(rPin);
  }

  // Steeply raked front windshield glass
  const wsLen = Math.hypot(wsBaseZ - roofFrontZ, roofY - beltY);
  const wsAngle = Math.atan2(roofY - beltY, wsBaseZ - roofFrontZ);
  const wsMesh = new THREE.Mesh(new THREE.PlaneGeometry(bodyW - 0.52, wsLen), glassMat);
  wsMesh.position.set(0, (beltY + roofY) * 0.5 - 0.02, (wsBaseZ + roofFrontZ) * 0.5);
  wsMesh.rotation.x = -(Math.PI / 2 - wsAngle);
  canopyGroup.add(wsMesh);

  // Electric cobalt windshield sunstrip banner (`GT4 · APEX PASS · #13`)
  const bannerMat = new THREE.MeshStandardMaterial({
    map: decals.bannerTex,
    roughness: 0.35,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const bannerMesh = new THREE.Mesh(new THREE.PlaneGeometry(bodyW - 0.54, wsLen * 0.25), bannerMat);
  bannerMesh.position.set(
    0,
    roofY - Math.sin(wsAngle) * wsLen * 0.165 - 0.01,
    roofFrontZ + Math.cos(wsAngle) * wsLen * 0.165 + 0.032,
  );
  bannerMesh.rotation.x = -(Math.PI / 2 - wsAngle);
  canopyGroup.add(bannerMesh);

  // Windshield wiper blade resting horizontally across lower windshield
  const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.025, 0.03), matteBlackMat);
  wiper.position.set(0.08, beltY + 0.03, wsBaseZ - 0.02);
  wiper.rotation.z = -0.06;
  canopyGroup.add(wiper);

  // Sloping fastback rear glass deck
  const rgLen = Math.hypot(roofRearZ - rgBaseZ, roofY - (beltY + 0.04));
  const rgAngle = Math.atan2(roofY - (beltY + 0.04), roofRearZ - rgBaseZ);
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(bodyW - 0.58, rgLen), glassMat);
  rearGlass.position.set(0, (beltY + 0.04 + roofY) * 0.5 - 0.02, (roofRearZ + rgBaseZ) * 0.5);
  rearGlass.rotation.x = Math.PI / 2 - rgAngle;
  canopyGroup.add(rearGlass);

  // Sculpted painted A-pillars, C-pillars, & side windows with realistic tumblehome
  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, wsLen + 0.04, 0.075), matteBlackMat);
    aPillar.position.set(side * (bodyW * 0.365), (beltY + roofY) * 0.5 - 0.015, (wsBaseZ + roofFrontZ) * 0.5);
    aPillar.rotation.x = -(Math.PI / 2 - wsAngle);
    aPillar.rotation.z = side * 0.28;
    canopyGroup.add(aPillar);

    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.095, rgLen + 0.04, 0.14), paintMat);
    cPillar.position.set(side * (bodyW * 0.37), (beltY + 0.04 + roofY) * 0.5 - 0.02, (roofRearZ + rgBaseZ) * 0.5);
    cPillar.rotation.x = Math.PI / 2 - rgAngle;
    cPillar.rotation.z = side * 0.24;
    canopyGroup.add(cPillar);

    // Side greenhouse window glass
    const sideWinShape = new THREE.Shape();
    sideWinShape.moveTo(rgBaseZ + 0.12, beltY + 0.04);
    sideWinShape.lineTo(wsBaseZ - 0.06, beltY + 0.01);
    sideWinShape.lineTo(roofFrontZ - 0.02, roofY - 0.04);
    sideWinShape.lineTo(roofRearZ + 0.02, roofY - 0.04);
    sideWinShape.closePath();
    const swGeo = new THREE.ShapeGeometry(sideWinShape);
    swGeo.rotateY(-Math.PI / 2);
    const swMesh = new THREE.Mesh(swGeo, glassMat);
    swMesh.material = glassMat.clone();
    swMesh.material.side = THREE.DoubleSide;
    swMesh.position.x = side * (bodyW * 0.385);
    swMesh.rotation.z = side * 0.26;
    canopyGroup.add(swMesh);

    // Wing mirrors on sculpted stalks with crisp white/red racing cap stripe
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.036, 0.065), matteBlackMat);
    stalk.position.set(side * (bodyW * 0.45), beltY + 0.07, wsBaseZ - 0.2);
    stalk.rotation.z = side * 0.25;
    canopyGroup.add(stalk);

    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.095, 0.14), matteBlackMat);
    mirrorCap.position.set(side * (bodyW * 0.535), beltY + 0.11, wsBaseZ - 0.22);
    canopyGroup.add(mirrorCap);

    const mirrorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.015), caliperMat);
    mirrorStripe.position.set(side * (bodyW * 0.545), beltY + 0.105, wsBaseZ - 0.145);
    canopyGroup.add(mirrorStripe);

    // Twin thin black roof radio antennas (exact GT4 race detail!)
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.19, 6), matteBlackMat);
    ant.position.set(side * 0.08, roofY + 0.1, roofRearZ + 0.18 + (side > 0 ? 0.24 : 0));
    ant.rotation.x = -0.14;
    canopyGroup.add(ant);
  }
  bodyGroup.add(canopyGroup);

  // 4. Interior Cockpit: White Tubular FIA Roll Cage, Bucket Seats & Helmeted Driver!
  const rollCageMat = new THREE.MeshStandardMaterial({ color: '#dbe3ec', metalness: 0.4, roughness: 0.32 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#181c24', roughness: 0.88, metalness: 0.05 });
  const dashMat = new THREE.MeshStandardMaterial({ color: '#11151d', roughness: 0.8, metalness: 0.1 });

  const dashBar = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.68, 0.18, 0.32), dashMat);
  dashBar.position.set(0, beltY - 0.06, 0.42);
  bodyGroup.add(dashBar);

  // White main roll hoop + diagonal brace + forward A-pillar bars clearly visible through glass
  const mainHoop = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.026, 8, 16, Math.PI), rollCageMat);
  mainHoop.position.set(0, beltY - 0.04, -0.58);
  bodyGroup.add(mainHoop);

  const diagBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6), rollCageMat);
  diagBrace.position.set(0.04, beltY + 0.18, -0.58);
  diagBrace.rotation.z = 0.78;
  bodyGroup.add(diagBrace);

  for (const side of [-1, 1]) {
    const sideBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.05, 6), rollCageMat);
    sideBar.position.set(side * 0.42, beltY + 0.16, -0.08);
    sideBar.rotation.x = Math.PI / 2 - 0.18;
    bodyGroup.add(sideBar);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.14), seatMat);
    seat.position.set(side * 0.32, beltY - 0.04, -0.34);
    seat.rotation.x = -0.18;
    bodyGroup.add(seat);
  }

  // Helmeted race driver seated on the left (matching reference photo!)
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    metalness: 0.45,
    roughness: 0.18,
    clearcoat: 1.0,
  });
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), helmetMat);
  helmet.position.set(-0.32, beltY + 0.21, -0.22);
  bodyGroup.add(helmet);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.065, 0.14),
    new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.9, roughness: 0.12 }),
  );
  visor.position.set(-0.32, beltY + 0.215, -0.12);
  bodyGroup.add(visor);

  // 5. Aggressive GT4 Front Fascia: Honeycomb Grille, Tri-Bar Amber DRLs, Splitter & Rods!
  const grilleMat = new THREE.MeshStandardMaterial({
    map: decals.grilleTex,
    color: '#ffffff',
    metalness: 0.28,
    roughness: 0.58,
  });

  // Wide recessed trapezoidal radiator grille cleanly outside front bumper bevel
  const mainGrille = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.54, 0.23, 0.08), grilleMat);
  mainGrille.position.set(0, 0.49, noseLen + 0.055);
  mainGrille.rotation.x = 0.08;
  bodyGroup.add(mainGrille);

  // Lower center splitter intercooler intake
  const lowerIntake = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.56, 0.12, 0.09), matteBlackMat);
  lowerIntake.position.set(0, 0.27, noseLen + 0.045);
  bodyGroup.add(lowerIntake);

  // Iconic oval nose badge cleanly seated on upper nose crest above grille
  const emblemMat = new THREE.MeshStandardMaterial({
    map: decals.emblemTex,
    transparent: true,
    roughness: 0.2,
    metalness: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const noseEmblem = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.092), emblemMat);
  noseEmblem.position.set(0, 0.655, noseLen + 0.005);
  noseEmblem.rotation.x = -0.78;
  bodyGroup.add(noseEmblem);

  // Protruding flat black carbon front splitter lip
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.16, 0.05, 0.68), carbonMat);
  splitter.position.set(0, 0.155, noseLen - 0.08);
  splitter.castShadow = true;
  bodyGroup.add(splitter);

  // Smoked headlight housings + iconic 3-bar amber LED DRL strips clearly visible on front corners!
  const housingMat = new THREE.MeshStandardMaterial({ color: '#0c1017', metalness: 0.45, roughness: 0.22 });
  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.14), housingMat);
    housing.position.set(side * (bodyW * 0.34), 0.545, noseLen + 0.015);
    housing.rotation.y = side * -0.18;
    bodyGroup.add(housing);

    // 3 glowing horizontal amber DRL bars inside each headlight housing
    for (let bi = 0; bi < 3; bi++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.032, 0.055), drlMat);
      bar.position.set(
        side * (bodyW * 0.34 - 0.12 + bi * 0.12),
        0.568,
        noseLen + 0.072 - (bi === 2 ? 0.014 : 0),
      );
      bar.rotation.y = side * -0.18;
      bodyGroup.add(bar);
    }

    // Bright projector strip beneath DRLs
    const proj = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.045), projectorMat);
    proj.position.set(side * (bodyW * 0.34), 0.518, noseLen + 0.074);
    proj.rotation.y = side * -0.18;
    bodyGroup.add(proj);

    // Aggressive corner brake-cooling intakes below headlights
    const cornerDuct = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.12), matteBlackMat);
    cornerDuct.position.set(side * (bodyW * 0.365), 0.31, noseLen + 0.022);
    cornerDuct.rotation.y = side * -0.18;
    bodyGroup.add(cornerDuct);

    // Twin angled stainless steel splitter support tie-rods!
    const tieRod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.25, 6), chromeMat);
    tieRod.position.set(side * 0.36, 0.26, noseLen + 0.17);
    tieRod.rotation.x = 0.42;
    bodyGroup.add(tieRod);

    // Corner carbon bumper dive-plane canards
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.32), carbonMat);
    canard.position.set(side * (bodyW * 0.515), 0.34, noseLen - 0.3);
    canard.rotation.z = side * 0.24;
    canard.rotation.y = side * -0.26;
    bodyGroup.add(canard);

    // Full-length sculpted carbon side skirts + rear vertical winglet
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, frontZ - rearZ - archR * 1.95), carbonMat);
    skirt.position.set(side * (bodyW * 0.48), 0.175, (frontZ + rearZ) * 0.5);
    bodyGroup.add(skirt);

    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.28), carbonMat);
    winglet.position.set(side * (bodyW * 0.535), 0.26, rearZ + 0.52);
    bodyGroup.add(winglet);

    // Door racing livery decal panel (`#13` number plate, sponsor logos, white rear roundel)
    const liveryMat = new THREE.MeshStandardMaterial({
      map: decals.liveryTex,
      transparent: true,
      roughness: 0.3,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const doorDecal = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.62), liveryMat);
    doorDecal.position.set(side * (bodyW * 0.506), 0.51, -0.02);
    doorDecal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    bodyGroup.add(doorDecal);
  }

  // 6. Iconic Rear Decklid Panel with Triple-Bar Vertical Red LED Taillights + Diffuser + GT4 Wing
  const rearBlackPanel = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.18, 0.22, 0.07), matteBlackMat);
  rearBlackPanel.position.set(0, 0.69, tailLen + 0.04);
  bodyGroup.add(rearBlackPanel);

  for (const side of [-1, 1]) {
    for (let ti = 0; ti < 3; ti++) {
      const tBar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.165, 0.045), tailLightMat);
      tBar.position.set(side * (0.48 + ti * 0.14), 0.69, tailLen + 0.005);
      tBar.rotation.z = side * -0.08;
      bodyGroup.add(tBar);
    }

    // Quad burnt-titanium exhaust tips (2 per side)
    const tipMat = new THREE.MeshStandardMaterial({ color: '#93c5fd', metalness: 0.96, roughness: 0.16 });
    for (const exOff of [0.38, 0.56]) {
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 12), tipMat);
      ex.rotation.x = Math.PI / 2;
      ex.position.set(side * exOff, 0.28, tailLen - 0.02);
      bodyGroup.add(ex);
    }
  }

  // Rear aggressive multi-fin carbon diffuser + F1 rain brake light
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.16, 0.22, 0.34), carbonMat);
  diffuser.position.set(0, 0.27, tailLen + 0.12);
  bodyGroup.add(diffuser);
  for (const fx of [-0.54, -0.26, 0.26, 0.54]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.2, 0.32), carbonMat);
    fin.position.set(fx, 0.25, tailLen + 0.04);
    bodyGroup.add(fin);
  }
  const f1Brake = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), tailLightMat);
  f1Brake.position.set(0, 0.25, tailLen - 0.02);
  bodyGroup.add(f1Brake);

  // High-mounted GT4 Carbon Swan-Neck Rear Wing + wide racing endplates
  const wingGroup = new THREE.Group();
  const wingY = isGt4 ? 1.15 : style === 'rally' ? 1.24 : 1.09;
  const wingW = isGt4 ? bodyW + 0.16 : style === 'hyper' ? bodyW + 0.22 : bodyW + 0.06;
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.042, 0.34), carbonMat);
  wingBlade.position.set(0, wingY, tailLen + 0.12);
  wingBlade.rotation.x = 0.14;
  wingBlade.castShadow = true;
  wingGroup.add(wingBlade);

  const gurneyFlap = new THREE.Mesh(new THREE.BoxGeometry(wingW - 0.02, 0.035, 0.045), carbonMat);
  gurneyFlap.position.set(0, wingY + 0.038, tailLen - 0.04);
  wingGroup.add(gurneyFlap);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.045, wingY - 0.78, 0.2), matteBlackMat);
    pylon.position.set(side * 0.44, 0.78 + (wingY - 0.78) * 0.5, tailLen + 0.2);
    pylon.rotation.x = -0.18;
    wingGroup.add(pylon);

    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.3, 0.48), matteBlackMat);
    endplate.position.set(side * (wingW * 0.5), wingY + 0.02, tailLen + 0.11);
    wingGroup.add(endplate);

    const epStripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.38), lipMat);
    epStripe.position.set(side * (wingW * 0.5 + 0.002), wingY + 0.1, tailLen + 0.11);
    wingGroup.add(epStripe);
  }
  bodyGroup.add(wingGroup);

  if (style === 'hyper') {
    const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 1.08), carbonMat);
    sharkFin.position.set(0, 1.06, -1.24);
    bodyGroup.add(sharkFin);
  }

  // Sculpted hood mesh visible during cockpit / hood camera views
  const cockpitHood = new THREE.Group();
  cockpitHood.visible = false;
  const chPlane = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.22, 0.12, 1.65), paintMat);
  chPlane.position.set(0, 0.76, 1.38);
  chPlane.rotation.x = 0.095;
  cockpitHood.add(chPlane);
  for (const side of [-1, 1]) {
    const chStripe = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.022, 1.62), stripeMat);
    chStripe.position.set(side * 0.15, 0.83, 1.38);
    chStripe.rotation.x = 0.095;
    cockpitHood.add(chStripe);
  }
  bodyGroup.add(cockpitHood);

  // Flat road-hugging feathered xenon beam pool
  const headlightConeMats: THREE.MeshBasicMaterial[] = [];
  const beamMat = new THREE.MeshBasicMaterial({
    map: shared.headlightBeamTex ?? shared.glowTex,
    color: '#dbeafe',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const roadBeam = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 24), beamMat);
  roadBeam.rotation.x = -Math.PI / 2;
  roadBeam.position.set(0, 0.055, noseLen + 11.4);
  root.add(roadBeam);
  headlightConeMats.push(beamMat);

  // Nitro exhaust flames
  const nitroFlames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: '#06b6d4',
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const side of [-1, 1]) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 2.0, 10), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side * 0.47, 0.28, tailLen - 1.02);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);

    const core = new THREE.Mesh(new THREE.ConeGeometry(0.085, 1.2, 8), coreMat);
    core.rotation.x = -Math.PI / 2;
    core.position.set(side * 0.47, 0.28, tailLen - 0.64);
    core.visible = false;
    bodyGroup.add(core);
    nitroFlames.push(core);
  }

  // 7. Deep-Dish Satin-Black 10-Spoke Forged Motorsport Wheels + Open Hollow Sidewall Rings
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.30, 28, 1, true);
  tireGeo.rotateZ(Math.PI / 2);
  const sidewallGeo = new THREE.RingGeometry(0.26, wheelR, 28);
  const barrelInnerGeo = new THREE.CylinderGeometry(0.258, 0.258, 0.28, 24, 1, true);
  barrelInnerGeo.rotateZ(Math.PI / 2);
  const discGeo = new THREE.CylinderGeometry(0.225, 0.225, 0.04, 20);
  discGeo.rotateZ(Math.PI / 2);
  const rimLipGeo = new THREE.TorusGeometry(0.258, 0.02, 8, 28);
  rimLipGeo.rotateY(Math.PI / 2);
  const centerNutMat = new THREE.MeshStandardMaterial({
    color: isGt4 ? '#f59e0b' : style === 'hyper' ? '#06b6d4' : '#ef4444',
    metalness: 0.85,
    roughness: 0.22,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: '#0e1116',
    metalness: 0.5,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });
  const sidewallMat = tireSideMat.clone();
  sidewallMat.side = THREE.DoubleSide;

  const frontWheelPivots: THREE.Group[] = [];
  const wheels: THREE.Group[] = [];
  const wheelCoords: Array<[number, number, boolean]> = [
    [-trackFrontX, frontZ, true],
    [trackFrontX, frontZ, true],
    [-trackRearX, rearZ, false],
    [trackRearX, rearZ, false],
  ];

  for (const [wx, wz, isFront] of wheelCoords) {
    const sign = wx > 0 ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelR, wz);
    root.add(pivot);

    // Oversized painted performance brake caliper clearly visible through deep-dish spokes!
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.145, 0.12), caliperMat);
    caliper.position.set(sign * 0.085, 0.04, -0.14);
    pivot.add(caliper);

    const spinGroup = new THREE.Group();
    pivot.add(spinGroup);

    // Open-ended tire tread + dark inner wheel barrel
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spinGroup.add(tire);

    const barrel = new THREE.Mesh(barrelInnerGeo, barrelMat);
    spinGroup.add(barrel);

    // Hollow outer & inner rubber sidewalls so spokes, rotors & red calipers shine through!
    for (const sSide of [-1, 1]) {
      const sw = new THREE.Mesh(sidewallGeo, sidewallMat);
      sw.rotation.y = Math.PI / 2;
      sw.position.x = sSide * 0.15;
      spinGroup.add(sw);
    }

    const disc = new THREE.Mesh(discGeo, brakeDiscMat);
    disc.position.x = sign * 0.045;
    spinGroup.add(disc);

    const rimSide = sign * 0.146;
    const rimRing = new THREE.Mesh(rimLipGeo, lipMat);
    rimRing.position.x = rimSide;
    spinGroup.add(rimRing);

    // 10-spoke Y-split forged satin-black motorsport spokes
    for (let sp = 0; sp < 5; sp++) {
      const baseAngle = (sp / 5) * Math.PI * 2;
      for (const offset of [-0.145, 0.145]) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.25, 0.024), alloyMat);
        const a = baseAngle + offset;
        spoke.position.set(sign * 0.132, Math.cos(a) * 0.128, Math.sin(a) * 0.128);
        spoke.rotation.x = a;
        spinGroup.add(spoke);
      }
    }

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 12), centerNutMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = sign * 0.138;
    spinGroup.add(cap);

    wheels.push(spinGroup);
    if (isFront) frontWheelPivots.push(pivot);
  }

  // Subtle ground-hugging underbody glow
  const underGlowMat = new THREE.MeshBasicMaterial({
    map: shared.glowTex,
    color: isGt4 ? '#1554f5' : style === 'hyper' ? '#06b6d4' : '#f59e0b',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const underGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.9), underGlowMat);
  underGlow.rotation.x = -Math.PI / 2;
  underGlow.position.set(0, 0.044, 0);
  root.add(underGlow);

  // Optional multiplayer floating driver name tag
  let nameSprite: THREE.Sprite | null = null;
  if (label) {
    const tagTex = createNameTagTexture(label.name, label.isAI);
    const mat = new THREE.SpriteMaterial({
      map: tagTex,
      transparent: true,
      depthWrite: false,
      sizeAttenuation: true,
    });
    nameSprite = new THREE.Sprite(mat);
    nameSprite.position.set(0, 2.05, 0);
    nameSprite.scale.set(2.8, 0.7, 1);
    root.add(nameSprite);
  }

  // Subtle warm headlight halo
  const hlGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: shared.glowTex,
      color: isGt4 ? '#fde68a' : '#bae6fd',
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  hlGlow.position.set(0, 0.54, noseLen + 0.12);
  hlGlow.scale.set(1.8, 0.45, 1);
  bodyGroup.add(hlGlow);

  // 7. Customizable Hydraulic Front Snow Plow Blade Upgrade (Steel / Heavy + Adjustable Angle!)
  const plowMount = new THREE.Group();
  plowMount.position.set(0, 0.04, noseLen + 0.34);
  plowMount.visible = false;
  bodyGroup.add(plowMount);

  const plowFrameMat = new THREE.MeshStandardMaterial({
    color: '#1b2028',
    metalness: 0.72,
    roughness: 0.42,
  });
  const plowYellowMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    metalness: 0.42,
    roughness: 0.32,
  });
  const plowStripeMat = new THREE.MeshStandardMaterial({
    map: decals.plowStripeTex,
    metalness: 0.25,
    roughness: 0.38,
  });
  const plowEdgeMat = new THREE.MeshStandardMaterial({
    color: '#20242c',
    metalness: 0.25,
    roughness: 0.85,
  });
  const plowBeaconMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 3.4,
    roughness: 0.15,
  });

  // Heavy push A-frame & twin lift cylinders anchored back to chassis
  for (const side of [-1, 1]) {
    const pushArm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.56), plowFrameMat);
    pushArm.position.set(side * 0.42, 0.22, -0.14);
    pushArm.rotation.y = side * -0.18;
    plowMount.add(pushArm);

    const hydRam = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.5, 8), plowYellowMat);
    hydRam.position.set(side * 0.28, 0.38, -0.02);
    hydRam.rotation.x = 0.82;
    hydRam.rotation.z = side * 0.28;
    plowMount.add(hydRam);
  }
  const hitchCross = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.13, 0.12), plowFrameMat);
  hitchCross.position.set(0, 0.22, 0.08);
  plowMount.add(hitchCross);

  // Pivoting moldboard group controlled by adjustable angleDeg (-35..+35 deg)
  const plowPivot = new THREE.Group();
  plowPivot.position.set(0, 0.06, 0.18);
  plowMount.add(plowPivot);

  // Curved C-profile snow moldboard (shifted cleanly forward so rear ribs & hitch never clip front!)
  const buildMoldboard = (bladeW: number, bladeH: number): THREE.Mesh => {
    const shape = new THREE.Shape();
    // Side curve (x = forward +Z, y = up +Y)
    shape.moveTo(0.42, 0);
    shape.quadraticCurveTo(0.14, bladeH * 0.48, 0.4, bladeH);
    shape.lineTo(0.31, bladeH + 0.02);
    shape.quadraticCurveTo(0.03, bladeH * 0.48, 0.31, 0);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: bladeW,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 2,
      curveSegments: 14,
    });
    geo.rotateY(-Math.PI / 2);
    geo.translate(bladeW * 0.5, 0, 0);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, plowYellowMat);
    mesh.castShadow = true;
    return mesh;
  };

  const steelGroup = new THREE.Group();
  const steelBlade = buildMoldboard(2.42, 0.72);
  steelGroup.add(steelBlade);
  const steelStripe = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.16, 0.05), plowStripeMat);
  steelStripe.position.set(0, 0.63, 0.36);
  steelStripe.rotation.x = 0.24;
  steelGroup.add(steelStripe);
  const steelScraper = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.11, 0.12), plowEdgeMat);
  steelScraper.position.set(0, 0.05, 0.38);
  steelGroup.add(steelScraper);
  for (const sx of [-0.92, -0.32, 0.32, 0.92]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.18), plowFrameMat);
    rib.position.set(sx, 0.36, 0.01);
    steelGroup.add(rib);
  }
  for (const side of [-1, 1]) {
    const markerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 6), plowFrameMat);
    markerPost.position.set(side * 1.18, 0.88, 0.35);
    steelGroup.add(markerPost);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), plowBeaconMat);
    beacon.position.set(side * 1.18, 1.1, 0.35);
    steelGroup.add(beacon);
  }
  plowPivot.add(steelGroup);

  const heavyGroup = new THREE.Group();
  const heavyBlade = buildMoldboard(2.96, 0.92);
  heavyGroup.add(heavyBlade);
  const heavyStripe = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.2, 0.06), plowStripeMat);
  heavyStripe.position.set(0, 0.81, 0.38);
  heavyStripe.rotation.x = 0.24;
  heavyGroup.add(heavyStripe);
  const heavyScraper = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.14, 0.16), plowEdgeMat);
  heavyScraper.position.set(0, 0.07, 0.4);
  heavyGroup.add(heavyScraper);
  // Heavy side snow-box wings & gusset armor
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.56), plowYellowMat);
    wing.position.set(side * 1.48, 0.44, 0.46);
    wing.rotation.y = side * -0.18;
    wing.castShadow = true;
    heavyGroup.add(wing);
    const edgeGuard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.58), plowEdgeMat);
    edgeGuard.position.set(side * 1.48, 0.07, 0.46);
    edgeGuard.rotation.y = side * -0.18;
    heavyGroup.add(edgeGuard);
    const markerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.5, 6), plowFrameMat);
    markerPost.position.set(side * 1.46, 1.1, 0.36);
    heavyGroup.add(markerPost);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), plowBeaconMat);
    beacon.position.set(side * 1.46, 1.36, 0.36);
    heavyGroup.add(beacon);
  }
  for (const sx of [-1.22, -0.62, 0, 0.62, 1.22]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.2), plowFrameMat);
    rib.position.set(sx, 0.45, -0.02);
    heavyGroup.add(rib);
  }
  plowPivot.add(heavyGroup);

  const setPlow = (tier: PlowTier, angleDeg: number) => {
    plowMount.visible = tier !== 'none';
    steelGroup.visible = tier === 'steel';
    heavyGroup.visible = tier === 'heavy';
    const clamped = Math.max(-35, Math.min(35, angleDeg));
    plowPivot.rotation.y = THREE.MathUtils.degToRad(-clamped);
  };

  return {
    root,
    bodyGroup,
    frontWheelPivots,
    wheels,
    tailLightMat,
    headlightConeMats,
    nitroFlames,
    paintMat,
    nameSprite,
    setPaint: (hex: string) => paintMat.color.set(hex),
    setBraking: (active: boolean) => {
      tailLightMat.emissiveIntensity = active ? 5.6 : 2.1;
    },
    setHeadlightAlpha: (alpha: number) => {
      for (const m of headlightConeMats) m.opacity = Math.min(0.46, alpha * 0.95);
      hlGlow.material.opacity = Math.min(0.28, 0.08 + alpha * 0.5);
      underGlowMat.opacity = Math.min(0.22, 0.04 + alpha * 0.65);
    },
    setNitroActive: (active: boolean, t: number) => {
      for (const f of nitroFlames) {
        f.visible = active;
        if (active) {
          const pulse = 0.8 + Math.sin(t * 58) * 0.25;
          f.scale.set(1, pulse * 1.25, 1);
        }
      }
    },
    setCockpitHide: (mode: 'chase' | 'cockpit' | 'hood') => {
      const inside = mode === 'cockpit' || mode === 'hood';
      mainShell.visible = !inside;
      canopyGroup.visible = !inside;
      wingGroup.visible = !inside;
      cockpitHood.visible = inside;
      underGlow.visible = !inside;
      hlGlow.visible = !inside;
      for (const c of headlightConeMats) c.visible = true;
    },
    setPlow,
    setPlowImpact: (bounce: number) => {
      plowMount.position.y = 0.04 + bounce * 0.08;
      plowPivot.rotation.x = -bounce * 0.14;
    },
    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        } else if (obj instanceof THREE.Sprite) {
          if (obj.material.map && obj === nameSprite) obj.material.map.dispose();
          obj.material.dispose();
        }
      });
    },
  };
}
