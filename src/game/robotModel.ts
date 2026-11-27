import * as THREE from 'three';
import type { RobotAlertState } from './types';

export interface EvilRobotRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  eyeMaterial: THREE.MeshStandardMaterial;
  coreMaterial: THREE.MeshStandardMaterial;
  eyeSpotLight: THREE.SpotLight;
  eyePointLight: THREE.PointLight;
  updateAnimation: (
    dt: number,
    moveSpeedRatio: number,
    alertState: RobotAlertState,
    time: number,
    isLunging: boolean
  ) => boolean;
  dispose: () => void;
}

export function createEvilRobot(
  armorMap: THREE.Texture,
  contactShadowMap: THREE.Texture
): EvilRobotRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials with >= 0.25 roughness contrast across adjacent metallic & matte parts
  const darkChassisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22262e,
      map: armorMap,
      metalness: 0.85,
      roughness: 0.34,
    })
  );

  const brushedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c6470,
      map: armorMap,
      metalness: 0.92,
      roughness: 0.2,
    })
  );

  const matteCableMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x101215,
      metalness: 0.1,
      roughness: 0.88,
    })
  );

  const rustAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b241c,
      metalness: 0.55,
      roughness: 0.68,
    })
  );

  const eyeMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff1e1e,
      emissive: 0xff1100,
      emissiveIntensity: 3.2,
      metalness: 0.1,
      roughness: 0.15,
    })
  );

  const coreMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff4500,
      emissive: 0xd92600,
      emissiveIntensity: 2.2,
      metalness: 0.2,
      roughness: 0.25,
    })
  );

  const root = new THREE.Group();

  // Contact shadow disc grounded flush at y = 0.015
  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.85, 1.85)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowMap,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  root.add(shadowPlane);

  // Pelvis / Hip chassis (y = 0.96)
  const pelvis = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.64, 0.22, 0.42)),
    darkChassisMat
  );
  pelvis.position.y = 0.96;
  pelvis.castShadow = true;
  root.add(pelvis);

  // Articulated Legs (grounded at y = 0)
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.24, 0.92, 0);

    // Thigh piston
    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.095, 0.085, 0.44, 10)),
      darkChassisMat
    );
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    legPivot.add(thigh);

    // Knee actuator housing
    const knee = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 12)),
      brushedSteelMat
    );
    knee.rotation.z = Math.PI / 2;
    knee.position.y = -0.45;
    legPivot.add(knee);

    // Armored shin guard
    const shin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.19, 0.42, 0.22)),
      rustAccentMat
    );
    shin.position.set(0, -0.67, 0.02);
    shin.castShadow = true;
    legPivot.add(shin);

    // Heavy clawed foot resting on floor at local y = -0.92 -> world y = 0
    const footBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, 0.09, 0.38)),
      matteCableMat
    );
    footBase.position.set(0, -0.875, 0.06);
    footBase.castShadow = true;
    legPivot.add(footBase);

    const toeClaw = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.06, 0.14)),
      brushedSteelMat
    );
    toeClaw.position.set(0, -0.89, 0.28);
    legPivot.add(toeClaw);

    return legPivot;
  };

  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);
  root.add(leftLegPivot, rightLegPivot);

  // Upper Torso Group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.08, 0);
  root.add(torsoGroup);

  // Hydraulic Spine Column
  const spine = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.3, 10)),
    matteCableMat
  );
  spine.position.y = 0.12;
  torsoGroup.add(spine);

  // Beveled Armored Chest Hull (ExtrudeGeometry)
  const chestShape = new THREE.Shape();
  chestShape.moveTo(-0.42, 0);
  chestShape.lineTo(0.42, 0);
  chestShape.lineTo(0.54, 0.56);
  chestShape.lineTo(-0.54, 0.56);
  chestShape.closePath();

  const chestGeo = trackGeo(
    new THREE.ExtrudeGeometry(chestShape, {
      depth: 0.46,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    })
  );
  chestGeo.center();
  const chestHull = new THREE.Mesh(chestGeo, darkChassisMat);
  chestHull.position.set(0, 0.48, 0);
  chestHull.castShadow = true;
  torsoGroup.add(chestHull);

  // Exposed Crimson Furnace Core + Protective Rib Cage Bars
  const furnaceCore = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 16)),
    coreMaterial
  );
  furnaceCore.rotation.x = Math.PI / 2;
  furnaceCore.position.set(0, 0.46, 0.24);
  torsoGroup.add(furnaceCore);

  for (let r = -1; r <= 1; r++) {
    const rib = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.035, 0.05)),
      brushedSteelMat
    );
    rib.position.set(0, 0.46 + r * 0.09, 0.29);
    torsoGroup.add(rib);
  }

  // Back Power Pack & Twin Exhaust Stacks
  const backpack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.52, 0.5, 0.24)),
    rustAccentMat
  );
  backpack.position.set(0, 0.48, -0.34);
  torsoGroup.add(backpack);

  for (const sx of [-0.17, 0.17]) {
    const stack = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.055, 0.07, 0.45, 10)),
      brushedSteelMat
    );
    stack.position.set(sx, 0.84, -0.34);
    stack.rotation.x = -0.15;
    torsoGroup.add(stack);
  }

  // Shoulder Pauldrons
  for (const side of [-1, 1] as const) {
    const pauldron = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.3, 0.22, 0.42)),
      rustAccentMat
    );
    pauldron.position.set(side * 0.56, 0.72, 0);
    pauldron.rotation.z = -side * 0.22;
    pauldron.castShadow = true;
    torsoGroup.add(pauldron);
  }

  // Articulated Arms with Lethal Pincer Claws
  const makeArm = (side: -1 | 1): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.62, 0.64, 0);

    const shoulderJoint = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.12, 12, 10)),
      brushedSteelMat
    );
    armPivot.add(shoulderJoint);

    const upperArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.08, 0.07, 0.44, 10)),
      matteCableMat
    );
    upperArm.position.y = -0.24;
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const forearm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.42, 0.2)),
      darkChassisMat
    );
    forearm.position.set(0, -0.58, 0.08);
    forearm.rotation.x = -0.25;
    forearm.castShadow = true;
    armPivot.add(forearm);

    // Twin serrated steel claws
    for (const cx of [-0.055, 0.055]) {
      const blade = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.036, 0.28, 4)),
        brushedSteelMat
      );
      blade.position.set(cx, -0.88, 0.2);
      blade.rotation.x = Math.PI + 0.35;
      armPivot.add(blade);
    }

    return armPivot;
  };

  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);
  torsoGroup.add(leftArmPivot, rightArmPivot);

  // Industrial Skull-Visor Head on Swivel Neck
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.84, 0.04);
  torsoGroup.add(headPivot);

  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.16, 10)),
    matteCableMat
  );
  neck.position.y = 0.06;
  headPivot.add(neck);

  const skull = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.36, 0.3, 0.36)),
    darkChassisMat
  );
  skull.position.y = 0.24;
  skull.castShadow = true;
  headPivot.add(skull);

  // Recessed angular visor brow
  const brow = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.4, 0.08, 0.14)),
    brushedSteelMat
  );
  brow.position.set(0, 0.32, 0.16);
  brow.rotation.x = 0.2;
  headPivot.add(brow);

  // Jaw grille
  const jaw = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, 0.1, 0.32)),
    rustAccentMat
  );
  jaw.position.set(0, 0.1, 0.04);
  headPivot.add(jaw);

  // Glowing Crimson Cyclops Scanner Eye
  const eyeMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 16)),
    eyeMaterial
  );
  eyeMesh.rotation.x = Math.PI / 2;
  eyeMesh.position.set(0, 0.24, 0.18);
  headPivot.add(eyeMesh);

  // Scanner SpotLight projecting menacing crimson beam ahead of the robot
  const eyeSpotLight = new THREE.SpotLight(0xff1a1a, 14, 18, Math.PI / 5.5, 0.55, 1.6);
  eyeSpotLight.position.set(0, 0.24, 0.22);
  const eyeTarget = new THREE.Object3D();
  eyeTarget.position.set(0, -0.1, 7.5);
  headPivot.add(eyeSpotLight);
  headPivot.add(eyeTarget);
  eyeSpotLight.target = eyeTarget;

  // Close-range crimson glow around head/chest so robot is visible in pitch darkness
  const eyePointLight = new THREE.PointLight(0xff2211, 2.8, 5.5, 1.8);
  eyePointLight.position.set(0, 0.24, 0.35);
  headPivot.add(eyePointLight);

  let walkPhase = 0;
  let lastHalfCycle = 0;

  const updateAnimation = (
    dt: number,
    moveSpeedRatio: number,
    alertState: RobotAlertState,
    time: number,
    isLunging: boolean
  ): boolean => {
    let stepTriggered = false;

    if (isLunging) {
      // Jumpscare lunge pose
      torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, 0.25, 14, dt);
      leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, -1.65, 16, dt);
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, -1.65, 16, dt);
      headPivot.rotation.y = Math.sin(time * 28) * 0.08;
      eyeMaterial.emissiveIntensity = 7.0;
      eyeSpotLight.intensity = 24;
      return false;
    }

    const strideRate = alertState === 'hunt' ? 9.5 : alertState === 'investigate' ? 6.5 : 5.2;
    if (moveSpeedRatio > 0.05) {
      walkPhase += dt * strideRate * Math.max(0.4, moveSpeedRatio);
      const halfCycle = Math.floor(walkPhase / Math.PI);
      if (halfCycle !== lastHalfCycle) {
        lastHalfCycle = halfCycle;
        stepTriggered = true;
      }
    }

    const legSwing = Math.sin(walkPhase) * 0.55 * moveSpeedRatio;
    leftLegPivot.rotation.x = legSwing;
    rightLegPivot.rotation.x = -legSwing;

    // Heavy mechanical torso bob & roll
    const bob = Math.abs(Math.sin(walkPhase)) * 0.075 * moveSpeedRatio;
    torsoGroup.position.y = 1.08 + bob;
    torsoGroup.rotation.z = Math.cos(walkPhase) * 0.045 * moveSpeedRatio;
    torsoGroup.rotation.x = alertState === 'hunt' ? 0.14 : 0.04;

    // Arms counter-swing or reach forward aggressively when hunting
    if (alertState === 'hunt') {
      leftArmPivot.rotation.x = -0.85 + Math.sin(walkPhase) * 0.35;
      rightArmPivot.rotation.x = -0.85 - Math.sin(walkPhase) * 0.35;
    } else {
      leftArmPivot.rotation.x = -legSwing * 0.65 - 0.12;
      rightArmPivot.rotation.x = legSwing * 0.65 - 0.12;
    }
    leftArmPivot.rotation.z = 0.08 + Math.sin(time * 3.1) * 0.04;
    rightArmPivot.rotation.z = -0.08 - Math.sin(time * 3.1) * 0.04;

    // Head scanner sweep during patrol, locked forward during hunt
    if (alertState === 'patrol') {
      headPivot.rotation.y = Math.sin(time * 1.4) * 0.52;
      eyeMaterial.emissiveIntensity = 2.6 + Math.sin(time * 4) * 0.4;
      eyeSpotLight.intensity = 12;
      eyePointLight.intensity = 2.4;
    } else if (alertState === 'investigate') {
      headPivot.rotation.y = Math.sin(time * 2.8) * 0.32;
      eyeMaterial.emissiveIntensity = 3.8 + Math.sin(time * 9) * 0.8;
      eyeSpotLight.intensity = 16;
      eyePointLight.intensity = 3.2;
    } else {
      headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, 0, 10, dt);
      eyeMaterial.emissiveIntensity = 5.2 + Math.sin(time * 18) * 1.1;
      eyeSpotLight.intensity = 22;
      eyePointLight.intensity = 4.2;
    }

    // Furnace core pulse
    coreMaterial.emissiveIntensity =
      (alertState === 'hunt' ? 3.5 : 1.8) + Math.sin(time * 6) * 0.4;

    return stepTriggered;
  };

  return {
    root,
    torsoGroup,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    eyeMaterial,
    coreMaterial,
    eyeSpotLight,
    eyePointLight,
    updateAnimation,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
