import React, { useEffect, useRef, useState } from 'react';
import {
  getPersonaById,
  MAGIC_MODEL_FORMS,
  TUTOR_PERSONAS,
  type MagicModelFormId,
  type TutorPersonaId,
} from '../data/tutorPersonas';
import { buildMagic3DModel, type MagicModelHandle } from './magicModels';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  RotateCw,
  RefreshCw,
  Mic,
  MicOff,
  Volume2,
  Loader2,
  Lock,
  Unlock,
  Square,
} from 'lucide-react';
import { getApiUrl } from '../utils/apiBase';
import type {
  CharacterId,
  GlobalModelMeta,
  MovementStyle,
  TouchZone,
  TutorMode,
  VoiceState,
} from '../types';

function getAvatarAuthHeaders(): Record<string, string> {
  try {
    const tok = window.sessionStorage.getItem('tricka4if_auth_token') || '';
    if (tok && tok !== '__cookie__') {
      return { Authorization: `Bearer ${tok}` };
    }
  } catch {
    // Ignore storage access errors
  }
  return {};
}

interface AvatarStageProps {
  mode: TutorMode;
  onModeChange: (mode: TutorMode) => void;
  characterId?: CharacterId;
  movementStyle?: MovementStyle;
  voiceState: VoiceState;
  isSpeaking: boolean;
  isActiveView?: boolean;
  modelLocked: boolean;
  globalModelMeta?: GlobalModelMeta | null;
  onGlobalModelMetaSync?: (meta: GlobalModelMeta) => void;
  onToggleModelLock: () => void;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  freqDataRef: React.MutableRefObject<Uint8Array<ArrayBuffer> | null>;
  audioElRef: React.RefObject<HTMLAudioElement | null>;
  onAvatarTouch: (zone: TouchZone) => void;
  onPlayChime: () => void;
  onModelStatusChange?: (loaded: boolean, label: string) => void;
  liveCaption?: { speaker: 'you' | 'tutor' | 'listening'; text: string } | null;
  compactMobile?: boolean;
  fullScreen?: boolean;
}

interface MorphBinding {
  mesh: THREE.Mesh;
  openIdx: number[];
  wideIdx: number[];
  roundIdx: number[];
  smileIdx: number[];
  blinkIdx: number[];
}

interface BoneRest {
  bone: THREE.Object3D;
  rx: number;
  ry: number;
  rz: number;
}

interface RigBones {
  hips: BoneRest | null;
  head: BoneRest | null;
  neck: BoneRest | null;
  spine: BoneRest | null;
  jaw: BoneRest | null;
  leftArm: BoneRest | null;
  rightArm: BoneRest | null;
  leftForearm: BoneRest | null;
  rightForearm: BoneRest | null;
}

const TOUCH_ZONE_LABELS: Record<TouchZone, string> = {
  head: 'মাথায় ছুঁয়েছ!',
  face: 'গালে ছুঁয়েছ!',
  shoulder: 'কাঁধে ছুঁয়েছ!',
  hand: 'হাতে ছুঁয়েছ!',
  torso: 'বডিতে ছুঁয়েছ!',
};

const CAM_POSE_KEY = 'cyber_cam_pose_v1';
const YAW_STORAGE_KEY = 'cyber_avatar_yaw';

const EXCLUDED_MOUTH_MORPH =
  /close|frown|press|shrug|roll|dimple|sneer|forward|upper|lower|corner|left$|right$|_l$|_r$/i;

function collectMorphTargets(root: THREE.Object3D): MorphBinding[] {
  const bindings: MorphBinding[] = [];

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
    const dict = mesh.morphTargetDictionary;
    const keys = Object.keys(dict);
    if (!keys.length) return;

    const entry: MorphBinding = {
      mesh,
      openIdx: [],
      wideIdx: [],
      roundIdx: [],
      smileIdx: [],
      blinkIdx: [],
    };

    for (const key of keys) {
      const k = key.toLowerCase();
      const idx = dict[key];

      if (/blink|eye_?close|eyesclosed|fcl_eye_close/.test(k)) {
        entry.blinkIdx.push(idx);
      } else if (/smile|mouthsmile|fcl_mth_fun|happy|grin/.test(k)) {
        entry.smileIdx.push(idx);
      } else if (
        /^(jaw_?open|mouth_?open|viseme_?aa|vrc\.v_aa|fcl_mth_a|aa|a)$/.test(k) ||
        (/jaw_?open|mouth_?open|viseme_?aa|vrc\.v_aa|fcl_mth_a/.test(k) &&
          !/close|left|right|forward/.test(k))
      ) {
        entry.openIdx.push(idx);
      } else if (
        /viseme_?e|viseme_?i|viseme_?ee|viseme_?ih|vrc\.v_ee|vrc\.v_ih|fcl_mth_e|fcl_mth_i|mouthstretch|wide/.test(
          k
        )
      ) {
        entry.wideIdx.push(idx);
      } else if (
        /viseme_?o|viseme_?u|viseme_?oh|viseme_?ou|vrc\.v_oh|vrc\.v_ou|fcl_mth_o|fcl_mth_u|pucker|funnel/.test(
          k
        )
      ) {
        entry.roundIdx.push(idx);
      } else if (/mouth|mth|viseme|lip/.test(k) && !EXCLUDED_MOUTH_MORPH.test(k)) {
        entry.openIdx.push(idx);
      }
    }

    if (
      entry.openIdx.length ||
      entry.wideIdx.length ||
      entry.roundIdx.length ||
      entry.smileIdx.length ||
      entry.blinkIdx.length
    ) {
      bindings.push(entry);
    }
  });

  return bindings;
}

function makeBoneRest(obj: THREE.Object3D): BoneRest {
  return {
    bone: obj,
    rx: obj.rotation.x,
    ry: obj.rotation.y,
    rz: obj.rotation.z,
  };
}

function collectRigBones(root: THREE.Object3D): RigBones {
  const rig: RigBones = {
    hips: null,
    head: null,
    neck: null,
    spine: null,
    jaw: null,
    leftArm: null,
    rightArm: null,
    leftForearm: null,
    rightForearm: null,
  };

  root.traverse((obj) => {
    const isBoneLike = (obj as THREE.Bone).isBone || obj.type === 'Bone';
    if (!isBoneLike) return;
    const n = obj.name.toLowerCase();

    if (!rig.hips && /hips|pelvis|mixamorig:?hips/.test(n)) {
      rig.hips = makeBoneRest(obj);
    } else if (!rig.jaw && /jaw|lower_?jaw|chin/.test(n)) {
      rig.jaw = makeBoneRest(obj);
    } else if (!rig.head && /(^|[:_.\s-])head($|[:_.\s-]|$)/.test(n) && !/top|end/.test(n)) {
      rig.head = makeBoneRest(obj);
    } else if (!rig.neck && /neck/.test(n)) {
      rig.neck = makeBoneRest(obj);
    } else if (!rig.spine && /spine2|upper_?chest|chest|spine1|spine/.test(n)) {
      rig.spine = makeBoneRest(obj);
    } else if (
      !rig.leftArm &&
      /(left|l_|_l)(upper_?arm|arm|shoulder)|mixamorig:?leftarm|cc_base_l_upperarm/.test(n) &&
      !/fore|lower|hand/.test(n)
    ) {
      rig.leftArm = makeBoneRest(obj);
    } else if (
      !rig.rightArm &&
      /(right|r_|_r)(upper_?arm|arm|shoulder)|mixamorig:?rightarm|cc_base_r_upperarm/.test(n) &&
      !/fore|lower|hand/.test(n)
    ) {
      rig.rightArm = makeBoneRest(obj);
    } else if (
      !rig.leftForearm &&
      /(left|l_|_l)(forearm|lower_?arm)|mixamorig:?leftforearm/.test(n)
    ) {
      rig.leftForearm = makeBoneRest(obj);
    } else if (
      !rig.rightForearm &&
      /(right|r_|_r)(forearm|lower_?arm)|mixamorig:?rightforearm/.test(n)
    ) {
      rig.rightForearm = makeBoneRest(obj);
    }
  });

  return rig;
}

function normalizeYawRad(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return Math.abs(a) < 0.001 ? 0 : a;
}

function snapCardinalYaw(rad: number): number {
  const norm = normalizeYawRad(rad);
  const step = Math.PI / 2;
  const nearest = Math.round(norm / step) * step;
  return Math.abs(norm - nearest) < 0.35 ? normalizeYawRad(nearest) : norm;
}

