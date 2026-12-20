import * as THREE from 'three';
import {
  BuiltTrackData,
  getMountainTerrainHeight,
  getRiverSurfaceY,
  getTrackHazards,
  isFeatureAt,
  sampleTrackAt,
} from './tracks';
import { TimeOfDayPreset } from './types';
import {
  AsphaltTexSet,
  createBannerTexture,
  createBarkTexture,
  createChevronSignTexture,
  createCurbTexture,
  createDirtRoadTextures,
  createGlowSpriteTexture,
  createRockTexture,
  createTerrainGrainTexture,
} from './textures';

export interface BuiltMountainWorld {
  group: THREE.Group;
  skyMat: THREE.ShaderMaterial;
  stars: THREE.Points;
  valleyLights: THREE.Points;
  lampHalos: Array<{ mat: THREE.SpriteMaterial; baseOpacity: number }>;
  tunnelLights: THREE.MeshBasicMaterial[];
  snowdriftMeshes: Map<number, THREE.Group>;
  resetHazards: () => void;
  applyTimeOfDay: (preset: TimeOfDayPreset) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
}

function seeded(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildMountainWorld(
  track: BuiltTrackData,
  asphalt: AsphaltTexSet,
  maxAniso: number,
  initialPreset: TimeOfDayPreset,
): BuiltMountainWorld {
  const group = new THREE.Group();
  const texturesToDispose: THREE.Texture[] = [];
  const lampHalos: Array<{ mat: THREE.SpriteMaterial; baseOpacity: number }> = [];
  const tunnelLights: THREE.MeshBasicMaterial[] = [];

  const isDirt = track.def.surface === 'dirt';
  const dirtTex = isDirt ? createDirtRoadTextures(maxAniso) : null;
  const curbTex = createCurbTexture(maxAniso);
  const chevronTex = createChevronSignTexture(maxAniso);
  const rock = createRockTexture(maxAniso);
  const grain = createTerrainGrainTexture(maxAniso);
  const barkTex = createBarkTexture(maxAniso);
  const glowTex = createGlowSpriteTexture();
  const startBannerLabel = isDirt
    ? 'KACHA RASTA'
    : track.def.isLoop
      ? 'START / FINISH'
      : 'SUMMIT START';
  const startBannerTex = createBannerTexture(startBannerLabel, maxAniso);
  const finishBannerTex = createBannerTexture('FINISH LINE', maxAniso);
  const snowdriftMeshes = new Map<number, THREE.Group>();
  if (dirtTex) {
    texturesToDispose.push(dirtTex.map, dirtTex.roughnessMap, dirtTex.bumpMap);
  }
  texturesToDispose.push(
    curbTex,
    chevronTex,
    rock.map,
    rock.bumpMap,
    grain.map,
    grain.bumpMap,
    barkTex,
    glowTex,
    startBannerTex,
    finishBannerTex,
  );

  const cx = (track.bounds.minX + track.bounds.maxX) * 0.5;
  const cz = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
  const spanX = track.bounds.maxX - track.bounds.minX;
  const spanZ = track.bounds.maxZ - track.bounds.minZ;
  const span = Math.max(spanX, spanZ);

  // 1. Atmospheric Sky Gradient Dome
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(initialPreset.skyTop) },
      uHorizon: { value: new THREE.Color(initialPreset.skyHorizon) },
    },
    vertexShader: `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      varying vec3 vLocalDir;
      void main() {
        float h = clamp(vLocalDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.58));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(2200, 28, 16), skyMat);
  skyDome.position.set(cx, 0, cz);
  group.add(skyDome);

  // Starfield for Night mode
  const starCount = 700;
  const starPos = new Float32Array(starCount * 3);
  const rand = seeded(404 + track.def.id.length * 13);
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = rand() * Math.PI * 0.44;
    const r = 1650;
    starPos[i * 3] = cx + Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = 80 + Math.cos(phi) * r;
    starPos[i * 3 + 2] = cz + Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: '#eef4ff', size: 4.5, transparent: true, opacity: 0.9, fog: false }),
  );
  stars.visible = initialPreset.showStars;
  group.add(stars);

  // 2. Continuous Asphalt Road Ribbon + Solid Retaining Sub-Deck
  const samples = track.samples;
  const N = samples.length;
  const segCount = track.def.isLoop ? N : N - 1;
  const hw = track.def.halfWidth;
  const roadPos: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  const skirtPos: number[] = [];
  const skirtIdx: number[] = [];

  const curbPos: number[] = [];
  const curbUvs: number[] = [];
  const curbIdx: number[] = [];

  const railPos: number[] = [];
  const railIdx: number[] = [];

  let vDist = 0;
  for (let i = 0; i <= segCount; i++) {
    const s = samples[i % N];
    if (i > 0) {
      const prev = samples[(i - 1) % N];
      vDist += Math.hypot(s.pos.x - prev.pos.x, s.pos.y - prev.pos.y, s.pos.z - prev.pos.z);
    }

    const lx = s.pos.x - s.right.x * hw;
    const ly = s.pos.y;
    const lz = s.pos.z - s.right.z * hw;
    const rx = s.pos.x + s.right.x * hw;
    const ry = s.pos.y;
    const rz = s.pos.z + s.right.z * hw;

    roadPos.push(lx, ly, lz, rx, ry, rz);
    roadUvs.push(0, vDist / 26, 1, vDist / 26);

    // Sub-deck concrete retaining skirts drop 14m down so roads sit solidly on cliffside
    skirtPos.push(lx, ly - 0.1, lz, lx, ly - 15, lz, rx, ry - 0.1, rz, rx, ry - 15, rz);

    // Apex curb ribbon flush just above asphalt edge on corners
    const isCorner = Math.abs(s.curvature) > 0.004;
    const cw = isCorner ? 1.15 : 0.35;
    const clx = s.pos.x - s.right.x * (hw + cw);
    const crx = s.pos.x + s.right.x * (hw + cw);
    const clz = s.pos.z - s.right.z * (hw + cw);
    const crz = s.pos.z + s.right.z * (hw + cw);
    curbPos.push(clx, ly + 0.06, clz, lx, ly + 0.04, lz, rx, ry + 0.04, rz, crx, ry + 0.06, crz);
    curbUvs.push(0, vDist / 10, 1, vDist / 10, 0, vDist / 10, 1, vDist / 10);

    // Guardrail steel ribbon outside shoulder
    const gOff = hw + 1.05;
    const glx = s.pos.x - s.right.x * gOff;
    const glz = s.pos.z - s.right.z * gOff;
    const grx = s.pos.x + s.right.x * gOff;
    const grz = s.pos.z + s.right.z * gOff;
    railPos.push(glx, ly + 0.48, glz, glx, ly + 0.98, glz, grx, ry + 0.48, grz, grx, ry + 0.98, grz);

    if (i < segCount) {
      const a = i * 2;
      roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);

      const sa = i * 4;
      skirtIdx.push(sa, sa + 4, sa + 1, sa + 1, sa + 4, sa + 5);
      skirtIdx.push(sa + 2, sa + 3, sa + 6, sa + 3, sa + 7, sa + 6);

      const ca = i * 4;
      curbIdx.push(ca, ca + 1, ca + 4, ca + 1, ca + 5, ca + 4);
      curbIdx.push(ca + 2, ca + 3, ca + 6, ca + 3, ca + 7, ca + 6);

      const ra = i * 4;
      railIdx.push(ra, ra + 4, ra + 1, ra + 1, ra + 4, ra + 5);
      railIdx.push(ra + 2, ra + 3, ra + 6, ra + 3, ra + 7, ra + 6);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();
  const activeRoadTex = dirtTex ?? asphalt;
  const roadMat = new THREE.MeshStandardMaterial({
    map: activeRoadTex.map,
    roughnessMap: activeRoadTex.roughnessMap,
    bumpMap: activeRoadTex.bumpMap,
    bumpScale: isDirt ? 0.24 : 0.08,
    roughness: isDirt ? 0.97 : 0.85,
    metalness: isDirt ? 0.01 : 0.08,
    side: THREE.DoubleSide,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeo.setIndex(skirtIdx);
  skirtGeo.computeVertexNormals();
  const concreteMat = new THREE.MeshStandardMaterial({
    color: isDirt ? '#614a35' : '#4f565f',
    roughness: isDirt ? 0.98 : 0.9,
    metalness: isDirt ? 0.01 : 0.06,
    side: THREE.DoubleSide,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, concreteMat);
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);

  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
  curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
  curbGeo.setIndex(curbIdx);
  curbGeo.computeVertexNormals();
  const curbMesh = new THREE.Mesh(
    curbGeo,
    isDirt
      ? new THREE.MeshStandardMaterial({ color: '#6c5138', roughness: 0.98, metalness: 0.01, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.78, side: THREE.DoubleSide }),
  );
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setIndex(railIdx);
  railGeo.computeVertexNormals();
  const railMesh = new THREE.Mesh(
    railGeo,
    new THREE.MeshStandardMaterial({
      color: isDirt ? '#735032' : '#a8b2be',
      metalness: isDirt ? 0.04 : 0.72,
      roughness: isDirt ? 0.94 : 0.36,
      side: THREE.DoubleSide,
    }),
  );
  railMesh.castShadow = true;
  group.add(railMesh);

  // Guardrail posts & reflective amber edge markers (InstancedMesh!)
  const postStep = 4;
  const postPositions: THREE.Matrix4[] = [];
  const reflPositions: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < N; i += postStep) {
    const s = samples[i];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    for (const side of [-1, 1]) {
      const px = s.pos.x + s.right.x * side * (hw + 1.15);
      const pz = s.pos.z + s.right.z * side * (hw + 1.15);
      dummy.position.set(px, s.pos.y + 0.5, pz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postPositions.push(dummy.matrix.clone());

      if (i % (postStep * 2) === 0) {
        dummy.position.set(px, s.pos.y + 1.08, pz);
        dummy.updateMatrix();
        reflPositions.push(dummy.matrix.clone());
      }
    }
  }
  const postInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(isDirt ? 0.22 : 0.16, 1.1, isDirt ? 0.22 : 0.16),
    new THREE.MeshStandardMaterial({
      color: isDirt ? '#4f3521' : '#454e58',
      metalness: isDirt ? 0.03 : 0.6,
      roughness: isDirt ? 0.95 : 0.5,
    }),
    postPositions.length,
  );
  postPositions.forEach((m, idx) => postInst.setMatrixAt(idx, m));
  postInst.computeBoundingSphere();
  group.add(postInst);

  const reflMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
  const reflInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.24, 0.08), reflMat, reflPositions.length);
  reflPositions.forEach((m, idx) => reflInst.setMatrixAt(idx, m));
  reflInst.computeBoundingSphere();
  group.add(reflInst);

  // 3. Rock Tunnels & Suspension Viaduct Bridges
  const tunnelStripMat = new THREE.MeshBasicMaterial({ color: '#ffbb66' });
  tunnelLights.push(tunnelStripMat);
  const rockWallMat = new THREE.MeshStandardMaterial({
    map: rock.map,
    bumpMap: rock.bumpMap,
    bumpScale: 0.2,
    roughness: 0.9,
    color: '#636870',
    side: THREE.DoubleSide,
  });

  for (const feat of track.def.features) {
    if (feat.kind === 'tunnel') {
      const archGeo = new THREE.CylinderGeometry(hw + 2.2, hw + 2.2, 16, 14, 1, true, 0, Math.PI);
      archGeo.rotateZ(Math.PI / 2);
      archGeo.rotateY(Math.PI / 2);
      const step = 3;
      for (let i = Math.floor(feat.startT * (N - 1)); i <= Math.floor(feat.endT * (N - 1)); i += step) {
        const s = samples[i % N];
        const yaw = Math.atan2(s.tangent.x, s.tangent.z);
        const arch = new THREE.Mesh(archGeo, rockWallMat);
        arch.position.set(s.pos.x, s.pos.y - 0.5, s.pos.z);
        arch.rotation.y = yaw;
        arch.rotation.x = -s.pitch;
        group.add(arch);

        // Overhead warm amber sodium tunnel strip light
        const strip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.45), tunnelStripMat);
        strip.position.set(s.pos.x, s.pos.y + hw + 1.15, s.pos.z);
        strip.rotation.y = yaw;
        group.add(strip);
      }
    } else if (feat.kind === 'bridge') {
      const iStart = Math.floor(feat.startT * (N - 1));
      const iEnd = Math.floor(feat.endT * (N - 1));
      const bridgePierMat = new THREE.MeshStandardMaterial({
        color: isDirt ? '#6f655c' : '#64748b',
        roughness: 0.78,
        metalness: 0.18,
      });
      // Iconic vivid crimson-red suspension towers so the river bridge stands out from far away!
      const towerMat = new THREE.MeshStandardMaterial({
        color: isDirt ? '#c2410c' : '#dc2626',
        metalness: 0.58,
        roughness: 0.34,
      });
      const cableMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        metalness: 0.85,
        roughness: 0.25,
      });
      const deckRailMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        metalness: 0.45,
        roughness: 0.38,
      });

      const towerSamples: typeof samples = [];
      for (let i = iStart; i <= iEnd; i += 10) {
        const s = samples[i % N];
        const yaw = Math.atan2(s.tangent.x, s.tangent.z);
        // Solid concrete/stone piers anchored deep into the turquoise river bed
        const pier = new THREE.Mesh(new THREE.BoxGeometry(track.def.roadWidth + 2.4, 42, 3.6), bridgePierMat);
        pier.position.set(s.pos.x, s.pos.y - 21.2, s.pos.z);
        pier.rotation.y = yaw;
        group.add(pier);

        // Tall vibrant suspension towers with overhead portal cross-beams
        for (const side of [-1, 1]) {
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.9, 26, 2.2), towerMat);
          pylon.position.set(
            s.pos.x + s.right.x * side * (hw + 1.9),
            s.pos.y + 12.6,
            s.pos.z + s.right.z * side * (hw + 1.9),
          );
          pylon.rotation.y = yaw;
          group.add(pylon);

          // Glowing warm aviation beacon atop each tower
          const capGlow = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: '#ff9944',
              transparent: true,
              opacity: 0.85,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            }),
          );
          capGlow.position.set(
            s.pos.x + s.right.x * side * (hw + 1.9),
            s.pos.y + 26.2,
            s.pos.z + s.right.z * side * (hw + 1.9),
          );
          capGlow.scale.set(5.2, 5.2, 1);
          group.add(capGlow);
        }
        const crossTop = new THREE.Mesh(new THREE.BoxGeometry(track.def.roadWidth + 5.2, 1.8, 1.9), towerMat);
        crossTop.position.set(s.pos.x, s.pos.y + 23.5, s.pos.z);
        crossTop.rotation.y = yaw;
        group.add(crossTop);

        const crossMid = new THREE.Mesh(new THREE.BoxGeometry(track.def.roadWidth + 4.8, 1.1, 1.3), towerMat);
        crossMid.position.set(s.pos.x, s.pos.y + 15.2, s.pos.z);
        crossMid.rotation.y = yaw;
        group.add(crossMid);

        towerSamples.push(s);
      }

      // Connect suspension towers with gleaming horizontal main cables & deck safety trusses
      for (let k = 0; k < towerSamples.length - 1; k++) {
        const a = towerSamples[k];
        const b = towerSamples[k + 1];
        const dist = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y, b.pos.z - a.pos.z);
        const midX = (a.pos.x + b.pos.x) * 0.5;
        const midY = (a.pos.y + b.pos.y) * 0.5;
        const midZ = (a.pos.z + b.pos.z) * 0.5;
        const yaw = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
        for (const side of [-1, 1]) {
          const rx = (a.right.x + b.right.x) * 0.5 * side * (hw + 1.9);
          const rz = (a.right.z + b.right.z) * 0.5 * side * (hw + 1.9);
          const cable = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, dist + 0.8), cableMat);
          cable.position.set(midX + rx, midY + 21.8, midZ + rz);
          cable.rotation.y = yaw;
          group.add(cable);

          // High-visibility amber deck side truss beam marking the bridge span unmistakably
          const truss = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.35, dist + 0.8), deckRailMat);
          truss.position.set(midX + rx * 0.94, midY + 1.65, midZ + rz * 0.94);
          truss.rotation.y = yaw;
          group.add(truss);
        }
      }
    }
  }

  // 4. Higher-Resolution Multi-Biome Alpine Terrain (Slope- + Elevation-Aware, Zero Vertical Stripes!)
  const pad = 310;
  const terrW = spanX + pad * 2;
  const terrD = spanZ + pad * 2;
  const segs = 140;
  const terrGeo = new THREE.PlaneGeometry(terrW, terrD, segs, segs);
  terrGeo.rotateX(-Math.PI / 2);

  const riverY = getRiverSurfaceY(track);
  const tPos = terrGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const wx = tPos.getX(i) + cx;
    const wz = tPos.getZ(i) + cz;
    const { height } = getMountainTerrainHeight(track, wx, wz);
    tPos.setXYZ(i, wx, height, wz);
  }
  // Compute real vertex normals FIRST so coloring responds accurately to cliff steepness
  terrGeo.computeVertexNormals();
  const tNrm = terrGeo.attributes.normal as THREE.BufferAttribute;
  const tColors = new Float32Array(tPos.count * 3);

  // Rich, vibrant, high-contrast alpine palette (eliminates pale/washed-out terrain!)
  const colBed = new THREE.Color('#2c3d3f');
  const colBank = new THREE.Color(isDirt ? '#9b6d3c' : '#85775f');
  const colMeadow = new THREE.Color(isDirt ? '#3f7d28' : '#2e7d32');
  const colForest = new THREE.Color(isDirt ? '#1a5220' : '#164d24');
  const colGranite = new THREE.Color(isDirt ? '#785a43' : '#586370');
  const colSlate = new THREE.Color(isDirt ? '#423328' : '#323a45');
  const colSnow = new THREE.Color('#eef6ff');
  const cTmp = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const wx = tPos.getX(i);
    const wy = tPos.getY(i);
    const wz = tPos.getZ(i);
    const slope = tNrm.getY(i); // 1 = flat, 0 = vertical cliff
    const patch = 0.5 + 0.5 * Math.sin(wx * 0.025 + wz * 0.019) * Math.cos(wx * 0.013 - wz * 0.027);
    const elevFromMin = wy - track.bounds.minY;

    if (wy < riverY - 0.6) {
      cTmp.copy(colBed); // Wet river stones below water
    } else if (wy < riverY + 3.8 && slope > 0.62) {
      const f = Math.max(0, Math.min(1, (wy - (riverY - 0.6)) / 4.4));
      cTmp.copy(colBank).lerp(colForest, f); // Pebbled riverbank into green floor
    } else if (slope < 0.72) {
      // Exposed fractured granite & slate on steep mountainsides
      cTmp.copy(colSlate).lerp(colGranite, patch * 0.75 + Math.max(0, (slope - 0.4) * 0.5));
    } else if (elevFromMin > 125 && slope > 0.76) {
      // Snow-covered high alpine shoulders & summits
      const sf = Math.max(0, Math.min(1, (elevFromMin - 125) / 48));
      cTmp.copy(colGranite).lerp(colSnow, sf);
    } else if (elevFromMin > 78) {
      // Sub-alpine rock & moss transition
      const rf = Math.max(0, Math.min(1, (elevFromMin - 78) / 48));
      cTmp.copy(colMeadow).lerp(colGranite, rf);
    } else {
      // Rich pine forest floor blending into olive alpine meadows
      cTmp.copy(colForest).lerp(colMeadow, patch * 0.85);
    }

    tColors[i * 3] = cTmp.r;
    tColors[i * 3 + 1] = cTmp.g;
    tColors[i * 3 + 2] = cTmp.b;
  }
  terrGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));

  const terrainMesh = new THREE.Mesh(
    terrGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: grain.map,
      bumpMap: grain.bumpMap,
      bumpScale: 0.28,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 4b. Animated Shimmering Alpine River & Gorge Basin Water
  const riverMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunColor: { value: new THREE.Color(initialPreset.sunColor) },
      uSunDir: { value: new THREE.Vector3(...initialPreset.sunDir).normalize() },
      uDeepColor: { value: new THREE.Color('#025587') },
      uShallowColor: { value: new THREE.Color('#06b6d4') },
      uSkyColor: { value: new THREE.Color(initialPreset.skyHorizon) },
      uFogColor: { value: new THREE.Color(initialPreset.fogColor) },
      uFogDensity: { value: initialPreset.fogDensity },
      uDayFactor: { value: initialPreset.id === 'day' ? 1 : initialPreset.id === 'sunset' ? 0.72 : 0.34 },
      uCenter: { value: new THREE.Vector2(cx, cz) },
      uMaxRad: { value: Math.max(terrW, terrD) * 0.48 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vFogDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.08 + wp.z * 0.06 + uTime * 1.9) * 0.16;
        float w2 = cos(wp.x * 0.14 - wp.z * 0.11 - uTime * 2.4) * 0.11;
        wp.y += w1 + w2;
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uDayFactor;
      uniform vec2 uCenter;
      uniform float uMaxRad;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        vec2 p = vWorldPos.xz;
        float flow = uTime * 2.8;
        float r1 = sin(p.x * 0.24 + sin(p.y * 0.09) * 2.0 + flow * 0.5);
        float r2 = cos(p.y * 0.21 - p.x * 0.13 + flow * 0.75);
        float r3 = sin((p.x + p.y) * 0.42 + flow * 1.15);
        vec3 N = normalize(vec3((r1 + r3 * 0.4) * 0.18, 1.0, (r2 - r3 * 0.4) * 0.18));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);

        float shallow = 0.5 + 0.5 * sin(p.x * 0.03 + p.y * 0.024);
        vec3 baseCol = mix(uDeepColor, uShallowColor, shallow * 0.65) * (0.55 + 0.65 * uDayFactor);
        vec3 col = mix(baseCol, uSkyColor * (0.7 + 0.45 * uDayFactor), clamp(fresnel * 0.85, 0.0, 0.85));

        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 68.0) * (0.45 + 0.9 * uDayFactor);
        col += uSunColor * spec;

        // Subtle animated whitewater rapids/foam streaks
        float foam = smoothstep(0.76, 0.97, r1 * 0.45 + r2 * 0.4 + r3 * 0.35);
        col = mix(col, vec3(0.86, 0.94, 0.97) * (0.45 + 0.55 * uDayFactor), foam * 0.42);

        // Distance exponential fog matching the scene
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        float edgeFade = 1.0 - smoothstep(uMaxRad * 0.72, uMaxRad, length(p - uCenter));
        gl_FragColor = vec4(col, 0.9 * edgeFade);
        #include <colorspace_fragment>
      }
    `,
  });
  const waterGeo = new THREE.PlaneGeometry(terrW * 0.96, terrD * 0.96, 80, 80);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, riverMat);
  waterMesh.position.set(cx, riverY, cz);
  group.add(waterMesh);

  // 4c. Continuous Sculpted Jagged Alpine Horizon Ridge Ring (replaces cone peaks!)
  const ringR = span * 0.74 + 280;
  const ringSegs = 128;
  const ringRows = 10;
  const rPos: number[] = [];
  const rCols: number[] = [];
  const rIdx: number[] = [];
  for (let row = 0; row <= ringRows; row++) {
    const v = row / ringRows; // 0 = base, 1 = jagged ridge crest
    for (let s = 0; s <= ringSegs; s++) {
      const ang = (s / ringSegs) * Math.PI * 2;
      const ridgeH =
        180 +
        (1 - Math.abs(Math.sin(ang * 5.0 + 0.6))) * 155 +
        (1 - Math.abs(Math.sin(ang * 11.0 - 1.2))) * 88 +
        Math.cos(ang * 19.0 + 2.1) * 36;
      const rad = ringR + (1 - v) * 210 + Math.sin(ang * 7 + v * 2.5) * 42;
      const y = (track.bounds.minY - 65) + Math.pow(v, 0.85) * ridgeH;
      rPos.push(cx + Math.cos(ang) * rad, y, cz + Math.sin(ang) * rad);

      if (v > 0.64) {
        cTmp.copy(colGranite).lerp(colSnow, Math.min(1, (v - 0.64) / 0.22));
      } else if (v > 0.28) {
        cTmp.copy(colSlate).lerp(colGranite, (v - 0.28) / 0.36);
      } else {
        cTmp.copy(colForest).lerp(colSlate, v / 0.28);
      }
      rCols.push(cTmp.r, cTmp.g, cTmp.b);
    }
  }
  const stride = ringSegs + 1;
  for (let row = 0; row < ringRows; row++) {
    for (let s = 0; s < ringSegs; s++) {
      const i0 = row * stride + s;
      const i1 = i0 + 1;
      const i2 = i0 + stride + 1;
      const i3 = i0 + stride;
      rIdx.push(i0, i3, i1, i1, i3, i2);
    }
  }
  const ridgeGeo = new THREE.BufferGeometry();
  ridgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  ridgeGeo.setAttribute('color', new THREE.Float32BufferAttribute(rCols, 3));
  ridgeGeo.setIndex(rIdx);
  ridgeGeo.computeVertexNormals();
  const ridgeMesh = new THREE.Mesh(
    ridgeGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  group.add(ridgeMesh);

  // 5. Realistic Multi-Tiered Spruce & Pine Trees (Bark Trunks + 3-Layer Jagged Canopies!)
  const makeSpruceCanopyGeometry = (): THREE.BufferGeometry => {
    const pos: number[] = [];
    const idx: number[] = [];
    const tiers = [
      { yBase: 2.1, height: 4.5, rBottom: 3.1, rTop: 0.65, radSegs: 9, droop: 0.38 },
      { yBase: 4.6, height: 4.2, rBottom: 2.35, rTop: 0.45, radSegs: 9, droop: 0.3 },
      { yBase: 7.0, height: 3.8, rBottom: 1.55, rTop: 0.08, radSegs: 8, droop: 0.18 },
    ];
    let vOff = 0;
    for (let t = 0; t < tiers.length; t++) {
      const tr = tiers[t];
      const nSeg = tr.radSegs;
      // Top ring vertex/apex
      for (let s = 0; s <= nSeg; s++) {
        const a = (s / nSeg) * Math.PI * 2;
        const jag = 1 + (s % 2 === 0 ? 0.18 : -0.14);
        const bx = Math.cos(a) * tr.rBottom * jag;
        const bz = Math.sin(a) * tr.rBottom * jag;
        const by = tr.yBase - (s % 2 === 0 ? tr.droop : 0);
        const tx = Math.cos(a) * tr.rTop;
        const tz = Math.sin(a) * tr.rTop;
        const ty = tr.yBase + tr.height;
        pos.push(bx, by, bz, tx, ty, tz);
      }
      for (let s = 0; s < nSeg; s++) {
        const a = vOff + s * 2;
        idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
      vOff += (nSeg + 1) * 2;
      // Bottom underside cap ring so trees look solid when viewed from below on steep hills
      const centerIdx = pos.length / 3;
      pos.push(0, tr.yBase + 0.25, 0);
      for (let s = 0; s <= nSeg; s++) {
        const a = (s / nSeg) * Math.PI * 2;
        const jag = 1 + (s % 2 === 0 ? 0.18 : -0.14);
        pos.push(Math.cos(a) * tr.rBottom * jag, tr.yBase - (s % 2 === 0 ? tr.droop : 0), Math.sin(a) * tr.rBottom * jag);
      }
      for (let s = 0; s < nSeg; s++) {
        idx.push(centerIdx, centerIdx + 1 + s, centerIdx + 2 + s);
      }
      vOff = pos.length / 3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  // Organic displaced mossy alpine boulder geometry
  const makeBoulderGeometry = (): THREE.BufferGeometry => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const bump =
        1 +
        Math.sin(vx * 3.1 + vy * 2.4) * 0.16 +
        Math.cos(vz * 2.8 - vx * 1.9) * 0.14;
      p.setXYZ(i, vx * bump * 1.15, vy * bump * 0.72, vz * bump);
    }
    g.computeVertexNormals();
    return g;
  };

  const trunkMats: THREE.Matrix4[] = [];
  const canopyMats: THREE.Matrix4[] = [];
  const canopyCols: THREE.Color[] = [];
  const rockMats: THREE.Matrix4[] = [];
  const rockCols: THREE.Color[] = [];
  const shrubMats: THREE.Matrix4[] = [];
  const shrubCols: THREE.Color[] = [];

  for (let i = 0; i < N; i += 2) {
    const s = samples[i];
    if (isFeatureAt(track.def, s.t, 'tunnel') || isFeatureAt(track.def, s.t, 'bridge')) continue;
    for (const side of [-1, 1]) {
      const density = rand();
      const d = hw + 8.5 + rand() * 78;
      const tx = s.pos.x + s.right.x * side * d;
      const tz = s.pos.z + s.right.z * side * d;
      const { height, nearDist } = getMountainTerrainHeight(track, tx, tz);
      if (nearDist < hw + 6.5 || height < riverY + 0.8) continue;

      if (density < 0.66) {
        // Multi-tiered spruce/pine tree anchored 1.6m below terrain so slopes never float
        const sc = 0.82 + rand() * 1.25;
        const tall = sc * (0.9 + rand() * 0.4);
        const yaw = rand() * Math.PI * 2;
        const leanX = (rand() - 0.5) * 0.08;
        const leanZ = (rand() - 0.5) * 0.08;
        dummy.position.set(tx, height - 1.4, tz);
        dummy.rotation.set(leanX, yaw, leanZ);
        dummy.scale.set(sc, tall, sc);
        dummy.updateMatrix();
        canopyMats.push(dummy.matrix.clone());

        dummy.position.set(tx, height - 1.4 + 2.2 * tall, tz);
        dummy.scale.set(sc, tall, sc);
        dummy.updateMatrix();
        trunkMats.push(dummy.matrix.clone());

        // Rich vivid forest palette in true sRGB: deep emerald spruce, pine, cedar & golden autumn larch
        if (rand() < 0.16) {
          canopyCols.push(new THREE.Color().setHSL(0.08 + rand() * 0.05, 0.88, 0.48 + rand() * 0.1, THREE.SRGBColorSpace));
        } else {
          canopyCols.push(new THREE.Color().setHSL(0.32 + rand() * 0.08, 0.66 + rand() * 0.16, 0.22 + rand() * 0.13, THREE.SRGBColorSpace));
        }
      } else if (density < 0.86) {
        // Organic mossy boulder
        const rs = 1.2 + rand() * 3.6;
        dummy.position.set(tx, height + rs * 0.18, tz);
        dummy.rotation.set(rand() * 0.6, rand() * Math.PI, rand() * 0.6);
        dummy.scale.set(rs * (0.9 + rand() * 0.4), rs * (0.65 + rand() * 0.35), rs);
        dummy.updateMatrix();
        rockMats.push(dummy.matrix.clone());
        rockCols.push(new THREE.Color().setHSL(0.55 + rand() * 0.05, 0.14, 0.34 + rand() * 0.14, THREE.SRGBColorSpace));
      } else {
        // Lush alpine shrub cluster lining slopes & roadsides
        const bs = 0.7 + rand() * 1.1;
        dummy.position.set(tx, height + bs * 0.28, tz);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(bs * 1.35, bs * 0.72, bs * 1.15);
        dummy.updateMatrix();
        shrubMats.push(dummy.matrix.clone());
        shrubCols.push(new THREE.Color().setHSL(0.3 + rand() * 0.08, 0.62, 0.26 + rand() * 0.12, THREE.SRGBColorSpace));
      }
    }
  }

  // Scatter wet smooth riverbank boulders along the shoreline
  for (let b = 0; b < 90; b++) {
    const bx = cx + (rand() - 0.5) * terrW * 0.72;
    const bz = cz + (rand() - 0.5) * terrD * 0.72;
    const { height, nearDist } = getMountainTerrainHeight(track, bx, bz);
    if (nearDist < hw + 10 || height < riverY - 1.2 || height > riverY + 2.4) continue;
    const rs = 1.4 + rand() * 3.2;
    dummy.position.set(bx, height + rs * 0.1, bz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
    dummy.scale.set(rs * 1.3, rs * 0.58, rs * 1.1);
    dummy.updateMatrix();
    rockMats.push(dummy.matrix.clone());
    rockCols.push(new THREE.Color('#4a5054'));
  }

  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.18, 0.36, 4.8, 7),
    new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.96, metalness: 0.02 }),
    trunkMats.length,
  );
  trunkMats.forEach((m, i) => trunkInst.setMatrixAt(i, m));
  trunkInst.computeBoundingSphere();
  group.add(trunkInst);

  const canopyInst = new THREE.InstancedMesh(
    makeSpruceCanopyGeometry(),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0.02 }),
    canopyMats.length,
  );
  canopyMats.forEach((m, i) => {
    canopyInst.setMatrixAt(i, m);
    canopyInst.setColorAt(i, canopyCols[i]);
  });
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;
  canopyInst.computeBoundingSphere();
  group.add(canopyInst);

  const boulderGeo = makeBoulderGeometry();
  const boulderInst = new THREE.InstancedMesh(
    boulderGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.94, metalness: 0.03 }),
    rockMats.length,
  );
  rockMats.forEach((m, i) => {
    boulderInst.setMatrixAt(i, m);
    boulderInst.setColorAt(i, rockCols[i]);
  });
  boulderInst.receiveShadow = true;
  boulderInst.computeBoundingSphere();
  group.add(boulderInst);

  const shrubInst = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1.15, 1),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.93 }),
    shrubMats.length,
  );
  shrubMats.forEach((m, i) => {
    shrubInst.setMatrixAt(i, m);
    shrubInst.setColorAt(i, shrubCols[i]);
  });
  shrubInst.computeBoundingSphere();
  group.add(shrubInst);

  // 6. Vibrant Glowing Street Lamps (warm amber lanterns on Kacha Rasta!)
  const poleMat = new THREE.MeshStandardMaterial({
    color: isDirt ? '#4a2e16' : '#2d3748',
    metalness: isDirt ? 0.08 : 0.76,
    roughness: isDirt ? 0.9 : 0.36,
  });
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffea70' });
  const lampStep = isDirt ? 24 : 20;
  for (let i = 0; i < N; i += lampStep) {
    const s = samples[i];
    if (isFeatureAt(track.def, s.t, 'tunnel')) continue;
    const side = (Math.floor(i / lampStep) % 2 === 0) ? 1 : -1;
    const lx = s.pos.x + s.right.x * side * (hw + 1.9);
    const lz = s.pos.z + s.right.z * side * (hw + 1.9);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(isDirt ? 0.14 : 0.11, isDirt ? 0.19 : 0.15, isDirt ? 5.6 : 7.6, 6), poleMat);
    pole.position.set(lx, s.pos.y + (isDirt ? 2.8 : 3.8), lz);
    group.add(pole);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.42), bulbMat);
    bulb.position.set(lx - s.right.x * side * 0.9, s.pos.y + (isDirt ? 5.5 : 7.5), lz - s.right.z * side * 0.9);
    group.add(bulb);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#ffaa33',
      transparent: true,
      opacity: Math.min(0.95, 0.62 * initialPreset.lampGlow),
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(bulb.position.x, bulb.position.y - 0.15, bulb.position.z);
    halo.scale.set(12.5, 12.5, 1);
    group.add(halo);
    lampHalos.push({ mat: haloMat, baseOpacity: 0.62 });
  }

  // 6b. High-Visibility Reflective Yellow/Black Hairpin Chevron Signs on Sharp Turns!
  const chevronMat = new THREE.MeshBasicMaterial({ map: chevronTex, side: THREE.DoubleSide });
  const signPostMat = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.65, roughness: 0.45 });
  for (let i = 0; i < N; i += 8) {
    const s = samples[i];
    if (isFeatureAt(track.def, s.t, 'tunnel') || Math.abs(s.curvature) < 0.0085) continue;
    // Place chevrons along the OUTSIDE curve facing oncoming drivers
    const outsideSide = s.curvature > 0 ? -1 : 1;
    const sx = s.pos.x + s.right.x * outsideSide * (hw + 2.3);
    const sz = s.pos.z + s.right.z * outsideSide * (hw + 2.3);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), signPostMat);
    sp.position.set(sx, s.pos.y + 1.1, sz);
    group.add(sp);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), chevronMat);
    board.position.set(sx, s.pos.y + 2.25, sz);
    board.rotation.y = yaw + Math.PI;
    // Flip arrow direction so it points clearly into the turn
    if (s.curvature < 0) board.scale.x = -1;
    group.add(board);
  }

  // 6c. Playable Track Hazards (Snowdrifts for the Plow, Mud Pits, Loose Rocks & Washboard!)
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#f0f8ff',
    emissive: '#cce5ff',
    emissiveIntensity: 0.18,
    roughness: 0.72,
    metalness: 0.04,
  });
  const mudMat = new THREE.MeshStandardMaterial({
    color: '#2e1a0c',
    roughness: 0.18,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const hazardRockMat = new THREE.MeshStandardMaterial({
    color: '#5a5047',
    roughness: 0.94,
    metalness: 0.04,
  });
  const washMat = new THREE.MeshStandardMaterial({
    color: '#5c381c',
    roughness: 0.96,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const hazards = getTrackHazards(track);
  for (const h of hazards) {
    const s = sampleTrackAt(track, h.t);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    if (h.kind === 'snowdrift') {
      const hg = new THREE.Group();
      hg.position.set(h.x, h.y + 0.04, h.z);
      hg.rotation.y = yaw;
      // Sculpted layered snowdrift mound bank inviting the player to plow through it!
      const mainMound = new THREE.Mesh(
        new THREE.SphereGeometry(1, 14, 10),
        snowMat,
      );
      mainMound.scale.set(h.width * 0.52, h.height * 0.92, h.depth * 0.5);
      mainMound.position.y = h.height * 0.18;
      hg.add(mainMound);
      for (const ox of [-0.28, 0.28]) {
        const sub = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), snowMat);
        sub.scale.set(h.width * 0.28, h.height * 0.65, h.depth * 0.42);
        sub.position.set(h.width * ox, h.height * 0.12, (ox > 0 ? 0.4 : -0.4));
        hg.add(sub);
      }
      group.add(hg);
      snowdriftMeshes.set(h.id, hg);
    } else if (h.kind === 'mud') {
      const mudPatch = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.08, 16), mudMat);
      mudPatch.scale.set(h.width * 0.52, 1, h.depth * 0.54);
      mudPatch.position.set(h.x, h.y + 0.04, h.z);
      mudPatch.rotation.y = yaw;
      group.add(mudPatch);
    } else if (h.kind === 'washboard') {
      for (let ri = -3; ri <= 3; ri++) {
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(h.width, 0.16, 0.55), washMat);
        ridge.position.set(
          h.x + s.tangent.x * ri * 1.15,
          h.y + 0.04,
          h.z + s.tangent.z * ri * 1.15,
        );
        ridge.rotation.y = yaw;
        group.add(ridge);
      }
    } else if (h.kind === 'rock') {
      const rockMesh = new THREE.Mesh(boulderGeo, hazardRockMat);
      rockMesh.scale.set(h.width * 0.52, h.height * 0.62, h.depth * 0.54);
      rockMesh.position.set(h.x, h.y + h.height * 0.34, h.z);
      rockMesh.rotation.set(0.3, yaw + h.id, 0.2);
      group.add(rockMesh);
    }
  }

  // 7. Start & Finish Gantry Arches + Grandstands
  const buildGantry = (tPosVal: number, tex: THREE.Texture) => {
    const s = sampleTrackAt(track, tPosVal);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    const g = new THREE.Group();
    g.position.set(s.pos.x, s.pos.y, s.pos.z);
    g.rotation.y = yaw;

    const frameMat = new THREE.MeshStandardMaterial({
      color: isDirt ? '#593d26' : '#1f2937',
      metalness: isDirt ? 0.04 : 0.72,
      roughness: isDirt ? 0.92 : 0.34,
    });
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8.6, 0.8), frameMat);
      col.position.set(side * (hw + 1.4), 4.3, 0);
      col.castShadow = true;
      g.add(col);
    }
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(track.def.roadWidth + 3.6, 2.5, 0.9),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, emissive: '#1e293b', emissiveIntensity: 0.3 }),
    );
    board.position.set(0, 7.6, 0);
    g.add(board);

    // Checkered tarmac stripe (dusty chalk line on dirt trail)
    const lineMat = new THREE.MeshBasicMaterial({
      color: isDirt ? '#c8b28e' : '#f8fafc',
      transparent: isDirt,
      opacity: isDirt ? 0.55 : 1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(track.def.roadWidth - 0.8, isDirt ? 0.9 : 1.4), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.04, 0);
    g.add(line);

    group.add(g);
  };

  buildGantry(track.def.isLoop ? 0 : 0.015, startBannerTex);
  if (!track.def.isLoop) {
    buildGantry(0.992, finishBannerTex);
  }

  // Sparkling valley city lights far below for Night/Sunset immersion
  const cityCount = 260;
  const cityPos = new Float32Array(cityCount * 3);
  for (let i = 0; i < cityCount; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = 280 + rand() * 340;
    cityPos[i * 3] = cx + Math.cos(ang) * dist;
    cityPos[i * 3 + 1] = track.bounds.minY - 45 + (rand() - 0.5) * 20;
    cityPos[i * 3 + 2] = cz + Math.sin(ang) * dist;
  }
  const cityGeo = new THREE.BufferGeometry();
  cityGeo.setAttribute('position', new THREE.BufferAttribute(cityPos, 3));
  const valleyLights = new THREE.Points(
    cityGeo,
    new THREE.PointsMaterial({ color: '#ffcf7a', size: 4.0, transparent: true, opacity: 0.85, fog: true }),
  );
  valleyLights.visible = initialPreset.id !== 'day';
  group.add(valleyLights);

  const applyTimeOfDay = (preset: TimeOfDayPreset) => {
    skyMat.uniforms.uTop.value.set(preset.skyTop);
    skyMat.uniforms.uHorizon.value.set(preset.skyHorizon);
    riverMat.uniforms.uSunColor.value.set(preset.sunColor);
    riverMat.uniforms.uSunDir.value.set(...preset.sunDir).normalize();
    riverMat.uniforms.uSkyColor.value.set(preset.skyHorizon);
    riverMat.uniforms.uFogColor.value.set(preset.fogColor);
    riverMat.uniforms.uFogDensity.value = preset.fogDensity;
    riverMat.uniforms.uDayFactor.value = preset.id === 'day' ? 1 : preset.id === 'sunset' ? 0.72 : 0.34;
    stars.visible = preset.showStars;
    valleyLights.visible = preset.id !== 'day';
    for (const lh of lampHalos) {
      lh.mat.opacity = Math.min(0.95, lh.baseOpacity * preset.lampGlow);
    }
    tunnelStripMat.color.set(preset.id === 'night' ? '#ffcc66' : '#ffdf99');
  };

  const update = (elapsed: number) => {
    riverMat.uniforms.uTime.value = elapsed;
  };

  const resetHazards = () => {
    for (const hg of snowdriftMeshes.values()) {
      hg.visible = true;
      hg.scale.set(1, 1, 1);
    }
  };

  return {
    group,
    skyMat,
    stars,
    valleyLights,
    lampHalos,
    tunnelLights,
    snowdriftMeshes,
    resetHazards,
    applyTimeOfDay,
    update,
    dispose: () => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        } else if (obj instanceof THREE.Sprite) {
          obj.material.dispose();
        }
      });
      texturesToDispose.forEach((t) => t.dispose());
    },
  };
}
