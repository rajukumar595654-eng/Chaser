import * as THREE from 'three';
import { TextureBundle } from './textures';
import { CollectibleKind, KickItemKind, ObstacleKind } from './types';

function makeContactShadow(shadowTex: THREE.Texture, radiusX: number, radiusZ: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  mesh.renderOrder = 1;
  return mesh;
}

export interface HumanRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  contactShadow: THREE.Mesh;
  bagProp?: THREE.Group;
}

export function createHandbagMesh(): THREE.Group {
  const bag = new THREE.Group();
  const pinkLeather = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.35,
    metalness: 0.08,
  });
  const goldClasp = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.18,
    metalness: 0.88,
  });

  // Rounded handbag body using Capsule/Cylinder + sculpted flap
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.18, 8, 14), pinkLeather);
  body.rotation.z = Math.PI / 2;
  body.scale.set(1.0, 1.0, 0.58);
  body.castShadow = true;

  const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), goldClasp);
  clasp.position.set(0, 0.04, 0.09);

  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 16, Math.PI), goldClasp);
  strap.position.y = 0.11;

  bag.add(body, clasp, strap);
  return bag;
}

// Sculpted realistic human head with eyes, iris, eyebrows, nose, mouth & ears
function buildSculptedHead(
  skinMat: THREE.Material,
  hairMat: THREE.Material,
  opts: { masked?: boolean; bindi?: boolean; longHair?: boolean },
): THREE.Group {
  const headGroup = new THREE.Group();

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.16, 12), skinMat);
  neck.position.y = 0.06;
  headGroup.add(neck);

  // Smooth oval skull + jaw
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 16), skinMat);
  cranium.scale.set(0.92, 1.12, 0.96);
  cranium.position.y = 0.28;
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Ears
  [-0.19, 0.19].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    ear.scale.set(0.45, 1.1, 0.75);
    ear.position.set(ex, 0.27, -0.01);
    headGroup.add(ear);
  });

  // Sculpted Nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.085, 8), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.26, 0.21);
  headGroup.add(nose);

  // Eyes (Whites + Dark Irises + Eyebrows)
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x1e1b18 });
  [-0.072, 0.072].forEach((ex, i) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), scleraMat);
    sclera.scale.set(1.1, 0.78, 0.55);
    sclera.position.set(ex, 0.31, 0.18);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), irisMat);
    iris.position.set(ex, 0.31, 0.198);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.055, 4, 6), hairMat);
    brow.rotation.z = Math.PI / 2 + (i === 0 ? 0.1 : -0.1);
    brow.position.set(ex, 0.365, 0.185);

    headGroup.add(sclera, iris, brow);
  });

  if (opts.masked) {
    // Sleek black burglar balaclava / mask covering full head & back of neck with eye opening
    const maskMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.62 });
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.222, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      maskMat,
    );
    hood.scale.set(0.94, 1.12, 0.98);
    hood.position.y = 0.29;
    const backHood = new THREE.Mesh(
      new THREE.SphereGeometry(0.222, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      maskMat,
    );
    backHood.scale.set(0.94, 1.05, 0.98);
    backHood.position.set(0, 0.26, -0.02);
    backHood.rotation.x = -Math.PI * 0.45;
    const lowerMask = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.145, 0.22, 16), maskMat);
    lowerMask.position.set(0, 0.16, 0.01);
    const bridgeMask = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.06), maskMat);
    bridgeMask.position.set(0, 0.31, 0.19);
    headGroup.add(hood, backHood, lowerMask, bridgeMask);
  } else {
    // Natural smiling lips
    const mouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.011, 6, 12, Math.PI),
      new THREE.MeshStandardMaterial({ color: opts.longHair ? 0xbe185d : 0x9f4a3d, roughness: 0.45 }),
    );
    mouth.rotation.x = Math.PI;
    mouth.position.set(0, 0.19, 0.185);
    headGroup.add(mouth);

    if (opts.bindi) {
      const bindi = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xdc2626 }),
      );
      bindi.position.set(0, 0.365, 0.195);
      headGroup.add(bindi);
    }

    // Natural layered hair
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.224, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hairMat,
    );
    crown.scale.set(0.95, 1.12, 1.02);
    crown.position.set(0, 0.3, -0.02);
    crown.rotation.x = -0.22;
    headGroup.add(crown);

    if (opts.longHair) {
      // Long flowing dark Indian hair cascading down back & shoulders
      const backHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.42, 8, 12), hairMat);
      backHair.position.set(0, 0.04, -0.17);
      backHair.rotation.x = 0.18;
      const sideL = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.26, 6, 8), hairMat);
      sideL.position.set(-0.17, 0.14, -0.02);
      const sideR = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.26, 6, 8), hairMat);
      sideR.position.set(0.17, 0.14, -0.02);
      headGroup.add(backHair, sideL, sideR);
    } else {
      // Natural styled short male hair volume + clean back taper visible from chase camera
      const hairQuiff = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), hairMat);
      hairQuiff.scale.set(1.2, 0.6, 1.15);
      hairQuiff.position.set(0, 0.47, 0.06);
      hairQuiff.rotation.x = -0.25;
      const backFade = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.1, 8, 12), hairMat);
      backFade.scale.set(1.02, 0.9, 0.55);
      backFade.position.set(0, 0.24, -0.13);
      headGroup.add(hairQuiff, backFade);
    }
  }

  return headGroup;
}

