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

  // Modern matte-carbon shell vs satin-titanium frame vs rubber actuators
  const carbonShellMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181c23,
      map: armorMap,
      metalness: 0.72,
      roughness: 0.42,
    })
  );

  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x737d8c,
      map: armorMap,
      metalness: 0.94,
      roughness: 0.16,
    })
  );

  const matteActuatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b0d11,
      metalness: 0.12,
      roughness: 0.88,
    })
  );

  const darkAlloyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262c36,
      metalness: 0.82,
      roughness: 0.3,
    })
  );

  const eyeMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff1e1e,
      emissive: 0xff0d00,
      emissiveIntensity: 3.6,
      metalness: 0.1,
      roughness: 0.1,
    })
  );

  const coreMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff2a1a,
      emissive: 0xd91800,
      emissiveIntensity: 2.4,
      metalness: 0.2,
      roughness: 0.2,
    })
  );

  const root = new THREE.Group();

  // Contact shadow disc grounded flush at y = 0.015
  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.9, 1.9)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowMap,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  root.add(shadowPlane);

  // Pelvis chassis
  const pelvis = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.2, 0.4)),
    carbonShellMat
  );
  pelvis.position.y = 0.96;
  pelvis.castShadow = true;
  root.add(pelvis);

  // Articulated Digitigrade-inspired Modern Combat Legs (grounded at y = 0)
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.24, 0.92, 0);

    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.09, 0.08, 0.44, 12)),
      darkAlloyMat
    );
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const knee = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.105, 0.105, 0.16, 14)),
      titaniumMat
    );
    knee.rotation.z = Math.PI / 2;
    knee.position.y = -0.45;
    legPivot.add(knee);

    const shin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.17, 0.42, 0.2)),
      carbonShellMat
    );
    shin.position.set(0, -0.67, 0.02);
    shin.castShadow = true;
    legPivot.add(shin);

    const footBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.08, 0.36)),
      matteActuatorMat
    );
    footBase.position.set(0, -0.88, 0.05);
    footBase.castShadow = true;
    legPivot.add(footBase);

    const toeClaw = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.05, 0.14)),
      titaniumMat
    );
    toeClaw.position.set(0, -0.895, 0.27);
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

  const spine = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.13, 0.15, 0.3, 12)),
    matteActuatorMat
  );
  spine.position.y = 0.12;
  torsoGroup.add(spine);

  // Sleek Angular Beveled Armor Hull
  const chestShape = new THREE.Shape();
  chestShape.moveTo(-0.38, 0);
  chestShape.lineTo(0.38, 0);
  chestShape.lineTo(0.52, 0.58);
  chestShape.lineTo(-0.52, 0.58);
  chestShape.closePath();

  const chestGeo = trackGeo(
    new THREE.ExtrudeGeometry(chestShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.045,
      bevelSegments: 2,
    })
  );
  chestGeo.center();
  const chestHull = new THREE.Mesh(chestGeo, carbonShellMat);
  chestHull.position.set(0, 0.48, 0);
  chestHull.castShadow = true;
  torsoGroup.add(chestHull);

  // Vertical Glowing Reactor Conduit Slit + Titanium Cage Louvers
  const coreSlit = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, 0.34, 0.08)),
    coreMaterial
  );
  coreSlit.position.set(0, 0.48, 0.25);
  torsoGroup.add(coreSlit);

  for (let r = -1; r <= 1; r++) {
    const rib = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.48, 0.03, 0.05)),
      titaniumMat
    );
    rib.position.set(0, 0.48 + r * 0.1, 0.29);
    torsoGroup.add(rib);
  }

  // Sleek Back Stabilizer & Twin Heat-Sink Fins
  const backpack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.48, 0.52, 0.22)),
    darkAlloyMat
  );
  backpack.position.set(0, 0.48, -0.33);
  torsoGroup.add(backpack);

  for (const sx of [-0.16, 0.16]) {
    const fin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, 0.44, 0.18)),
      titaniumMat
    );
    fin.position.set(sx, 0.82, -0.36);
    fin.rotation.x = -0.2;
    torsoGroup.add(fin);
  }

  // Angular Shoulder Pauldrons
  for (const side of [-1, 1] as const) {
    const pauldron = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.3, 0.18, 0.4)),
      darkAlloyMat
    );
    pauldron.position.set(side * 0.55, 0.73, 0);
    pauldron.rotation.z = -side * 0.25;
    pauldron.castShadow = true;
    torsoGroup.add(pauldron);
  }

  // Articulated Arms with Razor Titanium Talons
  const makeArm = (side: -1 | 1): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.61, 0.64, 0);

    const shoulderJoint = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.115, 14, 12)),
      titaniumMat
    );
    armPivot.add(shoulderJoint);

    const upperArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.075, 0.068, 0.44, 10)),
      matteActuatorMat
    );
    upperArm.position.y = -0.24;
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const forearm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.42, 0.19)),
      carbonShellMat
    );
    forearm.position.set(0, -0.58, 0.08);
    forearm.rotation.x = -0.25;
    forearm.castShadow = true;
    armPivot.add(forearm);

    for (const cx of [-0.05, 0.05]) {
      const blade = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.032, 0.3, 4)),
        titaniumMat
      );
      blade.position.set(cx, -0.89, 0.2);
      blade.rotation.x = Math.PI + 0.35;
      armPivot.add(blade);
    }

    return armPivot;
  };

  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);
  torsoGroup.add(leftArmPivot, rightArmPivot);

  // Sleek Faceless Android Hunter Head with Glowing Crimson Scanner Slit
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.85, 0.04);
  torsoGroup.add(headPivot);

  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.1, 0.13, 0.16, 12)),
    matteActuatorMat
  );
  neck.position.y = 0.06;
  headPivot.add(neck);

  const helm = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.34, 0.28, 0.36)),
    carbonShellMat
  );
  helm.position.y = 0.24;
  helm.castShadow = true;
  headPivot.add(helm);

  // Sleek angled visor brow
  const brow = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.37, 0.06, 0.14)),
    titaniumMat
  );
  brow.position.set(0, 0.32, 0.16);
  brow.rotation.x = 0.18;
  headPivot.add(brow);

  // Razor-thin glowing crimson optical scanner slit + central laser eye
  const visorSlit = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, 0.038, 0.04)),
    eyeMaterial
  );
  visorSlit.position.set(0, 0.24, 0.185);
  headPivot.add(visorSlit);

  const eyeSpotLight = new THREE.SpotLight(0xff1a1a, 15, 19, Math.PI / 5.5, 0.55, 1.6);
  eyeSpotLight.position.set(0, 0.24, 0.22);
  const eyeTarget = new THREE.Object3D();
  eyeTarget.position.set(0, -0.1, 7.5);
  headPivot.add(eyeSpotLight);
  headPivot.add(eyeTarget);
  eyeSpotLight.target = eyeTarget;

  const eyePointLight = new THREE.PointLight(0xff2211, 3.0, 6.0, 1.8);
  eyePointLight.position.set(0, 0.24, 0.35);
  headPivot.add(eyePointLight);

  // Subtle volumetric-style crimson scanner cone projecting from optical visor
  const scanConeGeo = trackGeo(new THREE.ConeGeometry(1.35, 7.2, 18, 1, true));
  scanConeGeo.translate(0, -3.6, 0);
  scanConeGeo.rotateX(-Math.PI / 2);
  const scanConeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff1e1e,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const scanCone = new THREE.Mesh(scanConeGeo, scanConeMat);
  scanCone.position.set(0, 0.24, 0.2);
  headPivot.add(scanCone);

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
      torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, 0.25, 14, dt);
      leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, -1.65, 16, dt);
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, -1.65, 16, dt);
      headPivot.rotation.y = Math.sin(time * 28) * 0.08;
      eyeMaterial.emissiveIntensity = 7.5;
      eyeSpotLight.intensity = 26;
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

    const bob = Math.abs(Math.sin(walkPhase)) * 0.075 * moveSpeedRatio;
    torsoGroup.position.y = 1.08 + bob;
    torsoGroup.rotation.z = Math.cos(walkPhase) * 0.045 * moveSpeedRatio;
    torsoGroup.rotation.x = alertState === 'hunt' ? 0.14 : 0.04;

    if (alertState === 'hunt') {
      leftArmPivot.rotation.x = -0.85 + Math.sin(walkPhase) * 0.35;
      rightArmPivot.rotation.x = -0.85 - Math.sin(walkPhase) * 0.35;
    } else {
      leftArmPivot.rotation.x = -legSwing * 0.65 - 0.12;
      rightArmPivot.rotation.x = legSwing * 0.65 - 0.12;
    }
    leftArmPivot.rotation.z = 0.08 + Math.sin(time * 3.1) * 0.04;
    rightArmPivot.rotation.z = -0.08 - Math.sin(time * 3.1) * 0.04;

    if (alertState === 'patrol') {
      headPivot.rotation.y = Math.sin(time * 1.4) * 0.52;
      eyeMaterial.emissiveIntensity = 2.8 + Math.sin(time * 4) * 0.4;
      eyeSpotLight.intensity = 13;
      eyePointLight.intensity = 2.5;
    } else if (alertState === 'investigate') {
      headPivot.rotation.y = Math.sin(time * 2.8) * 0.32;
      eyeMaterial.emissiveIntensity = 4.0 + Math.sin(time * 9) * 0.8;
      eyeSpotLight.intensity = 17;
      eyePointLight.intensity = 3.4;
    } else {
      headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, 0, 10, dt);
      eyeMaterial.emissiveIntensity = 5.6 + Math.sin(time * 18) * 1.1;
      eyeSpotLight.intensity = 24;
      eyePointLight.intensity = 4.4;
    }

    coreMaterial.emissiveIntensity =
      (alertState === 'hunt' ? 3.8 : 2.0) + Math.sin(time * 6) * 0.4;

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
