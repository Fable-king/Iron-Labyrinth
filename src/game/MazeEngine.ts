import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HorrorAudioEngine } from './audio';
import { generateMaze, type GeneratedMaze } from './maze';
import { RobotAIController } from './RobotAI';
import { createEvilRobot, type EvilRobotRig } from './robotModel';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  DIFFICULTIES,
  type CoreMarker,
  type DifficultyId,
  type GamePhase,
  type HudSnapshot,
} from './types';

const CELL_SIZE = 3.6;
const WALL_HEIGHT = 3.5;
const PLAYER_RADIUS = 0.45;
const STAND_EYE_HEIGHT = 1.62;
const CROUCH_EYE_HEIGHT = 1.05;

// Pre-allocated math objects for zero-GC animation loop
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _pos = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _toRobot = new THREE.Vector3();

interface PowerCoreNode {
  id: number;
  gridX: number;
  gridZ: number;
  collected: boolean;
  group: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  cage: THREE.Mesh;
  light: THREE.PointLight;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMazeReady: (grid: number[][], explored: Uint8Array) => void;
  onContextLost: () => void;
  onToggleMap?: () => void;
  onToggleMute?: () => void;
}

export class MazeEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly audio = new HorrorAudioEngine();
  private readonly textures: ProceduralTextureSet;

  private mazeGroup: THREE.Group | null = null;
  private mazeData: GeneratedMaze | null = null;
  private exploredCells: Uint8Array = new Uint8Array(0);
  private robotRig: EvilRobotRig | null = null;
  private robotAI: RobotAIController | null = null;
  private coreNodes: PowerCoreNode[] = [];
  private exitLeftDoor: THREE.Mesh | null = null;
  private exitRightDoor: THREE.Mesh | null = null;
  private exitStatusLight: THREE.PointLight | null = null;
  private exitBeaconMat: THREE.MeshStandardMaterial | null = null;
  private wallMat: THREE.MeshStandardMaterial | null = null;
  private fixtureMat: THREE.MeshStandardMaterial | null = null;
  private dustPoints: THREE.Points | null = null;
  private scanRingMesh: THREE.Mesh | null = null;
  private emergencyLights: { light: THREE.PointLight; baseIntensity: number; phase: number }[] = [];

  // Flashlight rig attached to camera
  private readonly flashlight: THREE.SpotLight;
  private readonly flashlightTarget = new THREE.Object3D();
  private readonly playerFillLight: THREE.PointLight;

  // Game state
  private difficultyId: DifficultyId = 'normal';
  private phase: GamePhase = 'title';
  private coresCollected = 0;
  private exitUnlocked = false;
  private exitDoorOpenProgress = 0;
  private elapsedSeconds = 0;
  private timesSpotted = 0;
  private statusHint = '';
  private statusHintTimer = 0;
  private totalWalkableCells = 1;
  private exploredCount = 0;

  // Player kinematics & telemetry
  private readonly playerPos = new THREE.Vector3();
  private readonly playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private eyeHeight = STAND_EYE_HEIGHT;
  private stamina = 100;
  private battery = 100;
  private flashlightOn = true;
  private crouching = false;
  private sprintingNow = false;
  private lastPlayerSpeed = 0;
  private lastRobotSpeed = 0;
  private transientNoiseDb = 0;
  private scanActiveTimer = 0;
  private scanCooldownTimer = 0;
  private scanPulseElapsed = 0;
  private bobPhase = 0;
  private lastStepCycle = 0;
  private cameraShake = 0;
  private heartbeatTimer = 0;
  private caughtTimer = 0;

  // Input state
  private readonly keys: Record<string, boolean> = {};
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualSprint = false;
  private lookTouchId: number | null = null;
  private touchSensitivity = 1.0;
  private quickTurnRemaining = 0;

  // Loop & disposal
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private hudEmitAccum = 0;
  private levelDisposables: Array<{ dispose: () => void }> = [];
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04060a);
    this.scene.fog = new THREE.FogExp2(0x04060a, 0.094);

    // Mandatory procedural RoomEnvironment IBL
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      72,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      65
    );
    this.scene.add(this.camera);

    // Cool/warm ambient hemisphere contrast
    const hemi = new THREE.HemisphereLight(0x3a4d68, 0x0c0b0a, 0.34);
    this.scene.add(hemi);

    // Player tactical flashlight
    this.flashlight = new THREE.SpotLight(
      0xfff1dc,
      26,
      24,
      Math.PI / 5.4,
      0.62,
      1.5
    );
    this.flashlight.castShadow = !this.isSoftwareGl;
    this.flashlight.shadow.mapSize.width = 1024;
    this.flashlight.shadow.mapSize.height = 1024;
    this.flashlight.shadow.camera.near = 0.3;
    this.flashlight.shadow.camera.far = 24;
    this.flashlight.shadow.bias = -0.0005;
    this.flashlight.position.set(0.14, -0.1, 0);
    this.flashlightTarget.position.set(0, -0.05, -8);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Subtle close-range player bounce light so dark walls right next to player remain readable
    this.playerFillLight = new THREE.PointLight(0x8ea4c2, 0.9, 5.0, 2.0);
    this.camera.add(this.playerFillLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.buildLevel(this.difficultyId);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.startLoop();
  }

  private buildLevel(difficultyId: DifficultyId): void {
    this.clearLevel();
    this.difficultyId = difficultyId;
    const cfg = DIFFICULTIES[difficultyId];
    const maze = generateMaze(cfg.mazeSize, cfg.coreCount);
    this.mazeData = maze;
    this.exploredCells = new Uint8Array(maze.size * maze.size);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.levelDisposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.levelDisposables.push(m);
      return m;
    };

    const group = new THREE.Group();
    this.mazeGroup = group;
    this.scene.add(group);

    // Count walls and open cells for InstancedMesh batching
    let wallCount = 0;
    let floorCount = 0;
    for (let z = 0; z < maze.size; z++) {
      for (let x = 0; x < maze.size; x++) {
        if (maze.grid[z][x] === 1) wallCount++;
        else floorCount++;
      }
    }
    this.totalWalkableCells = Math.max(1, floorCount);
    this.exploredCount = 0;

    // 1. Maze Walls (Modern Dark Composite with Recessed LED Baseboard Trim)
    const wallGeo = trackGeo(new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE));
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.wallMap,
        bumpMap: this.textures.wallBump,
        bumpScale: 0.045,
        emissiveMap: this.textures.wallEmissive,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.85,
        metalness: 0.52,
        roughness: 0.58,
      })
    );
    this.wallMat = wallMat;
    const wallMesh = new THREE.InstancedMesh(wallGeo, wallMat, wallCount);
    wallMesh.castShadow = !this.isSoftwareGl;
    wallMesh.receiveShadow = true;

    let wIdx = 0;
    for (let z = 0; z < maze.size; z++) {
      for (let x = 0; x < maze.size; x++) {
        if (maze.grid[z][x] === 1) {
          _pos.set(x * CELL_SIZE, WALL_HEIGHT / 2, z * CELL_SIZE);
          _mat4.compose(_pos, _quat, _scale);
          wallMesh.setMatrixAt(wIdx++, _mat4);
        }
      }
    }
    wallMesh.instanceMatrix.needsUpdate = true;
    wallMesh.computeBoundingSphere();
    group.add(wallMesh);

    // 2. Sleek Dark Epoxy Floor & Coffered Ceiling Panels (InstancedMesh)
    const tileGeo = trackGeo(new THREE.PlaneGeometry(CELL_SIZE, CELL_SIZE));
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.floorMap,
        roughnessMap: this.textures.floorRoughness,
        metalness: 0.65,
        roughness: 0.44,
      })
    );
    const floorMesh = new THREE.InstancedMesh(tileGeo, floorMat, floorCount);
    floorMesh.receiveShadow = true;

    const ceilMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.ceilingMap,
        metalness: 0.65,
        roughness: 0.72,
      })
    );
    const ceilMesh = new THREE.InstancedMesh(tileGeo, ceilMat, floorCount);

    // Overhead conduit pipes running along open corridors
    const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, CELL_SIZE, 8));
    pipeGeo.rotateX(Math.PI / 2);
    const pipeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b424d,
        metalness: 0.85,
        roughness: 0.35,
      })
    );
    const pipeMesh = new THREE.InstancedMesh(pipeGeo, pipeMat, floorCount);

    const floorQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const ceilQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));

    let fIdx = 0;
    for (let z = 0; z < maze.size; z++) {
      for (let x = 0; x < maze.size; x++) {
        if (maze.grid[z][x] === 0) {
          _pos.set(x * CELL_SIZE, 0, z * CELL_SIZE);
          _mat4.compose(_pos, floorQuat, _scale);
          floorMesh.setMatrixAt(fIdx, _mat4);

          _pos.set(x * CELL_SIZE, WALL_HEIGHT, z * CELL_SIZE);
          _mat4.compose(_pos, ceilQuat, _scale);
          ceilMesh.setMatrixAt(fIdx, _mat4);

          _pos.set(x * CELL_SIZE + 0.9, WALL_HEIGHT - 0.16, z * CELL_SIZE);
          _mat4.compose(_pos, _quat, _scale);
          pipeMesh.setMatrixAt(fIdx, _mat4);

          fIdx++;
        }
      }
    }
    floorMesh.instanceMatrix.needsUpdate = true;
    ceilMesh.instanceMatrix.needsUpdate = true;
    pipeMesh.instanceMatrix.needsUpdate = true;
    floorMesh.computeBoundingSphere();
    ceilMesh.computeBoundingSphere();
    pipeMesh.computeBoundingSphere();
    group.add(floorMesh, ceilMesh, pipeMesh);

    // 3. Modern Recessed Ceiling LED Strips (Instanced across entire huge maze + pooled dynamic PointLights near player)
    this.emergencyLights = [];
    const fixtureGeo = trackGeo(new THREE.BoxGeometry(1.05, 0.05, 0.14));
    const fixtureMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbfe4ff,
        emissive: 0x7dd3fc,
        emissiveIntensity: 1.8,
      })
    );
    this.fixtureMat = fixtureMat;
    if (maze.lightSpots.length > 0) {
      const fixtureMesh = new THREE.InstancedMesh(
        fixtureGeo,
        fixtureMat,
        maze.lightSpots.length
      );
      for (let i = 0; i < maze.lightSpots.length; i++) {
        const spot = maze.lightSpots[i];
        _pos.set(spot.x * CELL_SIZE, WALL_HEIGHT - 0.04, spot.z * CELL_SIZE);
        _mat4.compose(_pos, _quat, _scale);
        fixtureMesh.setMatrixAt(i, _mat4);
      }
      fixtureMesh.instanceMatrix.needsUpdate = true;
      fixtureMesh.computeBoundingSphere();
      group.add(fixtureMesh);
    }

    const poolCount = Math.min(5, maze.lightSpots.length);
    for (let i = 0; i < poolCount; i++) {
      const spot = maze.lightSpots[i];
      const pLight = new THREE.PointLight(0x93c5fd, 1.85, 10.0, 1.8);
      pLight.position.set(spot.x * CELL_SIZE, WALL_HEIGHT - 0.3, spot.z * CELL_SIZE);
      group.add(pLight);
      this.emergencyLights.push({
        light: pLight,
        baseIntensity: 1.85,
        phase: i * 1.7,
      });
    }

    // 3b. Floating Dust Motes (atmospheric 3D depth around player)
    const dustCount = 200;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 18;
      dustPositions[i * 3 + 1] = 0.25 + Math.random() * (WALL_HEIGHT - 0.5);
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    const dustGeo = trackGeo(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = trackMat(
      new THREE.PointsMaterial({
        color: 0xa5b4fc,
        size: 0.035,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      })
    );
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.dustPoints.frustumCulled = false;
    group.add(this.dustPoints);

    // 3c. LIDAR Acoustic Sweep Ring (3D Floor Pulse)
    const scanRingGeo = trackGeo(new THREE.RingGeometry(0.86, 1.0, 48));
    scanRingGeo.rotateX(-Math.PI / 2);
    const scanRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.scanRingMesh = new THREE.Mesh(scanRingGeo, scanRingMat);
    this.scanRingMesh.visible = false;
    group.add(this.scanRingMesh);

    // 4. Power Core Pedestals
    this.coreNodes = [];
    const pedGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.42, 0.65, 12));
    const pedMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262b34,
        metalness: 0.85,
        roughness: 0.32,
      })
    );
    const crystalGeo = trackGeo(new THREE.OctahedronGeometry(0.24, 0));
    const crystalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 2.8,
        metalness: 0.15,
        roughness: 0.12,
      })
    );
    const ringGeo = trackGeo(new THREE.TorusGeometry(0.34, 0.025, 8, 24));
    const ringMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x0891b2,
        emissiveIntensity: 1.5,
        metalness: 0.9,
        roughness: 0.2,
      })
    );
    const cageGeo = trackGeo(new THREE.OctahedronGeometry(0.41, 0));
    const cageMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.45,
      })
    );

    maze.coreSpots.forEach((spot, idx) => {
      const cGroup = new THREE.Group();
      cGroup.position.set(spot.x * CELL_SIZE, 0, spot.z * CELL_SIZE);

      const ped = new THREE.Mesh(pedGeo, pedMat);
      ped.position.y = 0.325;
      ped.castShadow = !this.isSoftwareGl;
      cGroup.add(ped);

      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      crystal.position.y = 1.15;
      cGroup.add(crystal);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 1.15;
      cGroup.add(ring);

      const cage = new THREE.Mesh(cageGeo, cageMat);
      cage.position.y = 1.15;
      cGroup.add(cage);

      const light = new THREE.PointLight(0x22d3ee, 3.2, 7.5, 1.8);
      light.position.y = 1.3;
      cGroup.add(light);

      group.add(cGroup);
      this.coreNodes.push({
        id: idx,
        gridX: spot.x,
        gridZ: spot.z,
        collected: false,
        group: cGroup,
        crystal,
        ring,
        cage,
        light,
      });
    });

    // 5. Exit Blast Door at south perimeter
    const exitWorldX = maze.exitGate.x * CELL_SIZE;
    const exitWorldZ = maze.exitGate.z * CELL_SIZE;

    const doorPanelGeo = trackGeo(
      new THREE.BoxGeometry(CELL_SIZE * 0.5, WALL_HEIGHT * 0.92, 0.26)
    );
    const doorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.doorMap,
        metalness: 0.78,
        roughness: 0.4,
      })
    );

    this.exitLeftDoor = new THREE.Mesh(doorPanelGeo, doorMat);
    this.exitLeftDoor.position.set(
      exitWorldX - CELL_SIZE * 0.25,
      WALL_HEIGHT * 0.46,
      exitWorldZ - CELL_SIZE * 0.35
    );

    this.exitRightDoor = new THREE.Mesh(doorPanelGeo, doorMat);
    this.exitRightDoor.position.set(
      exitWorldX + CELL_SIZE * 0.25,
      WALL_HEIGHT * 0.46,
      exitWorldZ - CELL_SIZE * 0.35
    );
    group.add(this.exitLeftDoor, this.exitRightDoor);

    // Exit status beacon & light
    this.exitBeaconMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 2.5,
      })
    );
    const beacon = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.9, 0.16, 0.2)),
      this.exitBeaconMat
    );
    beacon.position.set(
      exitWorldX,
      WALL_HEIGHT - 0.18,
      exitWorldZ - CELL_SIZE * 0.55
    );
    group.add(beacon);

    this.exitStatusLight = new THREE.PointLight(0xf59e0b, 3.5, 9, 1.8);
    this.exitStatusLight.position.set(
      exitWorldX,
      WALL_HEIGHT - 0.4,
      exitWorldZ - CELL_SIZE * 0.7
    );
    group.add(this.exitStatusLight);

    // Evacuation floor beyond the open blast door
    const escapePad = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(CELL_SIZE, CELL_SIZE)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x064e3b,
          emissive: 0x047857,
          emissiveIntensity: 0.9,
          roughness: 0.4,
        })
      )
    );
    escapePad.rotation.x = -Math.PI / 2;
    escapePad.position.set(exitWorldX, 0.02, exitWorldZ);
    group.add(escapePad);

    // 6. Evil Hunter Robot & A* AI Controller
    this.robotRig = createEvilRobot(
      this.textures.robotArmorMap,
      this.textures.contactShadowMap
    );
    group.add(this.robotRig.root);

    this.robotAI = new RobotAIController(maze.grid, maze.robotStart, {
      cellSize: CELL_SIZE,
      detectionRadius: cfg.sightRange,
      hearingRadius: 11.5,
      patrolSpeed: cfg.robotPatrolSpeed,
      chaseSpeed: cfg.robotChaseSpeed,
      investigateSpeed: (cfg.robotPatrolSpeed + cfg.robotChaseSpeed) * 0.52,
      catchRadius: 1.25,
    });

    this.resetPlayerAndRunState();
    this.callbacks.onMazeReady(maze.grid, this.exploredCells);
  }

  private resetPlayerAndRunState(): void {
    if (!this.mazeData || !this.robotAI || !this.robotRig) return;

    this.playerPos.set(
      this.mazeData.playerStart.x * CELL_SIZE,
      0,
      this.mazeData.playerStart.z * CELL_SIZE
    );
    this.playerVel.set(0, 0, 0);

    // Face toward the first open corridor from (1,1)
    if (this.mazeData.grid[1][2] === 0) {
      this.yaw = -Math.PI / 2;
    } else {
      this.yaw = Math.PI;
    }
    this.pitch = 0;
    this.eyeHeight = STAND_EYE_HEIGHT;

    this.coresCollected = 0;
    this.exitUnlocked = false;
    this.exitDoorOpenProgress = 0;
    this.elapsedSeconds = 0;
    this.timesSpotted = 0;
    this.stamina = 100;
    this.battery = 100;
    this.flashlightOn = true;
    this.crouching = false;
    this.sprintingNow = false;
    this.lastPlayerSpeed = 0;
    this.lastRobotSpeed = 0;
    this.transientNoiseDb = 0;
    this.scanActiveTimer = 0;
    this.scanCooldownTimer = 0;
    this.scanPulseElapsed = 0;
    if (this.scanRingMesh) this.scanRingMesh.visible = false;
    this.cameraShake = 0;
    this.caughtTimer = 0;
    this.statusHint = 'Collect all Power Cores to unlock Exit Bay 04.';
    this.statusHintTimer = 5.0;

    this.exploredCells.fill(0);
    this.exploredCount = 0;
    this.markExploredAroundPlayer();

    this.coreNodes.forEach((c) => {
      c.collected = false;
      c.group.visible = true;
      c.light.intensity = 3.2;
    });

    if (this.exitBeaconMat && this.exitStatusLight) {
      this.exitBeaconMat.color.setHex(0xf59e0b);
      this.exitBeaconMat.emissive.setHex(0xd97706);
      this.exitStatusLight.color.setHex(0xf59e0b);
    }

    this.robotAI.reset(this.mazeData.robotStart);
    this.robotRig.root.position.copy(this.robotAI.position);
    this.robotRig.root.rotation.y = this.robotAI.yaw;

    this.syncCameraTransform();
  }

  private clearLevel(): void {
    if (this.mazeGroup) {
      this.scene.remove(this.mazeGroup);
      this.mazeGroup = null;
    }
    if (this.robotRig) {
      this.robotRig.dispose();
      this.robotRig = null;
    }
    this.levelDisposables.forEach((d) => d.dispose());
    this.levelDisposables = [];
    this.coreNodes = [];
    this.emergencyLights = [];
    this.wallMat = null;
    this.fixtureMat = null;
    this.dustPoints = null;
    this.scanRingMesh = null;
  }

  public startNewGame(difficultyId: DifficultyId): void {
    this.audio.init();
    this.audio.setPaused(false);
    this.buildLevel(difficultyId);
    this.phase = 'playing';
    this.requestPointerLock();
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.init();
    this.audio.setPaused(false);
    this.phase = 'playing';
    this.requestPointerLock();
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.audio.setPaused(true);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.audio.setPaused(true);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.resetPlayerAndRunState();
    this.emitHud();
  }

  public toggleFlashlight(): void {
    if (this.phase !== 'playing') return;
    if (!this.flashlightOn && this.battery <= 2) return;
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick(this.flashlightOn);
    this.emitHud();
  }

  public toggleCrouch(): void {
    if (this.phase !== 'playing') return;
    this.crouching = !this.crouching;
    this.emitHud();
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setVirtualInput(moveX: number, moveY: number, sprint = false): void {
    this.virtualMoveX = moveX;
    this.virtualMoveY = moveY;
    this.virtualSprint = sprint;
  }

  public setTouchSensitivity(scale: number): void {
    this.touchSensitivity = THREE.MathUtils.clamp(scale, 0.4, 2.2);
  }

  public triggerQuickTurn(): void {
    if (this.phase !== 'playing') return;
    this.quickTurnRemaining = Math.PI;
  }

  public triggerLidarScan(): void {
    if (this.phase !== 'playing' || this.scanCooldownTimer > 0) return;
    this.audio.init();
    this.scanActiveTimer = 2.5;
    this.scanCooldownTimer = 8.0;
    this.scanPulseElapsed = 0;
    this.transientNoiseDb = Math.max(this.transientNoiseDb, 64);
    if (this.scanRingMesh) {
      this.scanRingMesh.position.set(this.playerPos.x, 0.08, this.playerPos.z);
      this.scanRingMesh.scale.set(0.5, 1, 0.5);
      this.scanRingMesh.visible = true;
    }
    this.audio.playSonarPing();
    this.statusHint = 'LIDAR sweep active · Sentinel bearing locked.';
    this.statusHintTimer = 2.4;
    this.emitHud();
  }

  public rotateLookBy(deltaYaw: number, deltaPitch: number): void {
    if (this.phase !== 'playing') return;
    this.yaw -= deltaYaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch - deltaPitch, -1.25, 1.25);
  }

  public requestPointerLock(): void {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Fallback drag-look & keyboard look still work seamlessly
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    canvas.addEventListener('touchstart', this.onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', this.onTouchMove, { passive: true });
    canvas.addEventListener('touchend', this.onTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', this.onTouchEnd, { passive: true });
    canvas.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onTouchStart = (e: TouchEvent): void => {
    if (this.phase !== 'playing') return;
    this.audio.init();
    if (this.lookTouchId !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    this.lookTouchId = touch.identifier;
    this.lastDragX = touch.clientX;
    this.lastDragY = touch.clientY;
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (this.phase !== 'playing' || this.lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.lookTouchId) {
        const dx = touch.clientX - this.lastDragX;
        const dy = touch.clientY - this.lastDragY;
        this.lastDragX = touch.clientX;
        this.lastDragY = touch.clientY;
        const mult = 0.005 * this.touchSensitivity;
        this.yaw -= dx * mult;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * mult, -1.25, 1.25);
        break;
      }
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    if (this.lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.lookTouchId) {
        this.lookTouchId = null;
        break;
      }
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost();
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked =
      document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked && this.phase === 'playing') {
      // Allow drag-look without forcing pause if pointer lock was released
      this.emitHud();
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    this.audio.init();
    if (!this.pointerLocked) {
      this.isDraggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.requestPointerLock();
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    if (this.pointerLocked) {
      this.yaw -= e.movementX * 0.0022;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - e.movementY * 0.0022,
        -1.25,
        1.25
      );
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.yaw -= dx * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -1.25, 1.25);
    }
  };

  private onMouseUp = (): void => {
    this.isDraggingLook = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys[e.code] = true;

    if (
      this.phase === 'playing' &&
      (e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight')
    ) {
      e.preventDefault();
    }

    if (e.code === 'KeyF' && !e.repeat) {
      this.toggleFlashlight();
    } else if (
      (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') &&
      !e.repeat
    ) {
      this.toggleCrouch();
    } else if (e.code === 'KeyX' && !e.repeat) {
      this.triggerQuickTurn();
    } else if (e.code === 'Space' && !e.repeat) {
      this.triggerLidarScan();
    } else if (e.code === 'KeyM' && !e.repeat && this.phase === 'playing') {
      this.callbacks.onToggleMap?.();
    } else if (e.code === 'KeyV' && !e.repeat) {
      this.callbacks.onToggleMute?.();
    } else if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
      if (this.phase === 'playing') {
        this.pauseGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private markExploredAroundPlayer(): void {
    if (!this.mazeData) return;
    const n = this.mazeData.size;
    const grid = this.mazeData.grid;
    const gx = Math.round(this.playerPos.x / CELL_SIZE);
    const gz = Math.round(this.playerPos.z / CELL_SIZE);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = gx + dx;
        const cz = gz + dz;
        if (cx >= 0 && cx < n && cz >= 0 && cz < n) {
          const idx = cz * n + cx;
          if (this.exploredCells[idx] === 0) {
            this.exploredCells[idx] = 1;
            if (grid[cz][cx] === 0) {
              this.exploredCount++;
            }
          }
        }
      }
    }
  }

  private resolveWallCollision(pos: THREE.Vector3, radius: number): void {
    if (!this.mazeData) return;
    const grid = this.mazeData.grid;
    const n = this.mazeData.size;
    const halfCell = CELL_SIZE / 2;

    const minGx = Math.max(0, Math.floor((pos.x - radius) / CELL_SIZE + 0.5));
    const maxGx = Math.min(n - 1, Math.floor((pos.x + radius) / CELL_SIZE + 0.5));
    const minGz = Math.max(0, Math.floor((pos.z - radius) / CELL_SIZE + 0.5));
    const maxGz = Math.min(n - 1, Math.floor((pos.z + radius) / CELL_SIZE + 0.5));

    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const isClosedExit =
          !this.exitUnlocked &&
          gx === this.mazeData.exitGate.x &&
          gz === this.mazeData.exitGate.z;

        if (grid[gz][gx] !== 1 && !isClosedExit) continue;

        const boxMinX = gx * CELL_SIZE - halfCell;
        const boxMaxX = gx * CELL_SIZE + halfCell;
        const boxMinZ = gz * CELL_SIZE - halfCell;
        const boxMaxZ = gz * CELL_SIZE + halfCell;

        const closestX = THREE.MathUtils.clamp(pos.x, boxMinX, boxMaxX);
        const closestZ = THREE.MathUtils.clamp(pos.z, boxMinZ, boxMaxZ);

        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = radius - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            pos.z -= radius;
          }
        }
      }
    }
  }

  private syncCameraTransform(): void {
    const shakeX =
      this.cameraShake > 0.001 ? (Math.random() - 0.5) * this.cameraShake : 0;
    const shakeY =
      this.cameraShake > 0.001 ? (Math.random() - 0.5) * this.cameraShake : 0;

    this.camera.position.set(
      this.playerPos.x + shakeX,
      this.eyeHeight + Math.sin(this.bobPhase) * 0.045 + shakeY,
      this.playerPos.z
    );
    _euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
  }

  private updateTitleShowcase(dt: number, elapsed: number): void {
    if (!this.mazeData || !this.robotRig || !this.robotAI) return;
    // Gently orbit camera down the opening corridor with patrolling robot preview
    const cx = this.mazeData.playerStart.x * CELL_SIZE;
    const cz = this.mazeData.playerStart.z * CELL_SIZE;
    this.camera.position.set(
      cx + Math.sin(elapsed * 0.28) * 0.45,
      1.7,
      cz + Math.cos(elapsed * 0.28) * 0.45
    );
    const lookAngle = this.yaw + Math.sin(elapsed * 0.22) * 0.22;
    _euler.set(-0.04, lookAngle, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);

    this.flashlight.intensity = 20;
    this.robotRig.updateAnimation(dt, 0.5, 'patrol', elapsed, false);
  }

  private updatePlaying(dt: number, elapsed: number): void {
    if (!this.mazeData || !this.robotAI || !this.robotRig) return;

    this.elapsedSeconds += dt;
    if (this.statusHintTimer > 0) {
      this.statusHintTimer -= dt;
      if (this.statusHintTimer <= 0) this.statusHint = '';
    }
    if (this.scanActiveTimer > 0) {
      this.scanActiveTimer = Math.max(0, this.scanActiveTimer - dt);
    }
    if (this.scanCooldownTimer > 0) {
      this.scanCooldownTimer = Math.max(0, this.scanCooldownTimer - dt);
    }
    if (this.transientNoiseDb > 0) {
      this.transientNoiseDb = Math.max(0, this.transientNoiseDb - 26 * dt);
    }
    if (this.scanRingMesh && this.scanRingMesh.visible) {
      this.scanPulseElapsed += dt;
      const t = this.scanPulseElapsed / 1.5;
      if (t >= 1) {
        this.scanRingMesh.visible = false;
      } else {
        const radius = 0.8 + t * 24;
        this.scanRingMesh.scale.set(radius, 1, radius);
        const mat = this.scanRingMesh.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - t) * 0.65;
      }
    }

    // Smooth 180° quick-turn animation for mobile escape maneuvers
    if (this.quickTurnRemaining > 0.001) {
      const step = Math.min(this.quickTurnRemaining, dt * 13.5);
      this.yaw += step;
      this.quickTurnRemaining -= step;
    }

    // Keyboard turn fallback (Q/E or Left/Right Arrows)
    const turnInput =
      (this.keys['KeyQ'] || this.keys['ArrowLeft'] ? 1 : 0) -
      (this.keys['KeyE'] || this.keys['ArrowRight'] ? 1 : 0);
    if (turnInput !== 0) {
      this.yaw += turnInput * 2.15 * dt;
    }

    // Movement input
    const moveForward =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) +
      this.virtualMoveY;
    const moveStrafe =
      (this.keys['KeyD'] ? 1 : 0) -
      (this.keys['KeyA'] ? 1 : 0) +
      this.virtualMoveX;

    const isMoving = Math.abs(moveForward) > 0.05 || Math.abs(moveStrafe) > 0.05;
    const wantsSprint =
      (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.virtualSprint) &&
      !this.crouching &&
      moveForward > 0.1;

    let sprinting = false;
    if (wantsSprint && isMoving && this.stamina > 4) {
      sprinting = true;
      this.stamina = Math.max(0, this.stamina - 24 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + (isMoving ? 10 : 18) * dt);
    }
    this.sprintingNow = sprinting;

    // Flashlight battery drain / trickle recharge when off
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - 1.5 * dt);
      if (this.battery <= 0.1) {
        this.flashlightOn = false;
        this.audio.playFlashlightClick(false);
        this.statusHint = 'Flashlight depleted. Recharge off.';
        this.statusHintTimer = 3;
      }
    } else {
      this.battery = Math.min(100, this.battery + 4.8 * dt);
    }

    // Low-battery subtle flicker
    if (this.flashlightOn) {
      const flicker =
        this.battery < 18 && Math.sin(elapsed * 37) > 0.65 ? 0.3 : 1.0;
      this.flashlight.intensity = 26 * flicker;
    } else {
      this.flashlight.intensity = 0;
    }

    // Target speed & smooth velocity damping
    const maxSpeed = this.crouching ? 2.1 : sprinting ? 5.65 : 3.65;
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    _pos.set(0, 0, 0);
    _pos.addScaledVector(_forward, moveForward);
    _pos.addScaledVector(_right, moveStrafe);
    if (_pos.lengthSq() > 1) _pos.normalize();

    const targetVx = _pos.x * maxSpeed;
    const targetVz = _pos.z * maxSpeed;
    const dampLambda = 1 - Math.exp(-12 * dt);
    this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, targetVx, dampLambda);
    this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, targetVz, dampLambda);

    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.resolveWallCollision(this.playerPos, PLAYER_RADIUS);

    // Smooth crouch eye height & FOV sprint kick
    const targetEye = this.crouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 11, dt);
    const targetFov = sprinting ? 78 : this.crouching ? 68 : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, dt);
      this.camera.updateProjectionMatrix();
    }

    // Head bob & player footsteps
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    this.lastPlayerSpeed = horizSpeed < 0.05 ? 0 : horizSpeed;
    if (horizSpeed > 0.35) {
      this.bobPhase += dt * (sprinting ? 13 : this.crouching ? 6.5 : 9.2);
      const stepCycle = Math.floor(this.bobPhase / Math.PI);
      if (stepCycle !== this.lastStepCycle) {
        this.lastStepCycle = stepCycle;
        this.audio.playPlayerStep(sprinting, this.crouching);
      }
    }

    this.markExploredAroundPlayer();

    // Update Power Cores rotation, distance-gated PointLight, & pickup check
    for (const core of this.coreNodes) {
      if (core.collected) continue;
      const dist = Math.hypot(
        this.playerPos.x - core.group.position.x,
        this.playerPos.z - core.group.position.z
      );
      core.light.visible = dist < 24;
      core.crystal.rotation.y = elapsed * 1.8 + core.id;
      core.crystal.position.y = 1.15 + Math.sin(elapsed * 2.5 + core.id) * 0.09;
      core.ring.rotation.x = elapsed * 1.4;
      core.ring.rotation.z = elapsed * 0.9;
      core.cage.rotation.y = -elapsed * 1.05 + core.id;
      core.cage.rotation.x = elapsed * 0.6;
      core.cage.position.y = core.crystal.position.y;

      if (dist < 1.35) {
        core.collected = true;
        core.group.visible = false;
        this.coresCollected++;
        this.transientNoiseDb = 84;
        this.audio.playCorePickup();
        // Alert the robot to the power fluctuation noise!
        this.robotAI.alertToNoise(core.group.position);

        if (this.coresCollected >= this.coreNodes.length) {
          this.exitUnlocked = true;
          this.audio.playExitUnlocked();
          this.statusHint = 'Exit Bay 04 unlocked! Reach the southern blast gate.';
          this.statusHintTimer = 7.0;
          if (this.exitBeaconMat && this.exitStatusLight) {
            this.exitBeaconMat.color.setHex(0x10b981);
            this.exitBeaconMat.emissive.setHex(0x059669);
            this.exitStatusLight.color.setHex(0x10b981);
          }
        } else {
          const remaining = this.coreNodes.length - this.coresCollected;
          this.statusHint = `Core secured · ${remaining} remaining. The Sentinel heard the surge.`;
          this.statusHintTimer = 4.0;
        }
      }
    }

    // Animate Blast Door opening once unlocked
    if (this.exitUnlocked && this.exitLeftDoor && this.exitRightDoor) {
      this.exitDoorOpenProgress = Math.min(1, this.exitDoorOpenProgress + dt * 0.85);
      const baseX = this.mazeData.exitGate.x * CELL_SIZE;
      const offset = CELL_SIZE * (0.25 + this.exitDoorOpenProgress * 0.45);
      this.exitLeftDoor.position.x = baseX - offset;
      this.exitRightDoor.position.x = baseX + offset;

      // Check escape trigger
      const ex = this.mazeData.exitGate.x * CELL_SIZE;
      const ez = this.mazeData.exitGate.z * CELL_SIZE;
      if (
        Math.hypot(this.playerPos.x - ex, this.playerPos.z - ez) < 1.35
      ) {
        this.phase = 'escaped';
        this.audio.playVictory();
        if (document.pointerLockElement === this.renderer.domElement) {
          document.exitPointerLock();
        }
        this.emitHud();
        return;
      }
    }

    // Update Evil Robot AI (A* pathfinding + detection radius)
    const prevRx = this.robotAI.position.x;
    const prevRz = this.robotAI.position.z;
    const aiResult = this.robotAI.update({
      dt,
      playerWorldPos: this.playerPos,
      playerFlashlightOn: this.flashlightOn,
      playerSprinting: sprinting && isMoving,
      playerCrouching: this.crouching,
    });
    this.lastRobotSpeed = Math.hypot(
      this.robotAI.position.x - prevRx,
      this.robotAI.position.z - prevRz
    ) / Math.max(0.001, dt);

    if (aiResult.stateChanged && aiResult.alertState === 'hunt') {
      this.timesSpotted++;
      this.audio.playRobotAlert();
      this.statusHint = 'Targeted! Break line-of-sight around corners.';
      this.statusHintTimer = 3.5;
    }

    this.robotRig.root.position.copy(this.robotAI.position);
    this.robotRig.root.rotation.y = this.robotAI.yaw;

    const robotStepped = this.robotRig.updateAnimation(
      dt,
      aiResult.moveSpeedRatio,
      aiResult.alertState,
      elapsed,
      false
    );

    if (robotStepped) {
      // Stereo panning relative to player's look right vector
      _toRobot.subVectors(this.robotAI.position, this.playerPos).normalize();
      const pan = _toRobot.dot(_right);
      this.audio.playRobotStomp(aiResult.distanceToPlayer, pan);
      if (aiResult.distanceToPlayer < 9) {
        this.cameraShake = Math.max(
          this.cameraShake,
          (1 - aiResult.distanceToPlayer / 9) * 0.055
        );
      }
    }

    // Heartbeat tension audio when robot is near
    const danger = THREE.MathUtils.clamp(
      1 - (aiResult.distanceToPlayer - 2.0) / 14.0,
      0,
      1
    );
    if (danger > 0.12) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.audio.playHeartbeat(danger);
        this.heartbeatTimer = THREE.MathUtils.lerp(1.05, 0.38, danger);
      }
    }

    // Caught by the Evil Robot -> short jumpscare lunge before game over screen
    if (aiResult.caughtPlayer) {
      this.phase = 'caught';
      this.caughtTimer = 0.65;
      this.audio.playCaughtSting();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
      this.emitHud();
    }

    this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 10, dt);
    this.syncCameraTransform();
  }

  private updateCaughtSequence(dt: number, elapsed: number): void {
    if (!this.robotRig || !this.robotAI) return;
    if (this.caughtTimer > 0) {
      this.caughtTimer -= dt;
      // Snap camera toward the lunging robot's crimson face
      const targetYaw = Math.atan2(
        this.playerPos.x - this.robotAI.position.x,
        this.playerPos.z - this.robotAI.position.z
      );
      this.yaw = targetYaw;
      this.pitch = 0.14;
      this.cameraShake = 0.07;
      this.robotRig.root.rotation.y = targetYaw + Math.PI;
      this.robotRig.updateAnimation(dt, 0, 'hunt', elapsed, true);
      this.syncCameraTransform();
    }
  }

  private readonly nearestLightIdx = new Int32Array(5);
  private readonly nearestLightDist = new Float32Array(5);

  private updateEmergencyLights(elapsed: number): void {
    if (this.mazeData && this.emergencyLights.length > 0) {
      const spots = this.mazeData.lightSpots;
      const poolLen = Math.min(this.emergencyLights.length, 5);
      this.nearestLightIdx.fill(-1);
      this.nearestLightDist.fill(Infinity);

      for (let i = 0; i < spots.length; i++) {
        const dx = spots[i].x * CELL_SIZE - this.playerPos.x;
        const dz = spots[i].z * CELL_SIZE - this.playerPos.z;
        const d2 = dx * dx + dz * dz;

        if (d2 < this.nearestLightDist[poolLen - 1]) {
          let insertAt = poolLen - 1;
          while (insertAt > 0 && d2 < this.nearestLightDist[insertAt - 1]) {
            this.nearestLightDist[insertAt] = this.nearestLightDist[insertAt - 1];
            this.nearestLightIdx[insertAt] = this.nearestLightIdx[insertAt - 1];
            insertAt--;
          }
          this.nearestLightDist[insertAt] = d2;
          this.nearestLightIdx[insertAt] = i;
        }
      }

      for (let p = 0; p < poolLen; p++) {
        const idx = this.nearestLightIdx[p];
        if (idx >= 0) {
          const spot = spots[idx];
          this.emergencyLights[p].light.position.set(
            spot.x * CELL_SIZE,
            WALL_HEIGHT - 0.3,
            spot.z * CELL_SIZE
          );
        }
      }
    }

    const isHunt = this.robotAI?.alertState === 'hunt';
    const isInvestigate = this.robotAI?.alertState === 'investigate';

    if (this.wallMat) {
      this.wallMat.emissive.setHex(
        isHunt ? 0xef4444 : isInvestigate ? 0xf59e0b : 0x38bdf8
      );
      this.wallMat.emissiveIntensity = isHunt
        ? 1.15 + Math.sin(elapsed * 8) * 0.35
        : 0.75;
    }

    if (this.fixtureMat) {
      this.fixtureMat.emissive.setHex(isHunt ? 0xdc2626 : 0x7dd3fc);
      this.fixtureMat.color.setHex(isHunt ? 0xf87171 : 0xbfe4ff);
    }

    if (this.dustPoints) {
      this.dustPoints.position.set(
        this.playerPos.x + Math.sin(elapsed * 0.15) * 0.35,
        Math.sin(elapsed * 0.25) * 0.08,
        this.playerPos.z + Math.cos(elapsed * 0.12) * 0.35
      );
    }

    for (const item of this.emergencyLights) {
      item.light.color.setHex(isHunt ? 0xff2b2b : 0x93c5fd);
      const pulse = isHunt
        ? 0.65 + 0.55 * Math.sin(elapsed * 8.0 + item.phase)
        : 0.72 + 0.25 * Math.sin(elapsed * 2.7 + item.phase);
      const glitch = Math.sin(elapsed * 23 + item.phase) > 0.94 ? 0.18 : 1.0;
      item.light.intensity = item.baseIntensity * pulse * glitch;
    }
  }

  private emitHud(): void {
    if (!this.mazeData || !this.robotAI) return;
    const dx = this.robotAI.position.x - this.playerPos.x;
    const dz = this.robotAI.position.z - this.playerPos.z;
    const dist = Math.hypot(dx, dz);
    const danger = THREE.MathUtils.clamp(1 - (dist - 2.0) / 14.0, 0, 1);

    const headingDeg =
      ((((-this.yaw * 180) / Math.PI) % 360) + 360) % 360;
    const robotBearingDeg =
      (((Math.atan2(dx, -dz) * 180) / Math.PI) % 360 + 360) % 360;

    const moving = this.lastPlayerSpeed > 0.35;
    const baseDb = moving
      ? this.crouching
        ? 36
        : this.sprintingNow
          ? 78
          : 54
      : this.crouching
        ? 18
        : 24;
    const noiseDb = Math.round(Math.max(baseDb, this.transientNoiseDb));
    const explorationPct = Math.min(
      100,
      Math.round((this.exploredCount / this.totalWalkableCells) * 100)
    );

    const cores: CoreMarker[] = this.coreNodes.map((c) => ({
      id: c.id,
      gridX: c.gridX,
      gridZ: c.gridZ,
      collected: c.collected,
    }));

    this.callbacks.onHudUpdate({
      phase: this.phase,
      coresCollected: this.coresCollected,
      totalCores: this.coreNodes.length,
      exitUnlocked: this.exitUnlocked,
      stamina: this.stamina,
      battery: this.battery,
      flashlightOn: this.flashlightOn,
      crouching: this.crouching,
      sprinting: this.sprintingNow,
      robotState: this.robotAI.alertState,
      robotDistance: dist,
      dangerLevel: danger,
      elapsedSeconds: this.elapsedSeconds,
      timesSpotted: this.timesSpotted,
      pointerLocked: this.pointerLocked,
      playerGridX: this.playerPos.x / CELL_SIZE,
      playerGridZ: this.playerPos.z / CELL_SIZE,
      playerYaw: this.yaw,
      playerSpeed: this.lastPlayerSpeed,
      headingDeg,
      noiseDb,
      explorationPct,
      robotGridX: this.robotAI.position.x / CELL_SIZE,
      robotGridZ: this.robotAI.position.z / CELL_SIZE,
      robotSpeed: this.lastRobotSpeed,
      robotBearingDeg,
      robotVisibleOnScanner:
        dist < 13 ||
        this.robotAI.alertState === 'hunt' ||
        this.scanActiveTimer > 0,
      scanActive: this.scanActiveTimer > 0,
      scanCooldown: Math.max(0, this.scanCooldownTimer),
      exitGridX: this.mazeData.exitGate.x,
      exitGridZ: this.mazeData.exitGate.z,
      cores,
      statusHint: this.statusHint,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      const elapsed = now / 1000;

      this.updateEmergencyLights(elapsed);

      if (this.phase === 'title') {
        this.updateTitleShowcase(dt, elapsed);
      } else if (this.phase === 'playing') {
        this.updatePlaying(dt, elapsed);
        this.hudEmitAccum += dt;
        if (this.hudEmitAccum >= 0.08) {
          this.hudEmitAccum = 0;
          this.emitHud();
        }
      } else if (this.phase === 'caught') {
        this.updateCaughtSequence(dt, elapsed);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onMouseDown);
    canvas.removeEventListener('touchstart', this.onTouchStart);
    canvas.removeEventListener('touchmove', this.onTouchMove);
    canvas.removeEventListener('touchend', this.onTouchEnd);
    canvas.removeEventListener('touchcancel', this.onTouchEnd);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearLevel();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