// Articulated 2-segment human limbs (Shoulder -> Elbow -> Hand, Hip -> Knee -> Foot)
function buildLimbs(
  torsoGroup: THREE.Group,
  sleeveMat: THREE.Material,
  skinMat: THREE.Material,
  pantsMat: THREE.Material,
  shoeMat: THREE.Material,
  opts: { shoulderX: number; hipX: number; sleeveLen: number; skirtMode?: boolean },
) {
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * opts.shoulderX, 0.56, 0);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.2, 6, 10), sleeveMat);
    upperArm.position.y = -0.12;
    upperArm.castShadow = true;

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 6, 10), skinMat);
    forearm.position.y = -0.13;
    forearm.castShadow = true;

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), skinMat);
    hand.position.y = -0.28;

    elbow.add(forearm, hand);
    shoulder.add(upperArm, elbow);
    torsoGroup.add(shoulder);
    return { shoulder, elbow };
  };

  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * opts.hipX, 0.88, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.28, 6, 12), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;

    const knee = new THREE.Group();
    knee.position.y = -0.42;

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 6, 12), pantsMat);
    shin.position.y = -0.19;
    shin.castShadow = true;

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.14, 6, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.41, 0.07);
    shoe.castShadow = true;

    knee.add(shin, shoe);
    hip.add(thigh, knee);
    return { hip, knee };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  return { leftArm, rightArm, leftLeg, rightLeg };
}

// Sculpted Lathe torso with subtle cloth fold ripples (slim human silhouette, zero boxy cubes!)
function createTorsoGeometry(bottomR: number, waistR: number, chestR: number, height: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = t * height;
    // Waist curve + subtle fabric fold ripple
    const baseR =
      t < 0.35
        ? THREE.MathUtils.lerp(bottomR, waistR, t / 0.35)
        : THREE.MathUtils.lerp(waistR, chestR, (t - 0.35) / 0.65);
    const fold = Math.sin(t * Math.PI * 5) * 0.008;
    pts.push(new THREE.Vector2(Math.max(0.02, baseR + fold), y));
  }
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.scale(1.18, 1, 0.78); // natural human shoulder-to-chest oval!
  return geo;
}