function detectAutoFrontYaw(model: THREE.Object3D): number {
  model.updateMatrixWorld(true);
  const tmp = new THREE.Vector3();
  const boxCenter = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());

  const findPairVec = (leftRx: RegExp, rightRx: RegExp): { left: THREE.Vector3; right: THREE.Vector3 } | null => {
    let leftVec: THREE.Vector3 | null = null;
    let rightVec: THREE.Vector3 | null = null;
    model.traverse((obj) => {
      const name = obj.name || '';
      if (!name) return;
      if (!leftVec && leftRx.test(name)) {
        leftVec = obj.getWorldPosition(new THREE.Vector3());
      } else if (!rightVec && rightRx.test(name)) {
        rightVec = obj.getWorldPosition(new THREE.Vector3());
      }
    });
    if (leftVec && rightVec) {
      return { left: leftVec, right: rightVec };
    }
    return null;
  };

  // Match VRoid (J_Bip_L_*), Mixamo (mixamorig:Left*), Blender (*.L / *_L), Standard (Left*)
  const pairs: Array<[RegExp, RegExp]> = [
    [
      /(?:^|[:_.\s-])(?:j_bip_l_eye|left_?eye|eye_?l|eyeball_?l|l_eye)(?:$|[:_.\s-])/i,
      /(?:^|[:_.\s-])(?:j_bip_r_eye|right_?eye|eye_?r|eyeball_?r|r_eye)(?:$|[:_.\s-])/i,
    ],
    [
      /(?:j_bip_l_shoulder|mixamorig:?leftshoulder|(?:^|[:_.\s-])left_?shoulder|shoulder[._-]l$)/i,
      /(?:j_bip_r_shoulder|mixamorig:?rightshoulder|(?:^|[:_.\s-])right_?shoulder|shoulder[._-]r$)/i,
    ],
    [
      /(?:j_bip_l_upper_?arm|mixamorig:?leftarm|cc_base_l_upperarm|(?:^|[:_.\s-])left_?(?:upper_?)?arm|(?:upper_?)?arm[._-]l$)/i,
      /(?:j_bip_r_upper_?arm|mixamorig:?rightarm|cc_base_r_upperarm|(?:^|[:_.\s-])right_?(?:upper_?)?arm|(?:upper_?)?arm[._-]r$)/i,
    ],
    [
      /(?:j_bip_l_hand|mixamorig:?lefthand|(?:^|[:_.\s-])left_?hand|hand[._-]l$)/i,
      /(?:j_bip_r_hand|mixamorig:?righthand|(?:^|[:_.\s-])right_?hand|hand[._-]r$)/i,
    ],
    [
      /(?:j_bip_l_foot|j_bip_l_toe|mixamorig:?leftfoot|(?:^|[:_.\s-])left_?foot|foot[._-]l$)/i,
      /(?:j_bip_r_foot|j_bip_r_toe|mixamorig:?rightfoot|(?:^|[:_.\s-])right_?foot|foot[._-]r$)/i,
    ],
  ];

  let accumFx = 0;
  let accumFz = 0;
  let pairCount = 0;
  for (const [lRx, rRx] of pairs) {
    const pair = findPairVec(lRx, rRx);
    if (!pair) continue;
    const lx = pair.left.x - pair.right.x;
    const lz = pair.left.z - pair.right.z;
    const dist = Math.hypot(lx, lz);
    if (dist > 0.03) {
      // (Left - Right) x Up(0,1,0) => (-lz, +lx) points toward character's front
      accumFx += -lz / dist;
      accumFz += lx / dist;
      pairCount += 1;
    }
  }

  // Also check explicit facial / toe landmarks relative to body/head center
  const faceSum = new THREE.Vector3();
  let faceCount = 0;
  const headCenter = new THREE.Vector3();
  let hasHeadCenter = false;
  model.traverse((obj) => {
    const n = (obj.name || '').toLowerCase();
    if (!n) return;
    if (!hasHeadCenter && /(^|[:_.\s-])head($|[:_.\s-])/.test(n) && !/top|end/.test(n)) {
      obj.getWorldPosition(headCenter);
      hasHeadCenter = true;
    }
    if (/(eye|iris|pupil|nose|mouth|jaw|lip|face|visor|bang|toe)/.test(n) && !/back|rear/.test(n)) {
      const box = new THREE.Box3().setFromObject(obj);
      if (!box.isEmpty()) {
        box.getCenter(tmp);
        faceSum.add(tmp);
        faceCount += 1;
      }
    }
  });

  if (pairCount > 0 && Math.hypot(accumFx, accumFz) > 0.1) {
    if (faceCount > 0) {
      const faceCenter = faceSum.divideScalar(faceCount);
      const refOrigin = hasHeadCenter ? headCenter : boxCenter;
      const dfx = faceCenter.x - refOrigin.x;
      const dfz = faceCenter.z - refOrigin.z;
      if (Math.hypot(dfx, dfz) > 0.015 && accumFx * dfx + accumFz * dfz < 0) {
        accumFx = -accumFx;
        accumFz = -accumFz;
      }
    }
    return snapCardinalYaw(Math.atan2(-accumFx, accumFz));
  }

  if (faceCount > 0) {
    const faceCenter = faceSum.divideScalar(faceCount);
    const refOrigin = hasHeadCenter ? headCenter : boxCenter;
    const dfx = faceCenter.x - refOrigin.x;
    const dfz = faceCenter.z - refOrigin.z;
    if (Math.hypot(dfx, dfz) > 0.015) {
      return snapCardinalYaw(Math.atan2(-dfx, dfz));
    }
  }

  return 0;
}

function getModelYawStorageKey(labelOrUrl: string): string {
  const clean = String(labelOrUrl || 'default')
    .toLowerCase()
    .replace(/\?.*$/, '')
    .replace(/[^a-z0-9._-]+/g, '_')
    .slice(0, 64);
  return `cyber_model_yaw_v2_${clean || 'default'}`;
}

