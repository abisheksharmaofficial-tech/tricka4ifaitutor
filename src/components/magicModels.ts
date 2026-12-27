import * as THREE from 'three';
import type { MagicModelFormId } from '../data/tutorPersonas';

export interface MagicModelHandle {
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  update: (elapsed: number, speechAmp: number) => void;
}

function buildStarfieldPoints(
  count: number,
  radiusMin: number,
  radiusMax: number,
  colorHex: number,
  size = 0.022
): THREE.Points {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2 * Math.PI;
    const phi = Math.acos(2 * v - 1);
    const r = radiusMin + Math.random() * (radiusMax - radiusMin);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi) * 0.85;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: colorHex,
    size,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

export function buildMagic3DModel(formId: Exclude<MagicModelFormId, 'cyber_bot'>): MagicModelHandle {
  const group = new THREE.Group();
  group.name = `magic_${formId}`;

  const palette =
    formId === 'astrolabe'
      ? { core: 0xf59e0b, accent: 0x38bdf8, metal: 0xe2b866, aura: 0xfbbf24 }
      : formId === 'prism_core'
        ? { core: 0x34d399, accent: 0x22d3ee, metal: 0xcbd5e1, aura: 0x6ee7b7 }
        : { core: 0x818cf8, accent: 0x38bdf8, metal: 0x94a3b8, aura: 0xa5b4fc };

  const coreMat = new THREE.MeshStandardMaterial({
    color: palette.core,
    emissive: palette.core,
    emissiveIntensity: 0.85,
    roughness: 0.12,
    metalness: 0.4,
    transparent: true,
    opacity: 0.92,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: palette.accent,
    emissive: palette.core,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.15,
    transmission: 0.55,
    thickness: 0.4,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    emissive: palette.accent,
    emissiveIntensity: 0.7,
    roughness: 0.2,
    metalness: 0.75,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: palette.metal,
    roughness: 0.22,
    metalness: 0.92,
  });

  // Layered studio pedestal aura
  const pedestalGroup = new THREE.Group();
  pedestalGroup.position.y = 0.06;
  const baseOuter = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.012, 16, 72), metalMat);
  baseOuter.rotation.x = Math.PI / 2;
  const baseInner = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.01, 14, 64), accentMat);
  baseInner.rotation.x = Math.PI / 2;
  const baseDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 48),
    new THREE.MeshBasicMaterial({
      color: palette.aura,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  baseDisc.rotation.x = -Math.PI / 2;
  pedestalGroup.add(baseOuter, baseInner, baseDisc);
  group.add(pedestalGroup);

  const center = new THREE.Group();
  center.position.y = 1.1;
  group.add(center);

  // Subtle ambient starfield around companion
  const starfield = buildStarfieldPoints(150, 0.45, 0.92, palette.aura, 0.022);
  center.add(starfield);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.016, 16, 96), metalMat);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.012, 16, 96), accentMat);
  const ringC = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.01, 14, 80), metalMat);
  const satellites: THREE.Object3D[] = [];
  const petals: THREE.Mesh[] = [];

  if (formId === 'arcane_orb') {
    // Neural Constellation Core: glowing inner nucleus + glass faceted shell + orbital light ribbons
    const innerCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 3), coreMat);
    innerCore.userData.touchZone = 'head';
    center.add(innerCore);

    const glassShell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.29, 2), glassMat);
    glassShell.userData.touchZone = 'head';
    center.add(glassShell);

    const lattice = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.34, 1),
      new THREE.MeshBasicMaterial({
        color: palette.accent,
        wireframe: true,
        transparent: true,
        opacity: 0.24,
      })
    );
    center.add(lattice);

    ringA.rotation.set(Math.PI / 2.6, 0.25, 0);
    ringB.rotation.set(-Math.PI / 3.2, Math.PI / 3, 0.2);
    center.add(ringA, ringB);

    // 8 luminous constellation nodes
    const nodeGeo = new THREE.SphereGeometry(0.032, 16, 16);
    const haloGeo = new THREE.TorusGeometry(0.055, 0.005, 8, 24);
    for (let i = 0; i < 8; i++) {
      const satGroup = new THREE.Group();
      const node = new THREE.Mesh(nodeGeo, i % 2 === 0 ? accentMat : coreMat);
      node.userData.touchZone = 'body';
      const tinyHalo = new THREE.Mesh(haloGeo, metalMat);
      satGroup.add(node, tinyHalo);
      center.add(satGroup);
      satellites.push(satGroup);
    }
  } else if (formId === 'astrolabe') {
    // Celestial Astrolabe: radiant sun-core + 3 beveled golden meridian rings + orbiting moons
    const starCore = new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 32), coreMat);
    starCore.userData.touchZone = 'head';
    center.add(starCore);

    const corona = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 24), glassMat);
    corona.userData.touchZone = 'head';
    center.add(corona);

    ringA.rotation.set(0.42, 0.22, 0);
    ringB.rotation.set(-0.72, 0.88, 0.24);
    ringC.rotation.set(1.18, -0.45, 0.52);
    center.add(ringA, ringB, ringC);

    // Decorative degree ticks on outer ring
    const tickGeo = new THREE.BoxGeometry(0.012, 0.045, 0.012);
    for (let t = 0; t < 16; t++) {
      const angle = (t * Math.PI * 2) / 16;
      const tick = new THREE.Mesh(tickGeo, metalMat);
      tick.position.set(Math.cos(angle) * 0.56, Math.sin(angle) * 0.56, 0);
      tick.rotation.z = angle + Math.PI / 2;
      ringB.add(tick);
    }

    const moonGeo = new THREE.SphereGeometry(0.038, 16, 16);
    for (let i = 0; i < 5; i++) {
      const moon = new THREE.Mesh(moonGeo, i % 2 === 0 ? accentMat : metalMat);
      moon.userData.touchZone = 'body';
      center.add(moon);
      satellites.push(moon);
    }
  } else {
    // prism_core -> Bioluminescent Crystal Lotus: sculpted dual-tier lotus petals + floating central crystal
    const centralCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), coreMat);
    centralCrystal.scale.set(0.78, 1.55, 0.78);
    centralCrystal.position.y = 0.08;
    centralCrystal.userData.touchZone = 'head';
    center.add(centralCrystal);

    const outerCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glassMat);
    outerCrystal.scale.set(0.84, 1.65, 0.84);
    outerCrystal.position.y = 0.08;
    outerCrystal.userData.touchZone = 'head';
    center.add(outerCrystal);

    // Sculpted lotus petals (inner 8 + outer 8)
    const petalGeo = new THREE.ConeGeometry(0.095, 0.34, 6);
    petalGeo.scale(1.0, 1.0, 0.36);
    for (let tier = 0; tier < 2; tier++) {
      const count = 8;
      const radius = tier === 0 ? 0.22 : 0.34;
      const tilt = tier === 0 ? 0.65 : 1.08;
      const yOffset = tier === 0 ? -0.05 : -0.14;
      for (let i = 0; i < count; i++) {
        const angle = (i * Math.PI * 2) / count + tier * (Math.PI / count);
        const petal = new THREE.Mesh(petalGeo, tier === 0 ? glassMat : accentMat);
        petal.position.set(Math.cos(angle) * radius, yOffset, Math.sin(angle) * radius);
        petal.rotation.y = -angle + Math.PI / 2;
        petal.rotation.x = tilt;
        petal.userData.touchZone = 'body';
        center.add(petal);
        petals.push(petal);
      }
    }

    ringA.rotation.x = Math.PI / 2;
    ringA.position.y = -0.18;
    center.add(ringA);

    const sparkGeo = new THREE.OctahedronGeometry(0.032, 0);
    for (let i = 0; i < 6; i++) {
      const spark = new THREE.Mesh(sparkGeo, accentMat);
      spark.userData.touchZone = 'body';
      center.add(spark);
      satellites.push(spark);
    }
  }

  return {
    group,
    coreMat,
    accentMat,
    update(elapsed: number, speechAmp: number) {
      const floatY = Math.sin(elapsed * 1.6) * 0.055;
      center.position.y = 1.1 + floatY;
      const pulse = 1 + Math.sin(elapsed * 2.6) * 0.025 + speechAmp * 0.13;
      center.scale.setScalar(pulse);
      coreMat.emissiveIntensity = 0.72 + speechAmp * 1.25;
      accentMat.emissiveIntensity = 0.58 + speechAmp * 0.95;

      starfield.rotation.y = elapsed * 0.14;
      starfield.rotation.x = Math.sin(elapsed * 0.2) * 0.08;
      baseInner.rotation.z = elapsed * 0.4;
      baseOuter.rotation.z = -elapsed * 0.22;

      ringA.rotation.z = elapsed * 0.52;
      ringA.rotation.y = elapsed * 0.28;
      ringB.rotation.x = -elapsed * 0.42;
      ringB.rotation.z = elapsed * 0.34;
      ringC.rotation.y = elapsed * 0.72;

      petals.forEach((petal, idx) => {
        const tier = idx < 8 ? 0 : 1;
        const baseTilt = tier === 0 ? 0.65 : 1.08;
        petal.rotation.x = baseTilt + Math.sin(elapsed * 2.2 + idx * 0.5) * 0.06 + speechAmp * 0.14;
      });

      satellites.forEach((sat, idx) => {
        const angle = elapsed * (0.78 + (idx % 3) * 0.1) + (idx * Math.PI * 2) / satellites.length;
        const radius = formId === 'prism_core' ? 0.52 : 0.6;
        sat.position.set(
          Math.cos(angle) * radius,
          Math.sin(angle * 1.5 + idx) * 0.18,
          Math.sin(angle) * radius
        );
        sat.rotation.y = elapsed * 1.4 + idx;
        sat.rotation.x = elapsed * 0.9 + idx;
      });
    },
  };
}