// 1. REALISTIC SLIM INDIAN BOY (T-shirt + Jeans + Natural Hair)
export function createBoyModel(textures: TextureBundle): HumanRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd5966c, roughness: 0.46, metalness: 0.02 });
  const tshirtMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.68 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.74 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.78 });

  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.86;
  bodyPivot.add(torsoGroup);

  const torsoGeo = createTorsoGeometry(0.21, 0.19, 0.24, 0.66);
  const torsoMesh = new THREE.Mesh(torsoGeo, tshirtMat);
  torsoMesh.castShadow = true;
  torsoGroup.add(torsoMesh);

  // Crew neck collar trim
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 8, 16), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.66;
  torsoGroup.add(collar);

  // Pelvis / Jeans waist
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), jeansMat);
  pelvis.scale.set(1.12, 0.65, 0.78);
  pelvis.position.y = 0.88;
  bodyPivot.add(pelvis);

  const headGroup = buildSculptedHead(skinMat, hairMat, { longHair: false });
  headGroup.position.y = 0.66;
  torsoGroup.add(headGroup);

  const limbs = buildLimbs(torsoGroup, tshirtMat, skinMat, jeansMat, shoeMat, {
    shoulderX: 0.3,
    hipX: 0.13,
    sleeveLen: 0.2,
  });
  bodyPivot.add(limbs.leftLeg.hip, limbs.rightLeg.hip);

  const contactShadow = makeContactShadow(textures.contactShadow, 0.58, 0.58);
  group.add(contactShadow);

  return {
    group,
    bodyPivot,
    torsoGroup,
    headGroup,
    leftShoulder: limbs.leftArm.shoulder,
    leftElbow: limbs.leftArm.elbow,
    rightShoulder: limbs.rightArm.shoulder,
    rightElbow: limbs.rightArm.elbow,
    leftHip: limbs.leftLeg.hip,
    leftKnee: limbs.leftLeg.knee,
    rightHip: limbs.rightLeg.hip,
    rightKnee: limbs.rightLeg.knee,
    contactShadow,
  };
}

// 2. REALISTIC INDIAN GIRLFRIEND (Long Hair + Salwar Kameez + Dupatta + Handbag)
export function createGirlfriendModel(textures: TextureBundle): HumanRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.44 });
  const kurtiMat = new THREE.MeshStandardMaterial({ color: 0xdb2777, roughness: 0.65 });
  const dupattaMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const salwarMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 });
  const sandalMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72 });

  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.84;
  bodyPivot.add(torsoGroup);

  // Sculpted flared Indian Kurti
  const kurtiGeo = createTorsoGeometry(0.27, 0.17, 0.21, 0.64);
  const kurtiMesh = new THREE.Mesh(kurtiGeo, kurtiMat);
  kurtiMesh.castShadow = true;
  torsoGroup.add(kurtiMesh);

  // Flowing draped Dupatta across shoulder
  const dupatta = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 18), dupattaMat);
  dupatta.scale.set(0.95, 1.35, 0.72);
  dupatta.rotation.set(0.25, 0.4, 0.55);
  dupatta.position.set(0, 0.34, 0.02);
  torsoGroup.add(dupatta);

  const headGroup = buildSculptedHead(skinMat, hairMat, { longHair: true, bindi: true });
  headGroup.position.y = 0.64;
  torsoGroup.add(headGroup);

  const limbs = buildLimbs(torsoGroup, kurtiMat, skinMat, salwarMat, sandalMat, {
    shoulderX: 0.26,
    hipX: 0.12,
    sleeveLen: 0.22,
  });
  bodyPivot.add(limbs.leftLeg.hip, limbs.rightLeg.hip);

  const bagProp = createHandbagMesh();
  bagProp.position.set(0.32, 0.04, 0.06);
  torsoGroup.add(bagProp);

  const contactShadow = makeContactShadow(textures.contactShadow, 0.52, 0.52);
  group.add(contactShadow);

  return {
    group,
    bodyPivot,
    torsoGroup,
    headGroup,
    leftShoulder: limbs.leftArm.shoulder,
    leftElbow: limbs.leftArm.elbow,
    rightShoulder: limbs.rightArm.shoulder,
    rightElbow: limbs.rightArm.elbow,
    leftHip: limbs.leftLeg.hip,
    leftKnee: limbs.leftLeg.knee,
    rightHip: limbs.rightLeg.hip,
    rightKnee: limbs.rightLeg.knee,
    contactShadow,
    bagProp,
  };
}