export const AvatarStage: React.FC<AvatarStageProps> = ({
  mode,
  onModeChange,
  characterId = 'cyber',
  movementStyle = 'calm',
  voiceState,
  isSpeaking,
  isActiveView = true,
  modelLocked,
  globalModelMeta = null,
  onGlobalModelMetaSync,
  onToggleModelLock,
  analyserRef,
  freqDataRef,
  audioElRef,
  onAvatarTouch,
  onPlayChime,
  onModelStatusChange,
  liveCaption = null,
  compactMobile = false,
  fullScreen = false,
}) => {
  const adminModelLocked = Boolean(globalModelMeta?.hasModel && globalModelMeta?.locked);
  const effectiveLocked = modelLocked || adminModelLocked;

  const mountRef = useRef<HTMLDivElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isSpeakingRef = useRef(isSpeaking);
  const isActiveViewRef = useRef(isActiveView);
  const modelLockedRef = useRef(effectiveLocked);
  const modeRef = useRef(mode);
  const characterIdRef = useRef<CharacterId>(characterId);
  const movementStyleRef = useRef<MovementStyle>(movementStyle);
  const onTouchRef = useRef(onAvatarTouch);
  const onChimeRef = useRef(onPlayChime);
  const onModelStatusRef = useRef(onModelStatusChange);
  const onGlobalMetaSyncRef = useRef(onGlobalModelMetaSync);

  // Always spawn fixed in clean front-facing studio pose (auto-straightened per model)
  const baseYawRef = useRef<number>(0);
  const autoFrontYawRef = useRef<number>(0);
  const activeModelKeyRef = useRef<string>('procedural');
  const [baseYaw, setBaseYaw] = useState<number>(0);
  const [hasModel, setHasModel] = useState<boolean>(false);
  const [modelLabel, setModelLabel] = useState('TRICK A4IF Mentor');
  const [selectedPersonaId, setSelectedPersonaId] = useState<TutorPersonaId>(() => {
    try {
      const saved = localStorage.getItem('tricka4if_selected_persona_v1');
      if (saved && TUTOR_PERSONAS.some((tp) => tp.id === saved)) return saved as TutorPersonaId;
    } catch {
      // Ignore storage error
    }
    return 'seraphina';
  });
  const [selectedMagicForm, setSelectedMagicForm] = useState<MagicModelFormId>(() => {
    try {
      const saved = localStorage.getItem('tricka4if_magic_form_v1');
      if (saved && MAGIC_MODEL_FORMS.some((mf) => mf.id === saved)) return saved as MagicModelFormId;
    } catch {
      // Ignore storage error
    }
    return 'arcane_orb';
  });
  const activePersona = getPersonaById(selectedPersonaId);
  const selectedMagicFormRef = useRef<MagicModelFormId>(selectedMagicForm);
  selectedMagicFormRef.current = selectedMagicForm;
  const magicHandleRef = useRef<MagicModelHandle | null>(null);
  const spawnProceduralRef = useRef<(() => void) | null>(null);
  const [loadError, setLoadError] = useState('');
  const [contextLost, setContextLost] = useState(false);
  const [touchedZone, setTouchedZone] = useState<TouchZone | null>(null);
  const touchFlashTimerRef = useRef<number | null>(null);
  const lastTouchAtRef = useRef<number>(0);
  const resumeRenderRef = useRef<(() => void) | null>(null);
  const resizeStageRef = useRef<(() => void) | null>(null);
  const loadedGlobalVersionRef = useRef<number>(0);

  isSpeakingRef.current = isSpeaking;
  isActiveViewRef.current = isActiveView;
  modelLockedRef.current = effectiveLocked;
  modeRef.current = mode;
  characterIdRef.current = characterId;
  movementStyleRef.current = movementStyle;
  onTouchRef.current = onAvatarTouch;
  onChimeRef.current = onPlayChime;
  onModelStatusRef.current = onModelStatusChange;
  onGlobalMetaSyncRef.current = onGlobalModelMetaSync;
  baseYawRef.current = baseYaw;

  const sceneRefs = useRef<{
    avatarRoot: THREE.Group;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    activeModel: THREE.Object3D | null;
    proceduralMouthBar: THREE.Mesh | null;
    proceduralVisorMat: THREE.MeshStandardMaterial | null;
    morphBindings: MorphBinding[];
    rigBones: RigBones;
    mixer: THREE.AnimationMixer | null;
    clearModel: () => void;
    mountProceduralAvatar: () => void;
    loadFromUrl: (url: string, label: string, defaultYaw?: number) => Promise<void>;
    resetView: () => void;
  } | null>(null);

  useEffect(() => {
    if (sceneRefs.current) {
      sceneRefs.current.controls.enabled = !effectiveLocked;
    }
  }, [effectiveLocked]);

  useEffect(() => {
    if (isActiveView) {
      resizeStageRef.current?.();
      resumeRenderRef.current?.();
    }
  }, [isActiveView, fullScreen, compactMobile]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext
          ? probe.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          : probe.getParameter(probe.RENDERER);
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(String(param));
      } catch {
        return true;
      }
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111827);
    scene.fog = new THREE.FogExp2(0x111827, 0.032);

    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 380) / (container.clientHeight || 420),
      0.1,
      60
    );
    camera.position.set(0, 1.32, 2.38);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setSize(container.clientWidth || 380, container.clientHeight || 420);
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 1.35;
    pmrem.dispose();

    // Bright, balanced Studio Lighting so front face, visor, and details are never hidden in dark shade
    const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0x334155, 1.35);
    hemiLight.position.set(0, 5, 0);
    scene.add(hemiLight);

    const frontFillLight = new THREE.DirectionalLight(0xffffff, 1.55);
    frontFillLight.position.set(0, 1.65, 3.4);
    frontFillLight.target.position.set(0, 1.15, 0);
    scene.add(frontFillLight.target);
    scene.add(frontFillLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.85);
    keyLight.position.set(2.3, 3.2, 2.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -1.5;
    keyLight.shadow.camera.right = 1.5;
    keyLight.shadow.camera.top = 2.2;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.radius = 4;
    keyLight.shadow.bias = -0.0002;
    keyLight.shadow.normalBias = 0.03;
    scene.add(keyLight);

    const sideFillLight = new THREE.DirectionalLight(0xbae6fd, 0.95);
    sideFillLight.position.set(-2.5, 1.9, 2.2);
    scene.add(sideFillLight);

    const rimLight = new THREE.DirectionalLight(0x10b981, 1.2);
    rimLight.position.set(0, 2.3, -2.5);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.16, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 1.35;
    controls.maxDistance = 4.2;
    controls.minPolarAngle = Math.PI * 0.24;
    controls.maxPolarAngle = Math.PI * 0.6;
    // Clamp azimuth so dragging inspects naturally from the front without turning behind the avatar
    controls.minAzimuthAngle = -Math.PI * 0.38;
    controls.maxAzimuthAngle = Math.PI * 0.38;
    controls.enabled = !modelLockedRef.current;

    // Clear stale saved camera/yaw overrides on open so model always opens cleanly facing front
    try {
      window.localStorage.removeItem(CAM_POSE_KEY);
      window.localStorage.removeItem(YAW_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    controls.update();

    const saveCameraPose = () => {
      // Keep studio framing clean in-session without drifting on future opens
    };
    controls.addEventListener('end', saveCameraPose);

    const ringGeo = new THREE.TorusGeometry(0.62, 0.012, 16, 72);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x065f46,
      emissiveIntensity: 0.75,
      roughness: 0.28,
      metalness: 0.72,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 0.01;
    scene.add(ringMesh);

    const gridHelper = new THREE.GridHelper(3.4, 16, 0x334155, 0x1e293b);
    gridHelper.position.y = 0.002;
    scene.add(gridHelper);

    // 3D Touch Sensor Ripple Ring at hit point
    const rippleGeo = new THREE.RingGeometry(0.025, 0.055, 28);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
    rippleMesh.renderOrder = 20;
    scene.add(rippleMesh);

    const avatarRoot = new THREE.Group();
    avatarRoot.rotation.y = baseYawRef.current;
    scene.add(avatarRoot);

    // JARVIS Cyberpunk Holographic Pedestal + 32-Bar Audio EQ + Rising Volumetric Particles
    const initialHudIsStark = (() => {
      try {
        return localStorage.getItem('tricka4if_hud_theme_v1') === 'stark';
      } catch {
        return false;
      }
    })();
    const initHudColor = initialHudIsStark ? 0xf5b942 : 0x00e5ff;
    const initHudSec = initialHudIsStark ? 0xff4d6d : 0x38bdf8;

    const jarvisPedestal = new THREE.Group();
    jarvisPedestal.position.y = 0.015;
    const jRingMatA = new THREE.MeshBasicMaterial({
      color: initHudColor,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const jRingMatB = new THREE.MeshBasicMaterial({
      color: initHudSec,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    const jOuterRing = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.01, 96), jRingMatA);
    jOuterRing.rotation.x = -Math.PI / 2;
    const jInnerRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.71, 80), jRingMatB);
    jInnerRing.rotation.x = -Math.PI / 2;
    const jFloorGrid = new THREE.GridHelper(9, 22, initHudColor, 0x0a2540);
    jFloorGrid.position.y = -0.01;
    (jFloorGrid.material as THREE.Material).transparent = true;
    (jFloorGrid.material as THREE.Material).opacity = 0.22;

    const jEqBars: THREE.Mesh[] = [];
    const jBarGeo = new THREE.BoxGeometry(0.028, 0.12, 0.028);
    const jBarMat = new THREE.MeshBasicMaterial({
      color: initHudColor,
      transparent: true,
      opacity: 0.75,
    });
    for (let i = 0; i < 32; i++) {
      const ang = (i / 32) * Math.PI * 2;
      const bar = new THREE.Mesh(jBarGeo, jBarMat);
      bar.position.set(Math.cos(ang) * 0.84, 0.06, Math.sin(ang) * 0.84);
      bar.rotation.y = -ang;
      jarvisPedestal.add(bar);
      jEqBars.push(bar);
    }
    jarvisPedestal.add(jOuterRing, jInnerRing, jFloorGrid);
    scene.add(jarvisPedestal);

    const jPartCount = 160;
    const jPartPos = new Float32Array(jPartCount * 3);
    for (let i = 0; i < jPartCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.35 + Math.random() * 1.45;
      jPartPos[i * 3] = Math.cos(ang) * rad;
      jPartPos[i * 3 + 1] = Math.random() * 2.4;
      jPartPos[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const jPartGeo = new THREE.BufferGeometry();
    jPartGeo.setAttribute('position', new THREE.BufferAttribute(jPartPos, 3));
    const jPartMat = new THREE.PointsMaterial({
      color: initHudColor,
      size: 0.022,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const jParticles = new THREE.Points(jPartGeo, jPartMat);
    scene.add(jParticles);

    const onHudThemeColor = (ev: Event) => {
      const modeVal = (ev as CustomEvent<string>).detail;
      const c1 = modeVal === 'stark' ? 0xf5b942 : 0x00e5ff;
      const c2 = modeVal === 'stark' ? 0xff4d6d : 0x38bdf8;
      jRingMatA.color.setHex(c1);
      jRingMatB.color.setHex(c2);
      jBarMat.color.setHex(c1);
      jPartMat.color.setHex(c1);
    };
    window.addEventListener('tricka4if-hud-theme-change', onHudThemeColor);

    const loader = new GLTFLoader();
    loader.setWithCredentials(true);
    const avatarHdrs = getAvatarAuthHeaders();
    if (Object.keys(avatarHdrs).length > 0) {
      loader.setRequestHeader(avatarHdrs);
    }
    let bounceVelocity = 0;
    let bounceOffset = 0;
    let touchEnergy = 0;
    let rippleEnergy = 0;
    let touchSideSign = 1;
    let touchZoneHit: TouchZone = 'torso';
    let nextBlinkTime = 2.0;
    let blinkWeight = 0;
    let currentOpen = 0;
    let currentWide = 0;
    let currentRound = 0;
    let currentSmile = 0;
    let modelHeight = 1.72;
    let modelMinY = 0;
    let frameId = 0;
    let disposed = false;
    let renderLoopPaused = false;

    const emptyRig: RigBones = {
      hips: null,
      head: null,
      neck: null,
      spine: null,
      jaw: null,
      leftArm: null,
      rightArm: null,
      leftForearm: null,
      rightForearm: null,
    };

    const clearCurrentModel = () => {
      magicHandleRef.current = null;
      const ref = sceneRefs.current;
      if (!ref) return;
      if (ref.mixer) {
        ref.mixer.stopAllAction();
        ref.mixer = null;
      }
      if (ref.activeModel) {
        avatarRoot.remove(ref.activeModel);
        ref.activeModel.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.geometry?.dispose();
            if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
            else mesh.material?.dispose();
          }
        });
        ref.activeModel = null;
      }
      ref.proceduralMouthBar = null;
      ref.proceduralVisorMat = null;
      ref.morphBindings = [];
      ref.rigBones = { ...emptyRig };
      setHasModel(false);
      setModelLabel('3D মেন্টর লোড হচ্ছে...');
      onModelStatusRef.current?.(false, '');
    };

    const frameCamera = (minY: number, height: number) => {
      // Frame the avatar comfortably above the bottom HUD bar with generous headroom
      const focusY = minY + height * 0.44;
      const dist = Math.max(2.95, height * 2.05);
      controls.target.set(0, focusY, 0);
      camera.position.set(0, focusY + 0.14, dist);
      controls.update();
    };

    const mountGltf = (gltf: GLTF, label: string, defaultYaw?: number) => {
      clearCurrentModel();
      const model = gltf.scene;
      model.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = !isSoftwareGl;
          mesh.receiveShadow = !isSoftwareGl;
        }
      });

      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      model.scale.setScalar(1.72 / maxDim);

      const scaledBox = new THREE.Box3().setFromObject(model);
      const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
      model.position.x -= scaledCenter.x;
      model.position.z -= scaledCenter.z;
      model.position.y -= scaledBox.min.y;

      // Auto-detect model front direction (+Z) unless user already straightened this exact model
      const detectedYaw = detectAutoFrontYaw(model);
      autoFrontYawRef.current =
        detectedYaw !== 0 ? detectedYaw : typeof defaultYaw === 'number' ? defaultYaw : 0;
      activeModelKeyRef.current = getModelYawStorageKey(label);

      let initialModelYaw = autoFrontYawRef.current;
      try {
        const savedModelYaw = window.localStorage.getItem(activeModelKeyRef.current);
        if (savedModelYaw !== null) {
          const parsed = Number(savedModelYaw);
          if (Number.isFinite(parsed)) {
            initialModelYaw = normalizeYawRad(parsed);
          }
        }
      } catch {
        // Ignore storage error
      }

      baseYawRef.current = initialModelYaw;
      setBaseYaw(initialModelYaw);
      avatarRoot.position.set(0, 0, 0);
      avatarRoot.rotation.set(0, initialModelYaw, 0);
      avatarRoot.add(model);

      const bindings = collectMorphTargets(model);
      const rigBones = collectRigBones(model);
      let mixer: THREE.AnimationMixer | null = null;
      if (gltf.animations && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(model);
        const idleClip =
          gltf.animations.find((c) => /idle|breath|stand/i.test(c.name)) || gltf.animations[0];
        const action = mixer.clipAction(idleClip);
        action.play();
      }

      if (sceneRefs.current) {
        sceneRefs.current.activeModel = model;
        sceneRefs.current.morphBindings = bindings;
        sceneRefs.current.rigBones = rigBones;
        sceneRefs.current.mixer = mixer;
      }

      const finalBox = new THREE.Box3().setFromObject(model);
      modelMinY = finalBox.min.y;
      modelHeight = Math.max(0.5, finalBox.max.y - finalBox.min.y);
      handleResize();
      frameCamera(finalBox.min.y, modelHeight);

      setHasModel(true);
      setLoadError('');
      setModelLabel(label);
      onModelStatusRef.current?.(true, label);
    };

    const mountProceduralAvatar = () => {
      clearCurrentModel();
      const formChoice = selectedMagicFormRef.current;
      if (formChoice !== 'cyber_bot') {
        const magic = buildMagic3DModel(formChoice);
        magicHandleRef.current = magic;
        autoFrontYawRef.current = 0;
        activeModelKeyRef.current = `magic:${formChoice}`;
        baseYawRef.current = 0;
        setBaseYaw(0);
        avatarRoot.position.set(0, 0, 0);
        avatarRoot.rotation.set(0, 0, 0);
        avatarRoot.add(magic.group);
        if (sceneRefs.current) {
          sceneRefs.current.activeModel = magic.group;
          sceneRefs.current.proceduralMouthBar = null;
          sceneRefs.current.proceduralVisorMat = magic.accentMat;
        }
        modelMinY = 0.05;
        modelHeight = 1.75;
        handleResize();
        frameCamera(0.05, 1.75);
        setHasModel(true);
        setLoadError('');
        setModelLabel(
          formChoice === 'astrolabe'
            ? 'Celestial Astrolabe'
            : formChoice === 'prism_core'
              ? 'Phoenix Prism'
              : 'Arcane Orb'
        );
        onModelStatusRef.current?.(true, 'Magical 3D Companion');
        return;
      }
      const group = new THREE.Group();
      // Sleek titanium-slate materials so facial contours & armor reflect studio lighting crisply
      const armorMat = new THREE.MeshStandardMaterial({
        color: 0x293548,
        metalness: 0.45,
        roughness: 0.32,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        metalness: 0.38,
        roughness: 0.36,
      });
      const visorMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 0.95,
        roughness: 0.2,
      });

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.56, 24), armorMat);
      torso.position.y = 1.06;
      torso.userData.touchZone = 'torso';
      group.add(torso);

      const coreBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 1), visorMat);
      coreBadge.position.set(0, 1.14, 0.16);
      coreBadge.userData.touchZone = 'torso';
      group.add(coreBadge);

      const shoulderGeo = new THREE.SphereGeometry(0.075, 18, 18);
      const leftShoulder = new THREE.Mesh(shoulderGeo, trimMat);
      leftShoulder.position.set(-0.23, 1.28, 0);
      leftShoulder.userData.touchZone = 'shoulder';
      group.add(leftShoulder);

      const rightShoulder = new THREE.Mesh(shoulderGeo, trimMat);
      rightShoulder.position.set(0.23, 1.28, 0);
      rightShoulder.userData.touchZone = 'shoulder';
      group.add(rightShoulder);

      const armGeo = new THREE.CylinderGeometry(0.042, 0.036, 0.38, 16);
      const leftArm = new THREE.Mesh(armGeo, armorMat);
      leftArm.position.set(-0.25, 1.04, 0);
      leftArm.rotation.z = 0.08;
      leftArm.userData.touchZone = 'hand';
      group.add(leftArm);

      const rightArm = new THREE.Mesh(armGeo, armorMat);
      rightArm.position.set(0.25, 1.04, 0);
      rightArm.rotation.z = -0.08;
      rightArm.userData.touchZone = 'hand';
      group.add(rightArm);

      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 16), trimMat);
      neck.position.y = 1.39;
      neck.userData.touchZone = 'head';
      group.add(neck);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.56, 0);
      const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 28, 24), armorMat);
      headMesh.scale.set(0.95, 1.08, 1.0);
      headMesh.userData.touchZone = 'head';
      headGroup.add(headMesh);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.07), visorMat);
      visor.position.set(0, 0.02, 0.13);
      visor.userData.touchZone = 'face';
      headGroup.add(visor);

      const mouthBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.05), visorMat);
      mouthBar.position.set(0, -0.065, 0.14);
      mouthBar.userData.touchZone = 'face';
      headGroup.add(mouthBar);

      group.add(headGroup);

      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.08, 32), trimMat);
      pedestal.position.y = 0.05;
      group.add(pedestal);

      autoFrontYawRef.current = 0;
      activeModelKeyRef.current = 'procedural';
      baseYawRef.current = 0;
      setBaseYaw(0);
      avatarRoot.position.set(0, 0, 0);
      avatarRoot.rotation.set(0, 0, 0);
      avatarRoot.add(group);

      if (sceneRefs.current) {
        sceneRefs.current.activeModel = group;
        sceneRefs.current.proceduralMouthBar = mouthBar;
        sceneRefs.current.proceduralVisorMat = visorMat;
        sceneRefs.current.rigBones = {
          ...emptyRig,
          spine: makeBoneRest(torso),
          head: makeBoneRest(headGroup),
          neck: makeBoneRest(neck),
          leftArm: makeBoneRest(leftArm),
          rightArm: makeBoneRest(rightArm),
        };
      }

      modelMinY = 0.01;
      modelHeight = 1.72;
      handleResize();
      frameCamera(0.01, 1.72);
      setHasModel(true);
      setLoadError('');
      setModelLabel('TRICK A4IF 3D Cyber Mentor');
      onModelStatusRef.current?.(true, 'TRICK A4IF 3D Cyber Mentor');
    };

    spawnProceduralRef.current = mountProceduralAvatar;

    const loadFromUrl = (url: string, label: string, defaultYaw = 0) =>
      new Promise<void>((resolve, reject) => {
        const resolvedUrl = getApiUrl(url);
        const isPublicR2 =
          resolvedUrl.includes('/api/model/r2/') ||
          (resolvedUrl.startsWith('https://') &&
            typeof window !== 'undefined' &&
            !resolvedUrl.startsWith(window.location.origin));
        if (isPublicR2) {
          loader.setRequestHeader({});
          loader.setCrossOrigin('anonymous');
          loader.setWithCredentials(false);
        } else {
          const hdrs = getAvatarAuthHeaders();
          loader.setRequestHeader(Object.keys(hdrs).length > 0 ? hdrs : {});
        }
        loader.load(
          resolvedUrl,
          (gltf) => {
            mountGltf(gltf, label, defaultYaw);
            resolve();
          },
          undefined,
          (err) => {
            console.error('[AvatarStage] Failed to load 3D model:', resolvedUrl, err);
            reject(err);
          }
        );
      });

    const resetView = () => {
      if (modelLockedRef.current) return;
      const ref = sceneRefs.current;
      if (!ref) return;
      const targetFront = autoFrontYawRef.current || 0;
      baseYawRef.current = targetFront;
      setBaseYaw(targetFront);
      avatarRoot.position.set(0, 0, 0);
      avatarRoot.rotation.set(0, targetFront, 0);
      try {
        window.localStorage.removeItem(CAM_POSE_KEY);
        window.localStorage.removeItem(YAW_STORAGE_KEY);
        if (activeModelKeyRef.current !== 'procedural') {
          window.localStorage.removeItem(activeModelKeyRef.current);
        }
      } catch {
        // Ignore
      }
      if (ref.activeModel) {
        const box = new THREE.Box3().setFromObject(ref.activeModel);
        const h = Math.max(0.5, box.max.y - box.min.y);
        frameCamera(box.min.y, h);
      } else {
        controls.target.set(0, 0.85, 0);
        camera.position.set(0, 1.0, 3.2);
        controls.update();
      }
    };

    sceneRefs.current = {
      avatarRoot,
      camera,
      controls,
      activeModel: null,
      proceduralMouthBar: null,
      proceduralVisorMat: null,
      morphBindings: [],
      rigBones: { ...emptyRig },
      mixer: null,
      clearModel: clearCurrentModel,
      mountProceduralAvatar,
      loadFromUrl,
      resetView,
    };

    // Priority: 1. Admin Global 3D Model -> 2. Root /model.glb -> 3. Built-in Procedural 3D TRICK A4IF Mentor
    (async () => {
      try {
        const r2Origin =
          typeof window !== 'undefined' && window.location.hostname.endsWith('.workers.dev')
            ? ''
            : 'https://tricka4ifaitutor.abishek-sharma-official.workers.dev';
        const metaRes = await fetch(`${r2Origin}/api/model/r2-meta`, {
          cache: 'no-store',
        });
        if (metaRes.ok) {
          const raw = (await metaRes.json()) as { meta?: GlobalModelMeta } & Partial<GlobalModelMeta>;
          const meta = (raw?.meta ?? raw) as GlobalModelMeta;
          if (disposed) return;
          onGlobalMetaSyncRef.current?.(meta);
          if (meta.hasModel && meta.url) {
            loadedGlobalVersionRef.current = meta.version;
            await loadFromUrl(meta.url, meta.filename || 'trick_a4if_model.glb', 0);
            return;
          }
        }
      } catch {
        // Fall through to root or procedural mentor
      }

      try {
        const info = (await fetch('/api/model-check', {
          credentials: 'include',
          headers: getAvatarAuthHeaders(),
        }).then((r) =>
          r.json()
        )) as { exists?: boolean; url?: string };
        if (disposed) return;
        if (info.exists && info.url) {
          await loadFromUrl(info.url, 'model.glb', 0);
          return;
        }
      } catch {
        // Fall through to built-in 3D holographic mentor
      }

      if (!disposed) {
        mountProceduralAvatar();
      }
    })();

    const raycaster = new THREE.Raycaster();
    const pointerVec = new THREE.Vector2();
    const worldBox = new THREE.Box3();
    const boxHitPoint = new THREE.Vector3();
    let downX = 0;
    let downY = 0;
    let activePointerId: number | null = null;
    let lastHoverCheck = 0;

    const classifyTouchZone = (hitObj: THREE.Object3D | null, pt: THREE.Vector3): TouchZone => {
      if (hitObj?.userData?.touchZone) {
        return hitObj.userData.touchZone as TouchZone;
      }
      const normY = (pt.y - modelMinY) / Math.max(0.4, modelHeight);
      const absX = Math.abs(pt.x);
      if (normY >= 0.84) return 'head';
      if (normY >= 0.72) return 'face';
      if (normY >= 0.56) return absX > 0.14 ? 'shoulder' : 'torso';
      if (absX > 0.17 && normY >= 0.32) return 'hand';
      return 'torso';
    };

    const hitTestAvatar = (
      clientX: number,
      clientY: number
    ): { point: THREE.Vector3; zone: TouchZone } | null => {
      const targetModel = sceneRefs.current?.activeModel;
      if (!targetModel) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return null;

      pointerVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerVec, camera);

      const hits = raycaster.intersectObject(targetModel, true);
      if (hits.length > 0) {
        return {
          point: hits[0].point.clone(),
          zone: classifyTouchZone(hits[0].object, hits[0].point),
        };
      }

      avatarRoot.updateMatrixWorld(true);
      worldBox.setFromObject(targetModel);
      if (!worldBox.isEmpty()) {
        worldBox.expandByScalar(0.06);
        if (raycaster.ray.intersectBox(worldBox, boxHitPoint)) {
          return {
            point: boxHitPoint.clone(),
            zone: classifyTouchZone(null, boxHitPoint),
          };
        }
      }
      return null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      activePointerId = e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerCancel = () => {
      activePointerId = null;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 95) return;
      lastHoverCheck = now;
      if (!sceneRefs.current?.activeModel) {
        renderer.domElement.style.cursor = modelLockedRef.current ? 'default' : 'grab';
        return;
      }
      const hit = hitTestAvatar(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit
        ? 'pointer'
        : modelLockedRef.current
          ? 'default'
          : 'grab';
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      activePointerId = null;
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 18) return;

      const hit = hitTestAvatar(e.clientX, e.clientY);
      if (hit) {
        const now = performance.now();
        if (now - lastTouchAtRef.current < 2200) return;
        lastTouchAtRef.current = now;

        touchZoneHit = hit.zone;
        touchSideSign = hit.point.x >= 0 ? 1 : -1;
        touchEnergy = 1.0;
        rippleEnergy = 1.0;
        bounceVelocity = touchZoneHit === 'head' || touchZoneHit === 'face' ? 1.45 : 1.15;

        // Place glowing touch sensor ripple ring at exact 3D hit point facing camera
        rippleMesh.position.copy(hit.point);
        rippleMesh.lookAt(camera.position);
        rippleMesh.scale.setScalar(0.5);

        setTouchedZone(touchZoneHit);
        if (touchFlashTimerRef.current) {
          window.clearTimeout(touchFlashTimerRef.current);
        }
        touchFlashTimerRef.current = window.setTimeout(() => {
          setTouchedZone(null);
        }, 1800);

        onChimeRef.current();
        onTouchRef.current(touchZoneHit);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointercancel', handlePointerCancel);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    function handleResize() {
      const el = mountRef.current;
      if (!el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 10 || h < 10) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    resizeStageRef.current = handleResize;
    window.addEventListener('resize', handleResize);
    const resizeObs =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObs?.observe(container);

    const clock = new THREE.Clock();

    const drawWaveform = (
      elapsed: number,
      speaking: boolean,
      analyser: AnalyserNode | null,
      freqData: Uint8Array<ArrayBuffer> | null,
      audioPaused: boolean
    ) => {
      const canvas = waveCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 36;
      const gap = 3;
      const barWidth = (w - gap * (bars - 1)) / bars;

      let freqSum = 0;
      if (speaking && analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        for (let j = 1; j < Math.min(48, freqData.length); j += 1) freqSum += freqData[j];
      }

      for (let i = 0; i < bars; i += 1) {
        let norm = 0.08;
        if (speaking && analyser && freqData && !audioPaused && freqSum > 4) {
          const bin = Math.min(freqData.length - 1, Math.floor((i / bars) * 44) + 1);
          norm = Math.max(0.12, freqData[bin] / 255);
        } else if (speaking) {
          norm = 0.2 + Math.abs(Math.sin(elapsed * 10.5 + i * 0.48)) * 0.72;
        } else {
          norm = 0.08;
        }

        const barHeight = Math.max(3, norm * (h - 6));
        const x = i * (barWidth + gap);
        const y = (h - barHeight) / 2;
        ctx.fillStyle = speaking ? 'rgba(16, 185, 129, 0.9)' : 'rgba(148, 163, 184, 0.35)';
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      if (!isActiveViewRef.current || document.hidden) {
        renderLoopPaused = true;
        return;
      }
      renderLoopPaused = false;
      const dt = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.elapsedTime;
      const speaking = isSpeakingRef.current;

      if (sceneRefs.current?.mixer) {
        sceneRefs.current.mixer.update(dt);
      }

      let targetOpen = 0;
      let targetWide = 0;
      let targetRound = 0;
      let targetSmile = touchEnergy > 0.05 ? 0.65 * touchEnergy : speaking ? 0.18 : 0.08;

      const audioEl = audioElRef.current;
      const analyser = analyserRef.current;
      const freqData = freqDataRef.current;
      const audioActive = Boolean(analyser && freqData && speaking);

      if (audioActive && analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        let low = 0;
        let mid = 0;
        let high = 0;
        for (let i = 1; i < 8; i += 1) low += freqData[i];
        for (let i = 8; i < 24; i += 1) mid += freqData[i];
        for (let i = 24; i < 48; i += 1) high += freqData[i];

        if (low + mid + high > 4) {
          const lowNorm = Math.min(1, (low / (7 * 255)) * 2.2);
          const midNorm = Math.min(1, (mid / (16 * 255)) * 2.1);
          const highNorm = Math.min(1, (high / (24 * 255)) * 2.5);
          const phoneticPulse = 0.1 + 0.14 * Math.abs(Math.sin(elapsed * 14.2));

          targetOpen = Math.min(1, lowNorm > 0.04 ? lowNorm + phoneticPulse * 0.45 : phoneticPulse);
          targetWide = Math.min(0.85, midNorm);
          targetRound = Math.min(0.85, highNorm);
        } else {
          const waveA = Math.abs(Math.sin(elapsed * 13.5));
          const waveB = Math.abs(Math.cos(elapsed * 8.4));
          const waveC = Math.abs(Math.sin(elapsed * 5.7 + 0.8));
          targetOpen = Math.min(0.88, waveA * 0.68 + 0.16);
          targetWide = waveB * 0.48;
          targetRound = waveC * 0.4;
        }
      } else if (speaking) {
        const waveA = Math.abs(Math.sin(elapsed * 13.5));
        const waveB = Math.abs(Math.cos(elapsed * 8.4));
        const waveC = Math.abs(Math.sin(elapsed * 5.7 + 0.8));
        targetOpen = Math.min(0.88, waveA * 0.68 + 0.16);
        targetWide = waveB * 0.48;
        targetRound = waveC * 0.4;
      }

      const audioPaused = !audioEl || audioEl.paused;
      drawWaveform(elapsed, speaking, analyser, freqData, audioPaused);

      const smoothLip = 1 - Math.exp(-22 * dt);
      const smoothSmile = 1 - Math.exp(-8 * dt);
      currentOpen = THREE.MathUtils.lerp(currentOpen, targetOpen, smoothLip);
      currentWide = THREE.MathUtils.lerp(currentWide, targetWide, smoothLip);
      currentRound = THREE.MathUtils.lerp(currentRound, targetRound, smoothLip);
      currentSmile = THREE.MathUtils.lerp(currentSmile, targetSmile, smoothSmile);

      if (elapsed >= nextBlinkTime) {
        const blinkPhase = elapsed - nextBlinkTime;
        if (blinkPhase < 0.16) {
          blinkWeight = Math.sin((blinkPhase / 0.16) * Math.PI);
        } else {
          blinkWeight = 0;
          nextBlinkTime = elapsed + 2.2 + Math.random() * 2.8;
        }
      }

      // Spring bounce + touch decay kinematics
      const springForce = -120 * bounceOffset - 11 * bounceVelocity;
      bounceVelocity += springForce * dt;
      bounceOffset += bounceVelocity * dt;
      touchEnergy = Math.max(0, touchEnergy * Math.exp(-2.6 * dt));
      rippleEnergy = Math.max(0, rippleEnergy - dt * 2.4);

      if (rippleEnergy > 0.01) {
        rippleMat.opacity = rippleEnergy * 0.9;
        rippleMesh.scale.setScalar(0.6 + (1 - rippleEnergy) * 2.8);
      } else {
        rippleMat.opacity = 0;
      }

      const moveStyle = movementStyleRef.current;
      const activeChar = characterIdRef.current;
      const motionAmp = moveStyle === 'expressive' ? 1.55 : moveStyle === 'focused' ? 0.55 : 1.0;
      const motionSpeed = moveStyle === 'expressive' ? 1.25 : moveStyle === 'focused' ? 0.85 : 1.0;
      const tAnim = elapsed * motionSpeed;

      const breathY = Math.sin(tAnim * 1.75) * 0.012 * motionAmp;
      avatarRoot.position.y = Math.max(-0.04, bounceOffset * 0.09) + breathY;
      const touchPulseScale = 1 + touchEnergy * 0.024 * Math.sin(elapsed * 14);
      avatarRoot.scale.set(
        touchPulseScale,
        1 - touchEnergy * 0.014 * Math.sin(elapsed * 14),
        touchPulseScale
      );

      const zoneAmp = touchZoneHit === 'head' || touchZoneHit === 'face' ? 0.13 : 0.07;
      const touchNod = touchEnergy * Math.sin(elapsed * 15) * zoneAmp;
      const touchTilt = touchEnergy * 0.08 * touchSideSign;
      const idleSwayY = Math.sin(tAnim * 0.65) * (speaking ? 0.032 : 0.018) * motionAmp;
      const idleSwayZ = Math.sin(tAnim * 0.85) * (speaking ? 0.018 : 0.01) * motionAmp;

      avatarRoot.rotation.y = baseYawRef.current + idleSwayY + touchSideSign * touchEnergy * 0.07;
      avatarRoot.rotation.x = touchNod * 0.35 + (speaking ? currentOpen * 0.022 * motionAmp : 0);
      avatarRoot.rotation.z = idleSwayZ + touchTilt * 0.4;

      // Procedural skeletal animation for custom GLB rigs
      const rig = sceneRefs.current?.rigBones;
      const hasMixer = Boolean(sceneRefs.current?.mixer);
      if (rig) {
        if (rig.hips) {
          const dy = Math.sin(tAnim * 0.72) * 0.035 * motionAmp + touchSideSign * touchEnergy * 0.06;
          rig.hips.bone.rotation.y = (hasMixer ? rig.hips.bone.rotation.y : rig.hips.ry) + dy;
        }
        if (rig.spine) {
          const dx = Math.sin(tAnim * 1.55) * 0.025 * motionAmp + touchEnergy * 0.05;
          const dy = Math.sin(tAnim * 0.75) * (speaking ? 0.045 : 0.022) * motionAmp;
          rig.spine.bone.rotation.x = (hasMixer ? rig.spine.bone.rotation.x : rig.spine.rx) + dx;
          rig.spine.bone.rotation.y = (hasMixer ? rig.spine.bone.rotation.y : rig.spine.ry) + dy;
        }
        if (rig.neck) {
          const dx = (speaking ? Math.sin(tAnim * 3.1) * 0.035 * motionAmp : 0) + touchNod * 0.5;
          rig.neck.bone.rotation.x = (hasMixer ? rig.neck.bone.rotation.x : rig.neck.rx) + dx;
        }
        if (rig.head) {
          const speakNod = speaking ? currentOpen * 0.075 * motionAmp + Math.sin(tAnim * 4.4) * 0.025 * motionAmp : 0;
          const dx = speakNod + touchNod;
          const dy = Math.sin(tAnim * 0.9) * 0.055 * motionAmp + touchSideSign * touchEnergy * 0.18;
          const dz = Math.sin(tAnim * 1.2) * 0.025 * motionAmp + touchTilt;
          rig.head.bone.rotation.x = (hasMixer ? rig.head.bone.rotation.x : rig.head.rx) + dx;
          rig.head.bone.rotation.y = (hasMixer ? rig.head.bone.rotation.y : rig.head.ry) + dy;
          rig.head.bone.rotation.z = (hasMixer ? rig.head.bone.rotation.z : rig.head.rz) + dz;
        }
        if (rig.leftArm) {
          const gestureL = (speaking ? Math.sin(tAnim * 3.2) * 0.08 : Math.sin(tAnim * 1.4) * 0.022) * motionAmp;
          const dz = gestureL + touchEnergy * 0.14;
          const dx = -(speaking ? 0.07 * motionAmp : 0) - touchEnergy * 0.1;
          rig.leftArm.bone.rotation.z = (hasMixer ? rig.leftArm.bone.rotation.z : rig.leftArm.rz) + dz;
          rig.leftArm.bone.rotation.x = (hasMixer ? rig.leftArm.bone.rotation.x : rig.leftArm.rx) + dx;
        }
        if (rig.rightArm) {
          const gestureR = (speaking ? Math.cos(tAnim * 2.9) * 0.08 : -Math.sin(tAnim * 1.4) * 0.022) * motionAmp;
          const dz = -gestureR - touchEnergy * 0.14;
          const dx = -(speaking ? 0.07 * motionAmp : 0) - touchEnergy * 0.1;
          rig.rightArm.bone.rotation.z = (hasMixer ? rig.rightArm.bone.rotation.z : rig.rightArm.rz) + dz;
          rig.rightArm.bone.rotation.x = (hasMixer ? rig.rightArm.bone.rotation.x : rig.rightArm.rx) + dx;
        }
        if (rig.leftForearm) {
          const fL = speaking ? Math.abs(Math.sin(tAnim * 3.2)) * 0.16 * motionAmp : 0.04;
          rig.leftForearm.bone.rotation.x =
            (hasMixer ? rig.leftForearm.bone.rotation.x : rig.leftForearm.rx) - fL - touchEnergy * 0.12;
        }
        if (rig.rightForearm) {
          const fR = speaking ? Math.abs(Math.cos(tAnim * 2.9)) * 0.16 * motionAmp : 0.04;
          rig.rightForearm.bone.rotation.x =
            (hasMixer ? rig.rightForearm.bone.rotation.x : rig.rightForearm.rx) - fR - touchEnergy * 0.12;
        }
      }

      const bindings = sceneRefs.current?.morphBindings || [];
      let hasMouthMorphs = false;
      for (const bnd of bindings) {
        const inf = bnd.mesh.morphTargetInfluences;
        if (!inf) continue;
        if (bnd.openIdx.length) hasMouthMorphs = true;
        for (const i of bnd.openIdx) inf[i] = currentOpen;
        for (const i of bnd.wideIdx) inf[i] = currentWide * 0.8;
        for (const i of bnd.roundIdx) inf[i] = currentRound * 0.8;
        for (const i of bnd.smileIdx) inf[i] = Math.min(0.85, currentSmile);
        for (const i of bnd.blinkIdx) inf[i] = blinkWeight;
      }

      if (!hasMouthMorphs && rig?.jaw) {
        rig.jaw.bone.rotation.x =
          (hasMixer ? rig.jaw.bone.rotation.x : rig.jaw.rx) + currentOpen * 0.28;
      }

      const ringColorHex =
        activeChar === 'riya' ? 0xec4899 : activeChar === 'zara' ? 0x06b6d4 : 0x10b981;
      if (magicHandleRef.current) {
        magicHandleRef.current.update(tAnim, currentOpen);
      }
      if (sceneRefs.current?.proceduralMouthBar) {
        sceneRefs.current.proceduralMouthBar.scale.y = 0.65 + currentOpen * 2.8;
        sceneRefs.current.proceduralMouthBar.scale.x = 0.88 + currentWide * 0.55;
      }
      if (sceneRefs.current?.proceduralVisorMat) {
        sceneRefs.current.proceduralVisorMat.color.setHex(ringColorHex);
        sceneRefs.current.proceduralVisorMat.emissive.setHex(ringColorHex);
        sceneRefs.current.proceduralVisorMat.emissiveIntensity =
          0.65 + (speaking ? 0.85 : 0.15) + touchEnergy * 0.9;
      }
      ringMat.color.setHex(ringColorHex);
      ringMat.emissive.setHex(ringColorHex);
      rimLight.color.setHex(ringColorHex);
      ringMat.emissiveIntensity = 0.35 + (speaking ? 0.55 : 0.1) + touchEnergy * 1.2;
      ringMesh.scale.setScalar(1 + touchEnergy * 0.07);

      // Animate JARVIS Hologram Pedestal, 32-Bar Audio EQ & Rising Volumetric Particles
      jarvisPedestal.rotation.y = elapsed * 0.16;
      const jAmp = speaking ? 0.55 + Math.abs(Math.sin(elapsed * 8.5)) * 0.55 : 0.1;
      for (let i = 0; i < jEqBars.length; i++) {
        const s = 0.35 + Math.abs(Math.sin(elapsed * 5.2 + i * 0.5)) * (0.45 + jAmp * 2.4);
        jEqBars[i].scale.y = s;
        jEqBars[i].position.y = (0.12 * s) / 2;
      }
      const pAttr = jPartGeo.attributes.position as THREE.BufferAttribute;
      const pArr = pAttr.array as Float32Array;
      for (let i = 0; i < jPartCount; i++) {
        pArr[i * 3 + 1] += 0.004 + jAmp * 0.005;
        if (pArr[i * 3 + 1] > 2.45) pArr[i * 3 + 1] = 0.02;
      }
      pAttr.needsUpdate = true;
      jParticles.rotation.y = -elapsed * 0.08;

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    const resumeRenderLoop = () => {
      if (disposed || !renderLoopPaused || !isActiveViewRef.current || document.hidden) return;
      renderLoopPaused = false;
      clock.getDelta();
      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 16);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };
    resumeRenderRef.current = resumeRenderLoop;

    const handleVisibilityChange = () => {
      if (!document.hidden && isActiveViewRef.current) {
        resumeRenderLoop();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    tick();

    return () => {
      disposed = true;
      window.removeEventListener('tricka4if-hud-theme-change', onHudThemeColor);
      resumeRenderRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (touchFlashTimerRef.current) {
        window.clearTimeout(touchFlashTimerRef.current);
      }
      resizeObs?.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('end', saveCameraPose);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointercancel', handlePointerCancel);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      clearCurrentModel();
      envTarget.dispose();
      gridHelper.geometry.dispose();
      (gridHelper.material as THREE.Material).dispose();
      ringGeo.dispose();
      ringMat.dispose();
      rippleGeo.dispose();
      rippleMat.dispose();
      controls.dispose();
      renderer.dispose();
      resizeStageRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [analyserRef, audioElRef, freqDataRef]);

  useEffect(() => {
    const ref = sceneRefs.current;
    if (!ref || !globalModelMeta) return;
    if (
      globalModelMeta.hasModel &&
      globalModelMeta.url &&
      globalModelMeta.version !== loadedGlobalVersionRef.current
    ) {
      loadedGlobalVersionRef.current = globalModelMeta.version;
      void ref
        .loadFromUrl(globalModelMeta.url, globalModelMeta.filename || 'trick_a4if_model.glb', 0)
        .catch(() => {});
    }
  }, [globalModelMeta]);

  const handleRotateStep = (deltaRad: number) => {
    if (effectiveLocked) return;
    const nextYaw = normalizeYawRad(baseYaw + deltaRad);
    setBaseYaw(nextYaw);
    baseYawRef.current = nextYaw;
    if (activeModelKeyRef.current !== 'procedural') {
      try {
        window.localStorage.setItem(activeModelKeyRef.current, String(nextYaw));
      } catch {
        // Ignore storage error
      }
    }
    if (sceneRefs.current) {
      sceneRefs.current.avatarRoot.rotation.y = nextYaw;
    }
  };

  const handleResetView = () => {
    if (effectiveLocked) return;
    sceneRefs.current?.resetView();
  };

  // Sync persona, 3D model form, and camera actions triggered from BrainVoiceDrawer
  const handleRotateStepRef = useRef(handleRotateStep);
  handleRotateStepRef.current = handleRotateStep;
  const handleResetViewRef = useRef(handleResetView);
  handleResetViewRef.current = handleResetView;
  const globalModelMetaRef = useRef(globalModelMeta);
  globalModelMetaRef.current = globalModelMeta;

  useEffect(() => {
    const onPersonaEvt = (ev: Event) => {
      const detail = (ev as CustomEvent<{ id?: TutorPersonaId; defaultMagicForm?: MagicModelFormId }>).detail;
      if (detail?.id) {
        setSelectedPersonaId(detail.id);
      }
    };
    const onModelFormEvt = (ev: Event) => {
      const raw = (ev as CustomEvent<string>).detail;
      if (!raw) return;
      const meta = globalModelMetaRef.current;
      if (raw === '__admin_glb__' && meta?.url) {
        sceneRefs.current?.loadFromUrl(meta.url, meta.filename || 'trick_a4if_model.glb', 0).catch(() => {});
        return;
      }
      const nextForm = raw as MagicModelFormId;
      selectedMagicFormRef.current = nextForm;
      setSelectedMagicForm(nextForm);
      spawnProceduralRef.current?.();
    };
    const onCameraEvt = (ev: Event) => {
      const action = (ev as CustomEvent<string>).detail;
      if (action === 'rot_left') handleRotateStepRef.current(-Math.PI / 2);
      else if (action === 'rot_right') handleRotateStepRef.current(Math.PI / 2);
      else if (action === 'rot_180') handleRotateStepRef.current(Math.PI);
      else if (action === 'reset') handleResetViewRef.current();
    };
    window.addEventListener('tricka4if-persona-change', onPersonaEvt);
    window.addEventListener('tricka4if-model-form-change', onModelFormEvt);
    window.addEventListener('tricka4if-avatar-camera-action', onCameraEvt);
    return () => {
      window.removeEventListener('tricka4if-persona-change', onPersonaEvt);
      window.removeEventListener('tricka4if-model-form-change', onModelFormEvt);
      window.removeEventListener('tricka4if-avatar-camera-action', onCameraEvt);
    };
  }, []);

  const yawDegDisplay = Math.round(((baseYaw * 180) / Math.PI + 360) % 360);

  const stateColorClass =
    voiceState === 'Listening'
      ? 'text-emerald-400 border-emerald-500/35'
      : voiceState === 'Thinking'
        ? 'text-amber-400 border-amber-500/35'
        : voiceState === 'Speaking'
          ? 'text-sky-400 border-sky-500/35'
          : voiceState === 'Stopped'
            ? 'text-rose-400 border-rose-500/45'
            : 'text-slate-400 border-white/10';

  const characterBadgeLabel =
    characterId === 'riya' ? 'Riya' : characterId === 'zara' ? 'Zara' : 'CYBER AI';

  return (
    <aside
      aria-label="3D Tutor Stage"
      style={{ background: 'var(--hud-stage-bg)' }}
      className={`relative flex w-full shrink-0 flex-col overflow-hidden hud-scanlines transition-[height,width] duration-200 ${
        fullScreen
          ? 'h-full flex-1 border-0'
          : `${
              compactMobile ? 'h-[190px]' : 'h-[34vh] min-h-[220px] max-h-[290px] sm:h-[300px]'
            } border-b border-white/[0.08] lg:h-full lg:max-h-none lg:w-[370px] lg:border-b-0 lg:border-r`
      }`}
    >
      {/* Top-Left TRICK A4IF CYBER TEAM Brand Corner Mark */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#04070D]/85 px-2 py-1 font-display text-[10px] font-bold tracking-[0.06em] text-slate-200/90 whitespace-nowrap shrink-0">
        <span>TRICK A4IF CYBER TEAM</span>
        <span className="text-slate-600">·</span>
        <span className="font-mono-tabular text-[10px] text-emerald-300">{characterBadgeLabel}</span>
      </div>

      {/* Live Voice State & Touch Sensor Readout */}
      <div className="pointer-events-none absolute right-3.5 top-3.5 z-10 flex items-center gap-1.5">
        {touchedZone && (
          <span className="rounded-md border border-cyan-400/50 bg-cyan-500/20 px-2 py-1 font-mono-tabular text-[10.5px] font-semibold text-cyan-200 whitespace-nowrap">
            {TOUCH_ZONE_LABELS[touchedZone]}
          </span>
        )}
        <div
          className={`flex items-center gap-1.5 rounded-md border bg-[#04070D]/85 px-2.5 py-1 font-mono-tabular text-[11px] font-medium whitespace-nowrap shrink-0 ${stateColorClass}`}
        >
          {voiceState === 'Listening' && <Mic className="h-3 w-3" />}
          {voiceState === 'Thinking' && <Loader2 className="h-3 w-3 animate-spin" />}
          {voiceState === 'Speaking' && <Volume2 className="h-3 w-3" />}
          {voiceState === 'Muted' && <MicOff className="h-3 w-3" />}
          {voiceState === 'Stopped' && <Square className="h-3 w-3 fill-rose-400" />}
          <span>{voiceState}</span>
        </div>
      </div>

      {/* Rotating SVG Jarvis Arc-Reactor HUD Reticle Behind 3D Character */}
      <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden opacity-35">
        <svg className="h-[380px] w-[380px] sm:h-[520px] sm:w-[520px] hud-spin-slow" viewBox="0 0 400 400" fill="none">
          <circle cx="200" cy="200" r="184" stroke="var(--hud-primary)" strokeWidth="1" strokeDasharray="12 8 3 8" opacity="0.7" />
          <circle cx="200" cy="200" r="156" stroke="var(--hud-secondary)" strokeWidth="1.5" strokeDasharray="48 16" opacity="0.5" />
          <circle cx="200" cy="200" r="130" stroke="var(--hud-primary)" strokeWidth="0.8" strokeDasharray="4 6" opacity="0.75" />
        </svg>
        <svg className="absolute h-[290px] w-[290px] sm:h-[400px] sm:w-[400px] hud-spin-rev" viewBox="0 0 400 400" fill="none">
          <circle cx="200" cy="200" r="170" stroke="var(--hud-primary)" strokeWidth="2" strokeDasharray="22 70 10 40" opacity="0.55" />
        </svg>
      </div>

      {/* Clean Studio Three.js Canvas Mount */}
      <div
        ref={mountRef}
        className="relative z-[1] h-full w-full flex-1 touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Clean 3D Studio Loading State before global or built-in mentor mounts */}
      {!hasModel && !contextLost && (
        <div className="pointer-events-none absolute inset-x-4 top-1/2 z-10 -translate-y-2/3 flex flex-col items-center text-center">
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#0B101C]/88 px-4 py-2.5 text-xs text-slate-300 backdrop-blur-md">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
            <span>3D মেন্টর স্টেজ প্রস্তুত হচ্ছে...</span>
          </div>
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#04070D]/90 p-4 text-center">
          <p className="text-xs text-slate-300">3D WebGL কনটেক্সট পুনরায় লোড হচ্ছে...</p>
        </div>
      )}

      {loadError && (
        <div className="pointer-events-none absolute left-3 right-3 top-14 z-10 rounded-lg border border-red-500/40 bg-red-950/85 px-3 py-1.5 text-center text-[11px] text-red-200">
          {loadError}
        </div>
      )}

      {/* Live Two-Way Voice Caption + Audio-Reactive Voice Waveform Bar */}
      <div
        className={`pointer-events-none absolute left-3 right-3 z-10 mx-auto flex flex-col items-center gap-1.5 ${
          fullScreen ? 'max-w-xl bottom-[132px]' : 'bottom-3'
        }`}
      >
        {liveCaption?.text && (
          <div
            className={`w-full rounded-xl border px-3 py-2 text-[11.5px] leading-snug backdrop-blur-md shadow-lg ${
              liveCaption.speaker === 'tutor'
                ? 'border-emerald-500/40 bg-[#06111B]/92 text-emerald-50'
                : liveCaption.speaker === 'listening'
                  ? 'border-cyan-400/40 bg-[#07101E]/90 text-cyan-100'
                  : 'border-white/15 bg-[#0A101D]/90 text-slate-100'
            }`}
          >
            <span
              className={`mr-1.5 font-mono-tabular text-[10px] font-bold uppercase ${
                liveCaption.speaker === 'tutor'
                  ? 'text-emerald-300'
                  : liveCaption.speaker === 'listening'
                    ? 'text-cyan-300'
                    : 'text-amber-300'
              }`}
            >
              {liveCaption.speaker === 'tutor'
                ? 'টিউটর:'
                : liveCaption.speaker === 'listening'
                  ? 'শুনছি:'
                  : 'আপনি:'}
            </span>
            <span className="break-words">{liveCaption.text}</span>
          </div>
        )}
        <div className="flex w-full items-center justify-between gap-2 px-1 text-[10.5px] text-slate-400">
          <span className="inline-flex items-center gap-1.5 truncate font-semibold text-slate-200">
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: activePersona.accentColor }}
            />
            <span className="truncate">{activePersona.name}</span>
            <span className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-slate-300">
              {activePersona.mood} · {activePersona.moodBn}
            </span>
          </span>
          <span className="font-mono-tabular text-slate-400 whitespace-nowrap">
            {adminModelLocked
              ? 'Admin Locked'
              : effectiveLocked
                ? 'Locked'
                : `Angle ${yawDegDisplay}°`}
          </span>
        </div>
        <canvas
          ref={waveCanvasRef}
          width={330}
          height={26}
          className="h-6 w-full rounded-lg border border-white/[0.07] bg-[#04070D]/80 px-2"
        />
      </div>

    </aside>
  );
};