// 3. REALISTIC CHOR (Lean Man in Black Mask + Black T-Shirt + Jeans + Handbag)
export function createChorModel(textures: TextureBundle): HumanRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc98a63, roughness: 0.48 });
  const blackTeeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65 });
  const darkPantsMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.8 });

  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.86;
  bodyPivot.add(torsoGroup);

  const torsoGeo = createTorsoGeometry(0.2, 0.18, 0.23, 0.66);
  const torsoMesh = new THREE.Mesh(torsoGeo, blackTeeMat);
  torsoMesh.castShadow = true;
  torsoGroup.add(torsoMesh);

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), darkPantsMat);
  pelvis.scale.set(1.12, 0.65, 0.78);
  pelvis.position.y = 0.88;
  bodyPivot.add(pelvis);

  const headGroup = buildSculptedHead(skinMat, hairMat, { masked: true });
  headGroup.position.y = 0.66;
  torsoGroup.add(headGroup);

  const limbs = buildLimbs(torsoGroup, blackTeeMat, skinMat, darkPantsMat, shoeMat, {
    shoulderX: 0.29,
    hipX: 0.13,
    sleeveLen: 0.2,
  });
  bodyPivot.add(limbs.leftLeg.hip, limbs.rightLeg.hip);

  const bagProp = createHandbagMesh();
  bagProp.position.set(0.22, 0.24, -0.24);
  bagProp.rotation.y = 0.4;
  bagProp.scale.setScalar(1.2);
  torsoGroup.add(bagProp);

  const contactShadow = makeContactShadow(textures.contactShadow, 0.56, 0.56);
  group.add(contactShadow);

  return {
    group,
    bodyPivot,
    torsoGroup,
    headGroup,
    leftShoulder: limbs.leftArm.shoulder,
    leftElbow: limbs.leftArm.elbow,
    rightShoulder: limbs.rightArm.shoulder,
    rightElbow: limbs.rightArm.elbow,
    leftHip: limbs.leftLeg.hip,
    leftKnee: limbs.leftLeg.knee,
    rightHip: limbs.rightLeg.hip,
    rightKnee: limbs.rightLeg.knee,
    contactShadow,
    bagProp,
  };
}

// Kick / Throw Items lying on road: Football, Ball, Bottle, Lathi
export interface KickItemInstance {
  group: THREE.Group;
  visualPivot: THREE.Group;
  kind: KickItemKind;
  lane: number;
  triggered: boolean;
}

export function createKickItemModel(kind: KickItemKind, textures: TextureBundle): KickItemInstance {
  const group = new THREE.Group();
  const visualPivot = new THREE.Group();
  group.add(visualPivot);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.6, 20), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);

  if (kind === 'football') {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 18, 16),
      new THREE.MeshStandardMaterial({ map: textures.footballTex, roughness: 0.36 }),
    );
    ball.position.y = 0.38;
    ball.castShadow = true;
    visualPivot.add(ball);
  } else if (kind === 'ball') {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.33, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.32 }),
    );
    ball.position.y = 0.33;
    ball.castShadow = true;
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(0.335, 0.025, 6, 18),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 }),
    );
    seam.position.y = 0.33;
    visualPivot.add(ball, seam);
  } else if (kind === 'bottle') {
    const bottleMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      roughness: 0.1,
      clearcoat: 1.0,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.58, 14), bottleMat);
    body.position.y = 0.32;
    body.castShadow = true;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.15, 0.14, 14), bottleMat);
    neck.position.y = 0.68;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.09, 12), capMat);
    cap.position.y = 0.79;
    visualPivot.add(body, neck, cap);
  } else {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.62 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.22,
      metalness: 0.85,
    });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.3, 12), woodMat);
    stick.rotation.z = Math.PI / 2;
    stick.rotation.y = 0.4;
    stick.position.y = 0.22;
    stick.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 12), brassMat);
    cap.rotation.z = Math.PI / 2;
    cap.rotation.y = 0.4;
    cap.position.set(0.53, 0.22, -0.22);
    visualPivot.add(stick, cap);
  }

  return { group, visualPivot, kind, lane: 0, triggered: false };
}

// Obstacles: Road blocks, Stones, Tree branches, Market Cart, Crossing Dog, Bridge Gap, River Jump
export interface ObstacleInstance {
  group: THREE.Group;
  kind: ObstacleKind;
  lane: number;
  width: number;
  height: number;
  clearanceY: number;
  depth: number;
  hit: boolean;
  moveDir?: number;
  moveSpeed?: number;
  legs?: THREE.Object3D[];
}

export function createObstacleModel(kind: ObstacleKind, textures: TextureBundle): ObstacleInstance {
  const group = new THREE.Group();
  let width = 1.65;
  let height = 1.15;
  let clearanceY = 0;
  let depth = 1.1;
  let moveDir = 0;
  let moveSpeed = 0;
  const legs: THREE.Object3D[] = [];

  if (kind === 'roadblock_low') {
    width = 1.85;
    height = 1.05;
    depth = 0.72;

    const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const boardMat = new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.38 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });

    const board = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.54, 0.16), boardMat);
    board.position.y = 0.74;
    board.castShadow = true;
    group.add(board);

    [-0.74, 0.74].forEach((lx) => {
      const leg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.9, 8), legMat);
      leg1.position.set(lx, 0.43, 0.12);
      leg1.rotation.x = -0.25;
      const leg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.9, 8), legMat);
      leg2.position.set(lx, 0.43, -0.12);
      leg2.rotation.x = 0.25;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.46, 10), coneMat);
      cone.position.set(lx * 1.16, 0.23, 0.2);
      group.add(leg1, leg2, cone);
    });
    group.add(makeContactShadow(textures.contactShadow, 1.05, 0.55));
  } else if (kind === 'roadblock_high') {
    width = 1.95;
    height = 2.55;
    clearanceY = 1.12;
    depth = 0.62;

    const postMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
    const boardMat = new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.35 });

    [-0.92, 0.92].forEach((px) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 2.45, 10), postMat);
      pole.position.set(px, 1.22, 0);
      pole.castShadow = true;
      group.add(pole);
    });

    const board = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.76, 0.2), boardMat);
    board.position.y = 1.82;
    board.castShadow = true;
    const hint = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.045, 1.3, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.6 }),
    );
    hint.rotation.z = Math.PI / 2;
    hint.position.y = 1.34;
    group.add(board, hint);
    group.add(makeContactShadow(textures.contactShadow, 1.05, 0.45));
  } else if (kind === 'stone') {
    width = 1.65;
    height = 1.15;
    depth = 1.5;

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, flatShading: true });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.85 });

    const rock1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.76, 1), stoneMat);
    rock1.position.set(0, 0.62, 0);
    rock1.scale.set(1.15, 0.88, 1.0);
    rock1.castShadow = true;
    const rock2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.44, 1), stoneMat);
    rock2.position.set(-0.48, 0.35, 0.28);
    const moss = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), mossMat);
    moss.position.set(0.16, 1.05, -0.08);
    moss.scale.set(1.2, 0.35, 1.1);
    group.add(rock1, rock2, moss);
    group.add(makeContactShadow(textures.contactShadow, 0.98, 0.98));
  } else if (kind === 'branch') {
    width = 2.0;
    height = 2.55;
    clearanceY = 1.12;
    depth = 0.8;

    const barkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.68 });

    [-0.96, 0.96].forEach((px) => {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 2.35, 10), barkMat);
      stump.position.set(px, 1.17, 0);
      stump.castShadow = true;
      group.add(stump);
    });
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 2.25, 12), barkMat);
    branch.rotation.z = Math.PI / 2;
    branch.position.y = 1.62;
    branch.castShadow = true;
    group.add(branch);

    [-0.65, 0, 0.65].forEach((lx, i) => {
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), leafMat);
      leaves.position.set(lx, 1.98 + (i % 2) * 0.14, (i - 1) * 0.12);
      group.add(leaves);
    });
    group.add(makeContactShadow(textures.contactShadow, 1.05, 0.45));
  } else if (kind === 'cart') {
    // Market moving fruit/vegetable thela cart
    width = 1.8;
    height = 1.25;
    depth = 1.85;
    moveSpeed = 3.2;

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.24, 1.75), woodMat);
    deck.position.y = 0.58;
    deck.castShadow = true;
    group.add(deck);

    // Produce mounds (tomatoes, mangoes, greens)
    const prodColors = [0xef4444, 0xfacc15, 0x22c55e];
    prodColors.forEach((col, i) => {
      const mound = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 8),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }),
      );
      mound.scale.set(1.2, 0.65, 1.3);
      mound.position.set((i - 1) * 0.48, 0.78, 0);
      group.add(mound);
    });

    // Canopy roof & poles
    [-0.75, 0.75].forEach((px) => {
      [-0.75, 0.75].forEach((pz) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 6), woodMat);
        post.position.set(px, 1.22, pz);
        group.add(post);
      });
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 14), wheelMat);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(px * 1.12, 0.29, 0);
      group.add(wheel);
    });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 1.95), canopyMat);
    awning.position.y = 1.9;
    awning.castShadow = true;
    group.add(awning);
    group.add(makeContactShadow(textures.contactShadow, 1.15, 1.15));
  } else if (kind === 'dog') {
    // Street dog running laterally across lanes
    width = 1.25;
    height = 0.92;
    depth = 0.8;
    moveDir = Math.random() < 0.5 ? -1 : 1;
    moveSpeed = 3.8;

    const furMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 });
    const patchMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.46, 8, 12), furMat);
    body.rotation.z = Math.PI / 2;
    body.position.set(0, 0.46, 0);
    body.castShadow = true;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), furMat);
    head.position.set(0.38, 0.62, 0);
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.12, 6, 8), patchMat);
    snout.rotation.z = Math.PI / 2;
    snout.position.set(0.52, 0.57, 0);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 12), collarMat);
    collar.rotation.y = Math.PI / 2;
    collar.position.set(0.24, 0.55, 0);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.22, 6, 8), furMat);
    tail.position.set(-0.38, 0.62, 0);
    tail.rotation.z = 0.65;

    [
      [-0.22, 0.11],
      [-0.22, -0.11],
      [0.2, 0.11],
      [0.2, -0.11],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.26, 6, 8), furMat);
      leg.position.set(lx, 0.2, lz);
      group.add(leg);
      legs.push(leg);
    });

    group.add(body, head, snout, collar, tail);
    if (moveDir < 0) group.rotation.y = Math.PI;
    group.add(makeContactShadow(textures.contactShadow, 0.75, 0.45));
  } else if (kind === 'bridge_gap') {
    // Broken bridge gap across lane (must JUMP over!)
    width = 2.35;
    height = 0.85;
    depth = 2.6;

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.18,
      metalness: 0.25,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    const gapWater = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.55), waterMat);
    gapWater.rotation.x = -Math.PI / 2;
    gapWater.position.y = 0.04;

    const edgeFront = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.24), woodMat);
    edgeFront.position.set(0, 0.08, 1.25);
    const edgeBack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.24), woodMat);
    edgeBack.position.set(0, 0.08, -1.25);
    const warnStrip = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.06, 0.14), warnMat);
    warnStrip.position.set(0, 0.13, 1.26);

    group.add(gapWater, edgeFront, edgeBack, warnStrip);
  } else {
    // Full-width River Crossing (must JUMP over!)
    width = 9.2;
    height = 0.92;
    depth = 3.1;

    const riverMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.14,
      metalness: 0.28,
    });
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 });
    const bankMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });

    const stream = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 3.0), riverMat);
    stream.rotation.x = -Math.PI / 2;
    stream.position.y = 0.05;

    const foam1 = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 0.22), foamMat);
    foam1.rotation.x = -Math.PI / 2;
    foam1.position.set(0, 0.065, 1.25);
    const foam2 = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 0.22), foamMat);
    foam2.rotation.x = -Math.PI / 2;
    foam2.position.set(0, 0.065, -1.25);

    const bankFront = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.18, 0.3), bankMat);
    bankFront.position.set(0, 0.08, 1.55);
    const bankBack = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.18, 0.3), bankMat);
    bankBack.position.set(0, 0.08, -1.55);

    group.add(stream, foam1, foam2, bankFront, bankBack);
  }

  return { group, kind, lane: 0, width, height, clearanceY, depth, hit: false, moveDir, moveSpeed, legs };
}

// 4 Maps Roadside Props
export function createCitySideProp(side: -1 | 1, index: number): THREE.Group {
  const g = new THREE.Group();
  const wallColors = [0xfef3c7, 0xe0f2fe, 0xfce7f3, 0xdcfce7];
  const buildingMat = new THREE.MeshStandardMaterial({
    color: wallColors[index % wallColors.length],
    roughness: 0.75,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.4 });
  const lampGlow = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.85,
  });

  const h = 5.0 + (index % 3) * 1.8;
  const building = new THREE.Mesh(new THREE.BoxGeometry(3.8, h, 6.8), buildingMat);
  building.position.set(side * 1.1, h / 2, 0);
  building.castShadow = true;
  g.add(building);

  const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 3.6), winMat);
  win.position.set(-side * 0.82, h * 0.58, 0);
  g.add(win);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.2, 8), trimMat);
  pole.position.set(-side * 1.2, 2.6, 2.4);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), lampGlow);
  lamp.position.set(-side * 1.5, 5.2, 2.4);
  g.add(pole, lamp);
  return g;
}

export function createBridgeSideProp(side: -1 | 1): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 });

  [-3.5, 0, 3.5].forEach((pz) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.65, 8), woodMat);
    post.position.set(-side * 1.65, 0.82, pz);
    post.castShadow = true;
    g.add(post);
  });
  const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 11.8, 8), ropeMat);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.set(-side * 1.65, 1.45, 0);
  const midRail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 11.8, 8), woodMat);
  midRail.rotation.x = Math.PI / 2;
  midRail.position.set(-side * 1.65, 0.85, 0);
  g.add(topRail, midRail);

  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.1, 1),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, flatShading: true }),
  );
  rock.position.set(side * 3.8, -0.6, 1.2);
  g.add(rock);
  return g;
}

export function createJungleSideProp(side: -1 | 1, index: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 });
  const leafBright = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.68 });

  const trunkH = 3.2 + (index % 3) * 0.6;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, trunkH, 10), trunkMat);
  trunk.position.set(side * 0.5, trunkH / 2, 0);
  trunk.castShadow = true;
  const crown1 = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 10), leafDark);
  crown1.position.set(side * 0.5, trunkH + 0.9, 0);
  const crown2 = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 10), leafBright);
  crown2.position.set(side * 0.1, trunkH + 2.0, 0.4);
  const bush = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), leafBright);
  bush.position.set(-side * 0.5, 0.55, -2.5);
  g.add(trunk, crown1, crown2, bush);
  return g;
}

export function createRuinsSideProp(side: -1 | 1, index: number): THREE.Group {
  const g = new THREE.Group();
  const ruinStone = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9, flatShading: true });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.85 });

  const pH = 2.6 + (index % 3) * 1.1;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, pH, 8), ruinStone);
  pillar.position.set(-side * 0.4, pH / 2, 0);
  pillar.rotation.z = side * 0.06;
  pillar.castShadow = true;

  // Collapsing wall pivot that topples slightly & emits dust as player races past!
  const wallPivot = new THREE.Group();
  wallPivot.position.set(side * 1.1, 0, 0);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.4, 4.8), ruinStone);
  wall.position.y = 1.2;
  wall.castShadow = true;
  wallPivot.add(wall);

  const moss = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), mossMat);
  moss.position.set(-side * 0.4, pH, 0.1);
  moss.scale.set(1.2, 0.45, 1.1);

  g.add(pillar, wallPivot, moss);
  g.userData.fallWall = wallPivot;
  g.userData.side = side;
  g.userData.fallen = false;
  return g;
}

// Market sidewalk bystanders who step aside as Boy & Chor rush by
export function createMarketBystander(index: number): THREE.Group {
  const g = new THREE.Group();
  const colors = [0x0ea5e9, 0xf43f5e, 0x10b981, 0xf59e0b, 0x8b5cf6];
  const shirtMat = new THREE.MeshStandardMaterial({ color: colors[index % colors.length], roughness: 0.65 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd5966c, roughness: 0.5 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.4, 6, 10), shirtMat);
  torso.position.y = 1.05;
  torso.castShadow = true;
  const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.55, 6, 10), pantsMat);
  legs.position.y = 0.44;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), skinMat);
  head.position.y = 1.54;
  g.add(torso, legs, head);
  return g;
}

// Jungle leaping monkey
export function createMonkeyMesh(): THREE.Group {
  const g = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.78 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 6, 10), furMat);
  body.position.y = 0.32;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), furMat);
  head.position.set(0, 0.62, 0.08);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bellyMat);
  face.position.set(0, 0.6, 0.16);
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 12, Math.PI * 1.2), furMat);
  tail.position.set(0, 0.34, -0.22);
  tail.rotation.y = Math.PI / 2;
  g.add(body, head, face, tail);
  return g;
}

// Jungle flying bird
export function createBirdMesh(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.4 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, side: THREE.DoubleSide });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.24, 6, 8), bodyMat);
  body.rotation.x = Math.PI / 2;
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.14), wingMat);
  wingL.position.x = -0.2;
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.14), wingMat);
  wingR.position.x = 0.2;
  g.add(body, wingL, wingR);
  g.userData.wingL = wingL;
  g.userData.wingR = wingR;
  return g;
}

export interface CollectibleInstance {
  group: THREE.Group;
  kind: CollectibleKind;
  collected: boolean;
}

export function createCollectibleModel(kind: CollectibleKind): CollectibleInstance {
  const group = new THREE.Group();

  if (kind === 'coin') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.2,
      metalness: 0.85,
      emissive: 0xca8a04,
      emissiveIntensity: 0.25,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.18,
      metalness: 0.9,
    });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.07, 16), goldMat);
    coin.rotation.x = Math.PI / 2;
    coin.position.y = 0.65;
    coin.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.03, 6, 16), rimMat);
    rim.position.y = 0.65;
    group.add(coin, rim);
  } else if (kind === 'diamond') {
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: 0x22d3ee,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      emissive: 0x0891b2,
      emissiveIntensity: 0.35,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), gemMat);
    gem.scale.set(0.95, 1.32, 0.95);
    gem.position.y = 0.72;
    gem.castShadow = true;
    group.add(gem);
  } else if (kind === 'mango') {
    const mangoMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      emissive: 0xd97706,
      emissiveIntensity: 0.2,
    });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 });
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), mangoMat);
    fruit.scale.set(0.85, 1.25, 0.82);
    fruit.rotation.z = 0.3;
    fruit.position.y = 0.68;
    fruit.castShadow = true;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), leafMat);
    leaf.position.set(0.08, 1.0, 0);
    leaf.rotation.z = -0.6;
    group.add(fruit, leaf);
  } else if (kind === 'star') {
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      roughness: 0.2,
      metalness: 0.75,
      emissive: 0xeab308,
      emissiveIntensity: 0.35,
    });
    const tri1 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.56, 3), starMat);
    tri1.position.y = 0.72;
    const tri2 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.56, 3), starMat);
    tri2.position.y = 0.66;
    tri2.rotation.z = Math.PI;
    group.add(tri1, tri2);
  } else {
    // Gift Box
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4 });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.25,
      metalness: 0.6,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.54), boxMat);
    box.position.y = 0.62;
    box.castShadow = true;
    const ribA = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.5, 0.12), ribbonMat);
    ribA.position.y = 0.62;
    const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.57), ribbonMat);
    ribB.position.y = 0.62;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 6, 12), ribbonMat);
    bow.position.y = 0.92;
    group.add(box, ribA, ribB, bow);
  }

  return { group, kind, collected: false };
}
