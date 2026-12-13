// Mô hình 3D hầm xe, dựng lại từ file thiết kế in 3D của nhóm (16_23127339_23127377_24127254.stl).
// Mọi kích thước và vị trí giữ đúng theo file STL (đơn vị mm), chỉ làm đẹp hình khối, màu và ánh sáng.
// Trạng thái thật (ô đỗ, đèn, quạt, báo cháy, khí gas, ESP32) được vẽ trực tiếp lên mô hình.
//
// Hệ trục: STL dùng x (trái -> phải), y (trước -> sau), z (lên trên).
// Three.js dùng X = x - 340, Y = z, Z = 275 - y (camera nhìn từ phía trước, mặt trước mô hình để hở).
//
// Hai mức chất lượng:
//  - Cao: hậu kỳ phát sáng (bloom), sàn bóng phản chiếu, bóng đổ nét.
//  - Tiết kiệm: vẽ thẳng, không phản chiếu. Tự chọn cho điện thoại / máy yếu, người dùng đổi được.
import './Garage3D.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { T } from '../config.js';
import { latest, isEnvOnline, envUpdatedAt } from '../store.js';
import { fmtInt, fmtDec, fmtTime, fmtDur } from '../utils/format.js';

const X = x => x - 340;
const Z = y => 275 - y;
const V = (x, y, z) => new THREE.Vector3(X(x), z, Z(y)); // điểm theo toạ độ STL

// Vị trí lấy từ STL
const SLOTS = {
  A1: { label: 'P1', x0: 170, x1: 350, car: { x: 260, y: 409.5 }, color: 0x14b8a6 },
  A2: { label: 'P2', x0: 450, x1: 630, car: { x: 540, y: 409.5 }, color: 0xe2e8f0 },
};
const SLOT_Y0 = 285, SLOT_Y1 = 535;
const FAN = { x: 795, y: 400, z: 150 };          // lỗ quạt trên tường phải
const LAMP = { x: 400, y: 536, z: 178 };         // đèn chiếu sáng, giữa tường sau (giữa P1 và P2), dưới thanh dầm
const BEACON = { x: 42.5, y: 530.5, z: 210 };    // đèn báo cháy trên đỉnh cột trái
const FIRE = { x: 95, y: 395 };                  // chỗ vẽ ngọn lửa khi báo cháy (lối đi cạnh tường cảm biến)
const LANE_Y = 130;                              // giữa lối vào (y 50..210)
const GATE = { x: -70, y: LANE_Y };              // xe xuất hiện / biến mất ngoài lối vào

const COLORS = {
  slab: 0x0b1626, wall: 0xa9b5c3, wallIn: 0xb7c2cf, pillar: 0xc5cfda,
  trunk: 0x2b3a4e, line: 0xf1f5f9, teal: 0x2dd4bf, free: 0x34d399, occ: 0xf87171,
};

const ease = t => 1 - Math.pow(1 - t, 3);
const easeIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = v => Math.min(1, Math.max(0, v));

// Bấm vào vật thể: camera bay tới, hiện thẻ thông tin
const FOCUS = {
  A1: { tab: 'parking', id: 'A1', icon: 'car-simple', eyebrow: 'Ô đỗ xe', title: 'Chỗ đỗ P1', at: [260, 409.5, 30], off: [90, 250, 340] },
  A2: { tab: 'parking', id: 'A2', icon: 'car-simple', eyebrow: 'Ô đỗ xe', title: 'Chỗ đỗ P2', at: [540, 409.5, 30], off: [-90, 250, 340] },
  fan: { tab: 'safety', icon: 'fan', eyebrow: 'Thông gió', title: 'Quạt hút', at: [790, 400, 140], off: [-470, 140, 360] },
  sensors: { tab: 'safety', icon: 'cloud', eyebrow: 'Cảm biến môi trường', title: 'Cụm cảm biến', at: [14, 275, 150], off: [430, 110, 280] },
  esp: { tab: 'devices', icon: 'cpu', eyebrow: 'Bộ điều khiển', title: 'ESP32 trung tâm', at: [-60, 380, 110], off: [-130, 240, 420] },
  lamp: { tab: 'lights', id: 'A1', icon: 'lightbulb', eyebrow: 'Chiếu sáng', title: 'Đèn chiếu sáng', at: [400, 520, 150], off: [0, 120, 480] },
};

const Q_KEY = 'g3d-quality';

export function createGarage3D({ onSelect } = {}) {
  // Kiểm tra WebGL trước, không có thì để nơi gọi dùng sơ đồ 2D
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('WebGL không khả dụng');

  const el = document.createElement('div');
  el.className = 'g3d';
  el.innerHTML = `
    <div class="g3d-stage"></div>
    <div class="g3d-fire" aria-hidden="true"></div>
    <div class="g3d-hint"><i class="ph ph-hand-pointing"></i>Kéo để xoay · bấm vào vật thể để xem chi tiết</div>
    <div class="g3d-tools">
      <button class="g3d-btn g3d-q" title="Đổi chất lượng hiển thị"></button>
      <button class="g3d-btn g3d-reset" title="Về góc nhìn mặc định"><i class="ph ph-arrows-counter-clockwise"></i><span>Góc nhìn</span></button>
    </div>
    <aside class="g3d-card" hidden>
      <div class="gc-head">
        <span class="gc-ico"><i class="ph"></i></span>
        <div class="gc-name"><div class="gc-eyebrow"></div><h3 class="gc-title"></h3></div>
        <button class="gc-close" aria-label="Đóng"><i class="ph ph-x"></i></button>
      </div>
      <dl class="gc-rows"></dl>
      <button class="btn primary sm gc-go"><i class="ph ph-arrow-square-out"></i>Mở tab chi tiết</button>
    </aside>`;
  const stage = el.querySelector('.g3d-stage');
  const card = el.querySelector('.g3d-card');

  // ---------- Renderer, cảnh, camera ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stage.append(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.domElement.className = 'g3d-labels';
  stage.append(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = backgroundTexture();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;

  const camera = new THREE.PerspectiveCamera(30, 2, 10, 6000);
  const HOME = { pos: new THREE.Vector3(70, 860, 1130), target: new THREE.Vector3(-45, 45, 25) };
  camera.position.copy(HOME.pos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 260;
  controls.maxDistance = 2400;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = 1.32;
  controls.minAzimuthAngle = -1.2;
  controls.maxAzimuthAngle = 1.2;
  controls.enablePan = false;
  controls.update();

  // Hậu kỳ: phát sáng cho đèn LED, đèn xe, đèn báo cháy
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.35, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- Ánh sáng: tông đêm, đèn LED xanh ngọc làm điểm nhấn ----------
  const hemi = new THREE.HemisphereLight(0xc7dcff, 0x0b1220, 0.62);
  const hemiSky = hemi.color.clone(), hemiFire = new THREE.Color(0xff6b6b);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xe4ecff, 1.3);
  sun.position.set(-500, 900, 700);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -620, right: 620, top: 420, bottom: -420, near: 100, far: 2500 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x5eead4, 0.4);
  fill.position.set(700, 300, 400);
  scene.add(fill);
  for (const [x, y, z] of [[120, 500, 195], [680, 500, 195], [400, 160, 200]]) {
    const p = new THREE.PointLight(0x2dd4bf, 0.55, 520, 0);
    p.position.copy(V(x, y, z));
    scene.add(p);
  }

  // ---------- Vật liệu ----------
  const asphalt = asphaltTexture();
  const mat = {
    base: new THREE.MeshStandardMaterial({ color: 0x141b25, roughness: 0.9 }),
    slab: new THREE.MeshStandardMaterial({ color: COLORS.slab, roughness: 0.6 }),
    wall: new THREE.MeshStandardMaterial({ color: COLORS.wall, roughness: 0.85 }),
    wallIn: new THREE.MeshStandardMaterial({ color: COLORS.wallIn, roughness: 0.9 }),
    pillar: new THREE.MeshStandardMaterial({ color: COLORS.pillar, roughness: 0.7 }),
    hazard: new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.6 }),
    trunk: new THREE.MeshStandardMaterial({ color: COLORS.trunk, roughness: 0.45, metalness: 0.5 }),
    line: new THREE.MeshStandardMaterial({ color: COLORS.line, roughness: 0.55 }),
    led: new THREE.MeshStandardMaterial({ color: COLORS.teal, emissive: COLORS.teal, emissiveIntensity: 0.85 }),
    ledSoft: new THREE.MeshStandardMaterial({ color: 0x14786d, emissive: COLORS.teal, emissiveIntensity: 0.45 }),
    pcbBlue: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 }),
    pcbBlack: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
  };

  const root = new THREE.Group();
  scene.add(root);
  const pickables = [];
  const pick = (obj, key) => { obj.userData.pick = key; pickables.push(obj); return obj; };

  // Hộp theo toạ độ STL (min/max), có đổ bóng
  function box(x0, x1, y0, y1, z0, z1, m, { cast = true, receive = true } = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0), m);
    mesh.position.set(X((x0 + x1) / 2), (z0 + z1) / 2, Z((y0 + y1) / 2));
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    root.add(mesh);
    return mesh;
  }
  function rbox(x0, x1, y0, y1, z0, z1, m, r = 3) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0, z1 - z0, y1 - y0, 3, r), m);
    mesh.position.set(X((x0 + x1) / 2), (z0 + z1) / 2, Z((y0 + y1) / 2));
    mesh.castShadow = true; mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }

  // ---------- Vỏ hầm (khối #1 trong STL) ----------
  box(-120, 800, 0, 550, -14, 0, mat.slab, { cast: false });          // đế mô hình
  box(0, 800, 0, 550, 0, 10, mat.base, { cast: false });              // sàn (nằm dưới lớp phản chiếu)
  box(0, 800, -1.5, 0, -14, 10, mat.ledSoft, { cast: false });        // viền sáng mép trước (dịu)
  box(0, 800, 545, 550, 10, 210, mat.wallIn);                         // tường sau
  box(0, 5, 0, 50, 10, 210, mat.wall);                                // tường trái, trước lối vào
  box(0, 5, 210, 550, 10, 210, mat.wall);                             // tường trái, sau lối vào
  rightWallWithFanHole();

  // Sàn bóng: gương phản chiếu (chỉ ở chất lượng cao) phủ lớp nhựa đường bán trong suốt
  const floorTop = new THREE.Mesh(new THREE.PlaneGeometry(800, 550),
    new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.62, metalness: 0.05, transparent: true, opacity: 0.8 }));
  floorTop.rotation.x = -Math.PI / 2;
  floorTop.position.set(X(400), 10.06, Z(275));
  floorTop.receiveShadow = true;
  floorTop.renderOrder = -1;
  root.add(floorTop);
  let mirror = null;

  // Dải LED xanh ngọc: chân tường, dưới dầm, mép trên tường hai bên
  box(0, 800, 543.5, 545, 10, 13, mat.led, { cast: false });
  box(5, 6.5, 210, 545, 10, 12.5, mat.led, { cast: false });
  box(5, 6.5, 0, 50, 10, 12.5, mat.led, { cast: false });
  box(793.5, 795, 0, 545, 10, 12.5, mat.led, { cast: false });
  box(7, 793, 539, 545, 183.5, 185, mat.led, { cast: false });
  box(5, 6.5, 210, 545, 203, 206, mat.led, { cast: false });
  box(793.5, 795, 0, 545, 203, 206, mat.led, { cast: false });
  box(-2, 5, 50, 52, 10, 210, mat.led, { cast: false });              // viền sáng hai bên lối vào
  box(-2, 5, 208, 210, 10, 210, mat.led, { cast: false });

  // Cột và thanh dầm (khối #31, #32, #66)
  for (const [x0, x1] of [[29.5, 55.5], [744.5, 770.5]]) {
    rbox(x0, x1, 517.5, 543.5, 10, 210, mat.pillar, 2);
    box(x0 - 0.3, x1 + 0.3, 517.2, 543.8, 10, 40, mat.hazard);
  }
  box(7, 793, 539, 545, 185, 195, mat.trunk);

  // ---------- Ô đỗ, vạch kẻ, chặn bánh, biển P1/P2 ----------
  const slotFx = {};
  for (const [id, s] of Object.entries(SLOTS)) {
    const w = 3;
    box(s.x0, s.x1, SLOT_Y0, SLOT_Y0 + w, 10, 10.6, mat.line, { cast: false });
    box(s.x0, s.x0 + w, SLOT_Y0, SLOT_Y1, 10, 10.6, mat.line, { cast: false });
    box(s.x1 - w, s.x1, SLOT_Y0, SLOT_Y1, 10, 10.6, mat.line, { cast: false });
    // Nền ô phát sáng theo trạng thái
    const glowMat = new THREE.MeshBasicMaterial({ color: COLORS.free, transparent: true, opacity: 0.16, depthWrite: false });
    const glow = pick(box(s.x0 + w, s.x1 - w, SLOT_Y0 + w, SLOT_Y1, 10.2, 10.4, glowMat, { cast: false, receive: false }), id);
    // Viền sáng "thở" bên trong ô trống
    const ringMat = new THREE.MeshBasicMaterial({ color: COLORS.free, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const i0 = 9, t = 2.2;
    box(s.x0 + i0, s.x1 - i0, SLOT_Y0 + i0, SLOT_Y0 + i0 + t, 10.5, 10.8, ringMat, { cast: false, receive: false });
    box(s.x0 + i0, s.x1 - i0, SLOT_Y1 - i0 - t, SLOT_Y1 - i0, 10.5, 10.8, ringMat, { cast: false, receive: false });
    box(s.x0 + i0, s.x0 + i0 + t, SLOT_Y0 + i0, SLOT_Y1 - i0, 10.5, 10.8, ringMat, { cast: false, receive: false });
    box(s.x1 - i0 - t, s.x1 - i0, SLOT_Y0 + i0, SLOT_Y1 - i0, 10.5, 10.8, ringMat, { cast: false, receive: false });
    // Chữ P1/P2 trên sàn, phía lối đi
    const txt = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshBasicMaterial({ map: textTexture(s.label, { fg: '#f1f5f9', size: 120, w: 256, h: 128 }), transparent: true, depthWrite: false }));
    txt.rotation.x = -Math.PI / 2;
    txt.position.set(X((s.x0 + s.x1) / 2), 10.7, Z(SLOT_Y0 + 24));
    root.add(txt);
    // Chặn bánh vàng đen (khối #67, #69)
    rbox(s.car.x - 45, s.car.x + 45, 515, 530, 10, 22, mat.hazard, 2);
    // Cảm biến Hall dưới gầm xe (khối #24, #27, #28, #55)
    const hall = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 1.2, 24), new THREE.MeshStandardMaterial({ color: COLORS.teal, emissive: COLORS.teal, emissiveIntensity: 1.6 }));
    hall.position.set(X(s.car.x), 10.8, Z(410));
    root.add(hall);
    // Biển tên trên tường sau (khối #71, #72)
    const signMat = new THREE.MeshStandardMaterial({ map: signTexture(s.label), roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.35 });
    signMat.emissiveMap = signMat.map;
    rbox(s.car.x - 50, s.car.x + 50, 538, 542, 150, 180, signMat, 1.5);
    const car = makeCar(s.color);
    pick(car, id);
    root.add(car);
    slotFx[id] = { id, glow, ringMat, car, present: 0, anim: null, label: s.label, x: s.car.x, y: s.car.y };
  }

  // Mũi tên hướng đi trên sàn (khối #61)
  const arrow = new THREE.Mesh(arrowGeometry(), new THREE.MeshStandardMaterial({ color: COLORS.line, roughness: 0.6 }));
  arrow.rotation.x = -Math.PI / 2;
  arrow.position.set(X(330), 10.6, Z(90));
  root.add(arrow);
  // Vạch chờ ở lối vào
  box(5, 22, 52, 208, 10, 10.5, mat.hazard, { cast: false });

  // Ô trống đầu tiên (xe kế tiếp sẽ vào): viền sáng thở nhanh hơn
  let guideFor = null;

  // ---------- Barie lối vào (khối #83 - #90) ----------
  box(8, 32, 212, 236, 10, 13, mat.dark);
  rbox(11, 29, 215, 233, 13, 58, new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }), 3);
  const armPivot = new THREE.Group();
  armPivot.position.set(X(20), 42.5, Z(224));
  const arm = new THREE.Mesh(new RoundedBoxGeometry(5, 5, 152, 2, 1.5), new THREE.MeshStandardMaterial({ map: stripeTexture(true), roughness: 0.5 }));
  arm.position.set(0, 0, 87);
  arm.castShadow = true;
  armPivot.add(arm);
  const armTip = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.2 }));
  armTip.position.set(0, 0, 162);
  armPivot.add(armTip);
  const gateLamp = new THREE.Mesh(new THREE.SphereGeometry(3.6, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0 }));
  gateLamp.position.copy(V(20, 224, 61));
  root.add(armPivot, gateLamp);
  let armOpen = 0;

  // ---------- Cụm cảm biến trên tường trái (khối #14 - #25, #60) ----------
  for (const yc of [247, 303]) {                                  // MQ-2 (trái) và MQ-135 (phải), board 32x22
    pick(box(9, 11, yc - 16, yc + 16, 161, 183, mat.pcbBlue), 'sensors');
    const can = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 10, 24), mat.metal);
    can.rotation.z = Math.PI / 2;
    can.position.set(X(16), 172, Z(yc));
    can.castShadow = true;
    root.add(pick(can, 'sensors'));
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(7.5, 24), new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 }));
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(X(21.2), 172, Z(yc));
    root.add(mesh);
  }
  pick(rbox(9, 25, 285, 321, 117, 139, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.5 }), 2), 'sensors'); // DHT11
  pick(box(9, 11, 238, 256, 117, 139, mat.pcbBlack), 'sensors');                                                           // cảm biến lửa
  const flameEye = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.3, emissive: 0x000000 }));
  flameEye.position.set(X(14), 128, Z(247));
  root.add(flameEye);
  box(-4, 4, 265, 285, 112, 128, mat.dark);                                                               // lỗ đi dây qua tường

  // ---------- Hộp mạch bên trái, đậy kín (khối #0, #49 - #59, #64, #65, #91 - #99) ----------
  for (const [x0, y0] of [[-110, 226], [-30, 226], [-110, 520], [-30, 520]]) box(x0, x0 + 20, y0, y0 + 20, 0, 8, mat.dark);
  box(-120, 0, 216, 550, 8, 12, mat.slab);                         // sàn hộp
  pick(box(-124, -120, 216, 550, 8, 200, mat.wall), 'esp');        // vách ngoài, có khe thông gió
  box(-120, 0, 546, 550, 8, 200, mat.wall);                        // vách sau
  pick(box(-120, 0, 216, 220, 8, 200, mat.wall), 'esp');          // vách trước
  pick(box(-124, 0, 216, 550, 196, 200, mat.wall), 'esp');         // nắp hộp
  // Bảng tên trên mặt trước hộp, có đèn trạng thái ESP32
  pick(rbox(-100, -20, 212, 216, 130, 178, mat.dark, 3), 'esp');
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(64, 20), new THREE.MeshBasicMaterial({ map: textTexture('ESP32', { fg: '#5eead4', size: 96, w: 384, h: 120 }), transparent: true, depthWrite: false }));
  plate.position.set(X(-66), 160, Z(211.8));
  root.add(plate);
  box(-124, 0, 216, 219, 196, 200, mat.led, { cast: false });
  for (const zc of [142, 150, 158, 166]) box(-126, -124, 456, 534, zc - 1, zc + 1, mat.trunk); // lá thông gió
  for (const y0 of [230, 340]) box(-25, 0, y0, y0 + 20, 200, 206, mat.metal);                  // bản lề nắp
  box(-108, -12, 530, 542, 14, 26, mat.trunk);                     // giá đỡ
  const espLed = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2 }));
  espLed.position.set(X(-32), 144, Z(212));
  root.add(espLed);

  // ---------- Quạt hút trên tường phải ----------
  const fanGroup = new THREE.Group();
  fanGroup.position.set(X(FAN.x - 6), FAN.z, Z(FAN.y));
  const fanFrame = new THREE.Mesh(new RoundedBoxGeometry(6, 36, 36, 2, 3), mat.dark);
  fanFrame.castShadow = true;
  fanGroup.add(fanFrame);
  const ringFan = new THREE.Mesh(new THREE.TorusGeometry(15.5, 1.2, 8, 32), mat.led);
  ringFan.rotation.y = Math.PI / 2;
  ringFan.position.x = -3.2;
  fanGroup.add(ringFan);
  const rotor = new THREE.Group();
  rotor.position.x = -3.5;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 3, 20), mat.metal);
  hub.rotation.z = Math.PI / 2;
  rotor.add(hub);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 });
  for (let i = 0; i < 7; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 11), bladeMat);
    const a = (i / 7) * Math.PI * 2;
    blade.position.set(0, Math.sin(a) * 9, Math.cos(a) * 9);
    blade.rotation.x = -a;
    blade.rotation.z = 0.5;
    rotor.add(blade);
  }
  fanGroup.add(rotor);
  root.add(pick(fanGroup, 'fan'));
  let fanSpeed = 0;

  // ---------- Đèn chiếu sáng: giữa tường sau, chiếu phủ cả P1 và P2 ----------
  pick(rbox(LAMP.x - 55, LAMP.x + 55, LAMP.y - 3, LAMP.y + 6, LAMP.z, LAMP.z + 7, mat.trunk, 2), 'lamp');
  const lens = new THREE.Mesh(new THREE.BoxGeometry(100, 1.2, 7), new THREE.MeshStandardMaterial({ color: 0xfff7d6, emissive: 0xffd27a, emissiveIntensity: 0 }));
  lens.position.set(X(LAMP.x), LAMP.z - 0.4, Z(LAMP.y + 1.5));
  root.add(pick(lens, 'lamp'));
  const spot = new THREE.SpotLight(0xffd88a, 0, 0, 0.98, 0.6, 0);
  spot.position.set(X(LAMP.x), LAMP.z - 2, Z(LAMP.y - 2));
  spot.target.position.set(X(LAMP.x), 10, Z(395));
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  root.add(spot, spot.target);
  // Quầng sáng hình nón dẹt, toả sang hai bên
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(250, 175, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  cone.scale.z = 0.42;
  cone.position.set(X(LAMP.x), LAMP.z - 86, Z(LAMP.y - 62));
  cone.rotation.x = -0.6;
  root.add(cone);
  let lampLevel = 0;

  // ---------- Báo cháy: đèn xoay, ngọn lửa, khói ----------
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0, roughness: 0.3 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(9, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), beaconMat);
  beacon.position.set(X(BEACON.x), BEACON.z, Z(BEACON.y));
  root.add(beacon);
  box(BEACON.x - 11, BEACON.x + 11, BEACON.y - 11, BEACON.y + 11, 210, 212, mat.dark);
  const strobe = new THREE.Group();
  strobe.position.set(X(BEACON.x), BEACON.z + 4, Z(BEACON.y));
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2d2d, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const dir of [1, -1]) {
    const g = new THREE.ConeGeometry(34, 240, 24, 1, true);
    g.translate(0, -120, 0);
    g.rotateZ(dir * Math.PI / 2);
    strobe.add(new THREE.Mesh(g, beamMat));
  }
  root.add(strobe);
  const strobeLight = new THREE.SpotLight(0xff3030, 0, 1400, 0.32, 0.5, 0);
  strobeLight.position.copy(strobe.position);
  root.add(strobeLight, strobeLight.target);
  const fireLight = new THREE.PointLight(0xff6a1a, 0, 480, 0);
  fireLight.position.copy(V(FIRE.x, FIRE.y, 45));
  root.add(fireLight);

  // Ngọn lửa: hạt cộng sáng, đổi màu vàng -> cam -> đỏ theo tuổi
  const NF = 90;
  const fPos = new Float32Array(NF * 3), fCol = new Float32Array(NF * 4), fLife = new Float32Array(NF), fSeed = new Float32Array(NF * 3);
  for (let i = 0; i < NF; i++) { fLife[i] = Math.random(); fSeed[i * 3] = Math.random() * 2 - 1; fSeed[i * 3 + 1] = Math.random() * 2 - 1; fSeed[i * 3 + 2] = 0.7 + Math.random() * 0.8; }
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  fGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 4));
  const flames = new THREE.Points(fGeo, new THREE.PointsMaterial({ size: 24, map: puffTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  flames.frustumCulled = false;
  flames.visible = false;
  root.add(flames);

  // ---------- Hạt khí gas / khói, bay về phía quạt khi quạt chạy ----------
  const N = 220;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
  const spawn = (i, smoke) => {
    if (smoke) {
      pos[i * 3] = X(FIRE.x + (Math.random() - 0.5) * 30);
      pos[i * 3 + 1] = 40 + Math.random() * 30;
      pos[i * 3 + 2] = Z(FIRE.y + (Math.random() - 0.5) * 30);
      vel[i * 3] = (Math.random() - 0.3) * 5; vel[i * 3 + 1] = 4 + Math.random() * 4; vel[i * 3 + 2] = (Math.random() - 0.5) * 5;
      return;
    }
    pos[i * 3] = X(40 + Math.random() * 730);
    pos[i * 3 + 1] = 20 + Math.random() * 170;
    pos[i * 3 + 2] = Z(20 + Math.random() * 510);
    vel[i * 3] = (Math.random() - 0.5) * 6; vel[i * 3 + 1] = (Math.random() - 0.3) * 3; vel[i * 3 + 2] = (Math.random() - 0.5) * 6;
  };
  for (let i = 0; i < N; i++) spawn(i);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pMat = new THREE.PointsMaterial({ size: 26, map: puffTexture(), transparent: true, opacity: 0, depthWrite: false, color: 0xa3e635 });
  const particles = new THREE.Points(pGeo, pMat);
  particles.frustumCulled = false;
  root.add(particles);

  // ---------- Nhãn kiểu hologram: chấm neo trên vật thể, đường dẫn, thẻ ----------
  const mkPin = (key, cls, at, stem) => {
    const pin = document.createElement('div');
    pin.className = 'g3d-pin ' + cls;
    pin.style.setProperty('--h', stem + 'px');
    pin.innerHTML = '<i class="pin-dot"></i><i class="pin-stem"></i>';
    const btn = document.createElement('button');
    btn.className = 'g3d-label';
    btn.addEventListener('click', () => focusOn(key));
    pin.append(btn);
    const obj = new CSS2DObject(pin);
    obj.position.copy(V(...at));
    root.add(obj);
    return { pin, btn };
  };
  const lbl = {
    A1: mkPin('A1', 'slot', [260, 409.5, 64], 34),
    A2: mkPin('A2', 'slot', [540, 409.5, 64], 34),
    fan: mkPin('fan', 'fan', [790, 400, 168], 46),
    sensors: mkPin('sensors', 'sens', [14, 275, 186], 40),
    esp: mkPin('esp', 'esp', [-60, 216, 182], 30),
    lamp: mkPin('lamp', 'lamp', [400, 536, 186], 26),
  };

  // ---------- Chất lượng hiển thị ----------
  const qParam = new URLSearchParams(location.search).get('g3d');
  let qChosen = qParam === 'high' || qParam === 'low' ? qParam : localStorage.getItem(Q_KEY);
  const weak = matchMedia('(max-width: 767px), (pointer: coarse)').matches
    || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  let hq = (qChosen || (weak ? 'low' : 'high')) === 'high';
  const qBtn = el.querySelector('.g3d-q');
  function applyQuality(high) {
    hq = high;
    const pr = hq ? Math.min(devicePixelRatio, 1.75) : Math.min(devicePixelRatio, 1);
    renderer.setPixelRatio(pr);
    composer.setPixelRatio(pr);
    if (hq && !mirror) {
      mirror = new Reflector(new THREE.PlaneGeometry(800, 550), { color: 0x8c9aab, textureWidth: 512, textureHeight: 512, clipBias: 0.003 });
      mirror.rotation.x = -Math.PI / 2;
      mirror.position.set(X(400), 10.02, Z(275));
      root.add(mirror);
    }
    if (mirror) mirror.visible = hq;
    floorTop.material.transparent = hq;
    floorTop.material.opacity = hq ? 0.8 : 1;
    floorTop.material.needsUpdate = true;
    sun.shadow.mapSize.setScalar(hq ? 2048 : 1024);
    sun.shadow.map?.dispose(); sun.shadow.map = null;
    qBtn.innerHTML = hq ? '<i class="ph-fill ph-sparkle"></i><span>Chất lượng cao</span>' : '<i class="ph ph-leaf"></i><span>Tiết kiệm</span>';
    qBtn.classList.toggle('on', hq);
    resize();
  }
  qBtn.addEventListener('click', () => {
    qChosen = hq ? 'low' : 'high';
    localStorage.setItem(Q_KEY, qChosen);
    applyQuality(!hq);
  });

  // ---------- Kích thước ----------
  let w = 0, h = 0;
  function resize() {
    w = stage.clientWidth; h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    labels.setSize(w, h);
    if (mirror) {
      const pr = renderer.getPixelRatio() * 0.5;
      mirror.getRenderTarget().setSize(Math.round(w * pr), Math.round(h * pr));
    }
    camera.aspect = w / h;
    // Màn hẹp: lùi camera ra để thấy trọn mô hình
    camera.fov = w < 640 ? 44 : 30;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  applyQuality(hq);

  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  io.observe(el);

  // ---------- Camera: bay mở màn, bay tới vật thể, lắc nhẹ khi rảnh ----------
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let flight = null, focusKey = null, lastInteract = 0, swayPrev = 0, introDone = reduce;
  const sph = new THREE.Spherical(), tmp = new THREE.Vector3();
  function flyTo(pos, target, dur = 1.2) {
    const a = new THREE.Spherical().setFromVector3(tmp.subVectors(camera.position, controls.target));
    const b = new THREE.Spherical().setFromVector3(tmp.subVectors(pos, target));
    if (b.theta - a.theta > Math.PI) b.theta -= Math.PI * 2;
    if (a.theta - b.theta > Math.PI) b.theta += Math.PI * 2;
    flight = { a, b, ta: controls.target.clone(), tb: target.clone(), k: 0, dur: reduce ? 0.001 : dur };
    swayPrev = 0;
  }
  if (!reduce) {
    // Mở màn: nhìn từ trên cao rồi lượn xuống góc mặc định
    camera.position.copy(HOME.target).add(tmp.setFromSpherical(new THREE.Spherical(2300, 0.2, -0.9)));
    controls.enabled = false;
  }
  el.querySelector('.g3d-reset').addEventListener('click', () => { closeFocus(false); flyTo(HOME.pos, HOME.target, 1.1); });
  controls.addEventListener('start', () => {
    flight = null; swayPrev = 0;
    lastInteract = clock.elapsedTime;
    el.classList.add('touched');
  });

  function focusOn(key) {
    const f = FOCUS[key];
    if (!f) return;
    focusKey = key;
    const target = V(...f.at);
    flyTo(target.clone().add(new THREE.Vector3(...f.off)), target, 1.25);
    card.hidden = false;
    card.dataset.key = key;
    card.querySelector('.gc-ico i').className = `ph-bold ph-${f.icon}`;
    card.querySelector('.gc-eyebrow').textContent = f.eyebrow;
    card.querySelector('.gc-title').textContent = f.title;
    fillCard();
    el.classList.add('focused', 'touched');
    Object.entries(lbl).forEach(([k, l]) => l.pin.classList.toggle('dim', k !== key));
  }
  function closeFocus(fly = true) {
    if (!focusKey) return;
    focusKey = null;
    card.hidden = true;
    el.classList.remove('focused');
    Object.values(lbl).forEach(l => l.pin.classList.remove('dim'));
    if (fly) flyTo(HOME.pos, HOME.target, 1.1);
    lastInteract = clock.elapsedTime;
  }
  card.querySelector('.gc-close').addEventListener('click', () => closeFocus());
  card.querySelector('.gc-go').addEventListener('click', () => {
    const f = FOCUS[focusKey];
    if (f) onSelect?.(f.tab, f.id);
  });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') closeFocus(); });

  // Bấm trực tiếp vào vật thể trên mô hình (không tính khi kéo xoay)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downAt = null, hoverAt = 0;
  const hitKey = e => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    for (const hit of ray.intersectObjects(pickables, true)) {
      let o = hit.object;
      while (o && !o.userData.pick) o = o.parent;
      if (o && o.visible !== false) return o.userData.pick;
    }
    return null;
  };
  renderer.domElement.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) return;
    downAt = null;
    const key = hitKey(e);
    if (key) focusOn(key);
    else if (focusKey) closeFocus();
  });
  renderer.domElement.addEventListener('pointermove', e => {
    if (e.buttons || performance.now() - hoverAt < 80) return;
    hoverAt = performance.now();
    renderer.domElement.style.cursor = hitKey(e) ? 'pointer' : '';
  });

  // ---------- Vòng lặp vẽ ----------
  const clock = new THREE.Clock();
  let fx = { fan: false, fire: false, lamp: false, gas: 0, online: true }, raf = 0, fireMix = 0, slow = 0;
  let lastState = null;

  function frame() {
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden || !w) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

    // Máy không theo kịp ở chất lượng cao (và người dùng chưa tự chọn): hạ xuống tiết kiệm
    if (hq && !qChosen) {
      slow = dt >= 0.045 ? slow + dt : Math.max(0, slow - dt);
      if (slow > 3) applyQuality(false);
    }

    // Camera
    if (!introDone && !flight) {
      flyTo(HOME.pos, HOME.target, 2.6);
      introDone = true;
    }
    if (flight) {
      flight.k = Math.min(1, flight.k + dt / flight.dur);
      const k = easeIO(flight.k);
      controls.target.lerpVectors(flight.ta, flight.tb, k);
      sph.set(
        THREE.MathUtils.lerp(flight.a.radius, flight.b.radius, k),
        THREE.MathUtils.lerp(flight.a.phi, flight.b.phi, k),
        THREE.MathUtils.lerp(flight.a.theta, flight.b.theta, k));
      camera.position.copy(controls.target).add(tmp.setFromSpherical(sph));
      if (flight.k >= 1) { flight = null; controls.enabled = true; lastInteract = t; }
    } else if (!focusKey && !reduce && t - lastInteract > 15) {
      // Rảnh 15 giây: camera lắc qua lại thật chậm quanh mô hình
      const s = 0.3 * Math.sin((t - lastInteract - 15) * 0.16);
      tmp.subVectors(camera.position, controls.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, s - swayPrev);
      camera.position.copy(controls.target).add(tmp);
      swayPrev = s;
    }
    controls.update();

    // Xe chạy vào / ra theo đường cong, barie mở khi xe tới cổng
    let nearGate = false, moving = false;
    for (const s of Object.values(slotFx)) {
      const near = animateCar(s, dt);
      moving ||= !!s.anim;
      nearGate ||= near;
    }
    armOpen += ((nearGate ? 1 : 0) - armOpen) * Math.min(1, dt * 5);
    armPivot.rotation.x = -armOpen * 1.35;
    const gateBlink = moving ? (Math.sin(t * 10) > 0 ? 1 : 0) : 0;
    gateLamp.material.emissiveIntensity = gateBlink * 4;
    armTip.material.emissiveIntensity = moving || fx.fire ? 1.5 + 1.5 * gateBlink : 0.6;

    // Ô trống: viền thở; ô được dẫn đường thở nhanh hơn
    for (const s of Object.values(slotFx)) {
      const free = s.present < 0.01 && !s.anim;
      const sp = s.id === guideFor ? 2.6 : 1.4;
      const br = 0.5 + 0.5 * Math.sin(t * sp);
      s.ringMat.opacity += ((free ? 0.35 + 0.55 * br : 0) - s.ringMat.opacity) * Math.min(1, dt * 6);
      s.ringMat.color.setHex(COLORS.free).multiplyScalar(1.4);
    }
    // Quạt
    fanSpeed += ((fx.fan ? 1 : 0) - fanSpeed) * Math.min(1, dt * 1.5);
    rotor.rotation.x -= fanSpeed * dt * 22;

    // Đèn chiếu sáng
    lampLevel += ((fx.lamp ? 1 : 0) - lampLevel) * Math.min(1, dt * 6);
    spot.intensity = lampLevel * 2.3;
    lens.material.emissiveIntensity = lampLevel * 2.2;
    cone.material.opacity = lampLevel * 0.05;

    // Báo cháy: đèn xoay, ánh đỏ, lửa và khói
    fireMix += ((fx.fire ? 1 : 0) - fireMix) * Math.min(1, dt * 3);
    const blink = reduce ? fireMix : fireMix * (0.55 + 0.45 * Math.sin(t * 9));
    beaconMat.emissiveIntensity = blink * 3;
    strobe.rotation.y += dt * 5.5 * fireMix;
    beamMat.opacity = fireMix * 0.1;
    strobeLight.intensity = fireMix * 2.2;
    const sa = strobe.rotation.y;
    strobeLight.target.position.set(strobe.position.x + Math.cos(sa) * 400, strobe.position.y - 90, strobe.position.z - Math.sin(sa) * 400);
    hemi.color.copy(hemiSky).lerp(hemiFire, fireMix * 0.55);
    flameEye.material.emissive.setHex(fx.fire ? 0xff4d00 : 0x000000);
    flameEye.material.emissiveIntensity = 2;
    fireLight.intensity = fireMix * (2.2 + (reduce ? 0 : Math.sin(t * 23) * 0.5 + Math.sin(t * 37) * 0.3));
    flames.visible = fireMix > 0.02;
    if (flames.visible) updateFlames(dt, t);

    // ESP32: xanh khi online, đỏ khi mất kết nối
    const ledHex = fx.online ? 0x22c55e : 0xef4444;
    espLed.material.color.setHex(ledHex);
    espLed.material.emissive.setHex(ledHex);
    espLed.material.emissiveIntensity = fx.online ? 1.6 + 0.8 * Math.sin(t * 3) : 2.4;

    // Hạt khí: dày hơn khi gas cao, thành khói bốc từ đám cháy khi báo cháy, bay ra quạt khi quạt chạy
    const target = fx.fire ? 0.5 : Math.min(0.5, Math.max(0, (fx.gas - 900) / 2600));
    pMat.opacity += (target - pMat.opacity) * Math.min(1, dt * 2);
    pMat.color.setHex(fx.fire ? 0x64748b : 0xa3e635);
    pMat.size = fx.fire ? 34 : 26;
    particles.visible = pMat.opacity > 0.01;
    if (particles.visible && !reduce) {
      const fxp = X(FAN.x), fyp = FAN.z, fzp = Z(FAN.y);
      for (let i = 0; i < N; i++) {
        const j = i * 3;
        if (fanSpeed > 0.05) {
          const dx = fxp - pos[j], dy = fyp - pos[j + 1], dz = fzp - pos[j + 2];
          const d = Math.hypot(dx, dy, dz) || 1;
          const pull = 90 * fanSpeed;
          vel[j] += (dx / d) * pull * dt; vel[j + 1] += (dy / d) * pull * dt; vel[j + 2] += (dz / d) * pull * dt;
        }
        vel[j + 1] += (fx.fire ? 3 : 0.5) * dt;
        vel[j] *= 0.985; vel[j + 1] *= 0.985; vel[j + 2] *= 0.985;
        pos[j] += vel[j] * dt * 4; pos[j + 1] += vel[j + 1] * dt * 4; pos[j + 2] += vel[j + 2] * dt * 4;
        if (pos[j] > X(FAN.x + 40) || pos[j + 1] > 230 || pos[j + 1] < 12 || pos[j] < X(5) || pos[j + 2] > Z(-30) || pos[j + 2] < Z(545)) spawn(i, fx.fire);
      }
      pGeo.attributes.position.needsUpdate = true;
    }

    if (hq) composer.render(); else renderer.render(scene, camera);
    labels.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function updateFlames(dt, t) {
    const cx = X(FIRE.x), cz = Z(FIRE.y);
    for (let i = 0; i < NF; i++) {
      const sp = fSeed[i * 3 + 2];
      fLife[i] += dt * sp * (reduce ? 0.3 : 1.1);
      if (fLife[i] >= 1) { fLife[i] -= 1; fSeed[i * 3] = Math.random() * 2 - 1; fSeed[i * 3 + 1] = Math.random() * 2 - 1; }
      const l = fLife[i], spread = 16 * (1 - l * 0.8);
      const sway = Math.sin(t * 6 + i) * 3 * l;
      fPos[i * 3] = cx + fSeed[i * 3] * spread + sway;
      fPos[i * 3 + 1] = 12 + l * 72 * sp;
      fPos[i * 3 + 2] = cz + fSeed[i * 3 + 1] * spread * 0.8;
      // vàng trắng -> cam -> đỏ sẫm; giá trị > 1 để hậu kỳ làm loé sáng
      const r = 2.4 - l * 1.1, g = Math.max(0.08, 1.7 - l * 2.4), b = Math.max(0.02, 0.6 - l * 1.6);
      const a = Math.pow(Math.sin(Math.PI * l), 1.3) * fireMix;
      fCol.set([r, g, b, a], i * 4);
    }
    fGeo.attributes.position.needsUpdate = true;
    fGeo.attributes.color.needsUpdate = true;
  }

  // Đường đi của xe (toạ độ STL). Vào: chạy thẳng qua ô rồi lùi theo đường cong vào chuồng.
  // Ra: tiến ra khỏi ô, rẽ trái chạy về lối vào.
  function poseIn(s, p) {
    const M = { x: s.x + 120, y: LANE_Y + 5 };
    if (p < 0.5) {
      const u = easeIO(p / 0.5);
      return { x: GATE.x + (M.x - GATE.x) * u, y: GATE.y + (M.y - GATE.y) * u, nx: 1, ny: 0, rev: false };
    }
    const u = easeIO((p - 0.5) / 0.5);
    const b = bezier(M, { x: s.x + 20, y: M.y }, { x: s.x, y: s.y - 170 }, { x: s.x, y: s.y }, u);
    return { x: b.x, y: b.y, nx: -b.dx, ny: -b.dy, rev: true };
  }
  function poseOut(s, p) {
    const u = easeIO(p);
    const b = bezier({ x: s.x, y: s.y }, { x: s.x, y: 230 }, { x: s.x * 0.45, y: LANE_Y }, GATE, u);
    return { x: b.x, y: b.y, nx: b.dx, ny: b.dy, rev: false };
  }
  function animateCar(s, dt) {
    const car = s.car, ud = car.userData;
    let pose, scale = 1;
    if (s.anim) {
      const dur = s.anim.kind === 'in' ? 5 : 3.4;
      s.anim.p = Math.min(1, s.anim.p + dt / dur);
      const p = s.anim.p;
      pose = s.anim.kind === 'in' ? poseIn(s, p) : poseOut(s, p);
      scale = s.anim.kind === 'in' ? 0.6 + 0.4 * clamp01(p / 0.1) : 0.6 + 0.4 * clamp01((1 - p) / 0.1);
      if (p >= 1) { s.present = s.anim.kind === 'in' ? 1 : 0; s.anim = null; }
    } else {
      pose = { x: s.x, y: s.y, nx: 0, ny: -1, rev: false };
    }
    car.visible = !!s.anim || s.present > 0;
    car.position.set(X(pose.x), 0, Z(pose.y));
    car.rotation.y = Math.atan2(pose.nx, -pose.ny);
    car.scale.setScalar(scale);
    // Đèn pha rọi xuống sàn khi chạy tới, đèn lùi trắng khi lùi
    const drive = s.anim && !pose.rev ? 1 : 0, back = s.anim && pose.rev ? 1 : 0;
    ud.pool.material.opacity += (drive * 0.35 - ud.pool.material.opacity) * Math.min(1, dt * 8);
    ud.head.emissiveIntensity = 1.2 + drive * 1.4;
    ud.tail.emissive.setHex(back ? 0xffffff : 0xef4444);
    ud.tail.emissiveIntensity = back ? 3 : 1.2;
    return !!s.anim && pose.x < 140;
  }

  // ---------- Cập nhật theo trạng thái hệ thống ----------
  let first = true;
  function update(state) {
    lastState = state;
    let firstFree = null;
    for (const [id, s] of Object.entries(slotFx)) {
      const slot = state.slots[id];
      const occ = !!slot?.occupied;
      const want = occ || slot?.pending ? 1 : 0;
      if (first) s.present = want;                          // lần đầu: đặt xe vào luôn, không chạy hiệu ứng
      else if (want && s.present === 0 && s.anim?.kind !== 'in') s.anim = { kind: 'in', p: 0 };
      else if (!want && (s.present === 1 || s.anim?.kind === 'in') && s.anim?.kind !== 'out') { s.anim = { kind: 'out', p: 0 }; s.present = 0; }
      if (!want && !firstFree) firstFree = id;
      s.glow.material.color.setHex(occ ? COLORS.occ : COLORS.free);
      s.glow.material.opacity = occ ? 0.1 : 0.18;
      const st = occ ? 'Có xe' : slot?.pending ? 'Xe đang vào' : 'Trống';
      setLabel(lbl[id].btn, `<b>${s.label}</b><span class="dot ${occ ? 'occ' : 'free'}"></span>${st}`);
      lbl[id].pin.classList.toggle('occ', occ);
    }
    first = false;
    guideFor = firstFree;

    fx.lamp = !!state.lights.A1?.on;
    fx.fan = !!state.fan.on;
    fx.fire = !!state.fire.alarm;
    fx.gas = latest('gas') ?? 0;
    fx.online = isEnvOnline();
    el.classList.toggle('alarm', fx.fire);
    el.classList.toggle('offline', !fx.online);
    setLabel(lbl.fan.btn, `<i class="ph-bold ph-fan ${fx.fan ? 'spin' : ''}"></i>Quạt ${fx.fan ? 'đang hút' : 'nghỉ'}`);
    lbl.fan.pin.classList.toggle('on', fx.fan);
    setLabel(lbl.lamp.btn, `<i class="ph-fill ph-lightbulb"></i>Đèn chiếu sáng · ${fx.lamp ? 'bật' : 'tắt'}`);
    lbl.lamp.pin.classList.toggle('on', fx.lamp);
    const gas = latest('gas'), air = latest('air'), temp = latest('temp');
    const gasLv = gas >= T.gasFire ? 'crit' : gas >= T.gasFanOn ? 'warn' : '';
    setLabel(lbl.sensors.btn, `<i class="ph-bold ph-cloud"></i>MQ-2 <b class="num ${gasLv}">${fmtInt(gas)}</b> · MQ-135 <b class="num">${fmtInt(air)}</b> · <b class="num">${fmtDec(temp)}°C</b>`);
    lbl.sensors.pin.classList.toggle('stale', !fx.online);
    lbl.sensors.pin.classList.toggle('bad', fx.fire);
    setLabel(lbl.esp.btn, `<span class="dot ${fx.online ? 'free' : 'occ'}"></span>ESP32 ${fx.online ? 'online' : 'mất kết nối'}`);
    lbl.esp.pin.classList.toggle('bad', !fx.online);
    if (focusKey) fillCard();
  }

  function fillCard() {
    const s = lastState;
    if (!s || !focusKey) return;
    const rows = cardRows(focusKey, s);
    setLabel(card.querySelector('.gc-rows'), rows.map(([k, v, lv]) => `<div><dt>${k}</dt><dd class="${lv || ''}">${v}</dd></div>`).join(''));
  }

  function destroy() {
    cancelAnimationFrame(raf);
    ro.disconnect(); io.disconnect();
    controls.dispose(); composer.dispose(); renderer.dispose(); pmrem.dispose();
    mirror?.dispose();
  }

  return { el, update, destroy };

  // ---------- Hàm dựng phụ ----------
  function rightWallWithFanHole() {
    // Tường phải x = 795..800, khoét lỗ tròn cho quạt tại (y 400, z 150)
    const shape = new THREE.Shape();
    shape.moveTo(0, 10); shape.lineTo(550, 10); shape.lineTo(550, 210); shape.lineTo(0, 210); shape.lineTo(0, 10);
    const hole = new THREE.Path();
    hole.absarc(FAN.y, FAN.z, 16, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 5, bevelEnabled: false, curveSegments: 32 });
    const mesh = new THREE.Mesh(geo, mat.wall);
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(X(795), 0, 275);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
}

// Nội dung thẻ thông tin khi bấm vào một vật thể: [nhãn, giá trị, mức]
function cardRows(key, s) {
  const online = isEnvOnline();
  const gas = latest('gas'), air = latest('air');
  const lvGas = gas >= T.gasFire ? 'crit' : gas >= T.gasFanOn ? 'warn' : 'good';
  if (key === 'A1' || key === 'A2') {
    const sl = s.slots[key];
    const st = sl.occupied ? ['Có xe', 'crit'] : sl.pending ? ['Xe đang vào', 'warn'] : ['Trống', 'good'];
    return [
      ['Trạng thái', st[0], st[1]],
      [sl.occupied ? 'Đã đỗ' : 'Trống được', fmtDur(Date.now() - sl.since)],
      ['Từ lúc', fmtTime(sl.since)],
      ['Cảm biến', 'Hall dưới gầm xe'],
    ];
  }
  if (key === 'fan') return [
    ['Trạng thái', s.fan.on ? 'Đang hút' : 'Nghỉ', s.fan.on ? 'good' : ''],
    ['Chế độ', s.fan.mode === 'manual' ? 'Chỉnh tay' : 'Tự động'],
    ['MQ-2 (gas)', `${fmtInt(gas)} ADC`, lvGas],
    ['MQ-135 (không khí)', `${fmtInt(air)} ADC`, air >= T.airFanOn ? 'warn' : 'good'],
    ['Bật khi 1 cảm biến ≥', `${T.gasFanOn} / ${T.airFanOn}`],
    ['Tắt khi cả hai ≤', `${T.gasFanOff} / ${T.airFanOff}`],
    ['Hôm nay đã chạy', fmtDur(s.fan.todayMs || 0)],
  ];
  if (key === 'sensors') return [
    ['MQ-2 (gas)', `${fmtInt(gas)} ADC`, lvGas],
    ['MQ-135 (không khí)', `${fmtInt(air)} ADC`, air >= T.airFanOn ? 'warn' : 'good'],
    ['Nhiệt độ', `${fmtDec(latest('temp'))} °C`],
    ['Độ ẩm', `${fmtInt(latest('hum'))} %`],
    ['Lửa (hồng ngoại)', s.fire.alarm ? 'Phát hiện' : 'Không có', s.fire.alarm ? 'crit' : 'good'],
    ['Cập nhật', online ? fmtTime(envUpdatedAt()) : 'Mất kết nối', online ? '' : 'crit'],
  ];
  if (key === 'esp') {
    const d = s.devices.main;
    return [
      ['Kết nối', d.online ? 'Online' : 'Mất kết nối', d.online ? 'good' : 'crit'],
      ['WiFi', d.rssi != null ? `${d.rssi} dBm` : '--'],
      ['Lần cuối', fmtTime(d.lastSeen)],
      ['Vị trí', 'Hộp mạch bên trái, đã đậy kín'],
    ];
  }
  if (key === 'lamp') {
    const L = s.lights.A1;
    return [
      ['Trạng thái', L?.on ? 'Đang sáng' : 'Tắt', L?.on ? 'warn' : ''],
      ['Chế độ', L?.mode === 'manual' ? 'Chỉnh tay' : 'Tự động'],
      ['Vùng chiếu', 'Cả P1 và P2'],
      ['Vị trí', 'Giữa tường sau, dưới dầm'],
    ];
  }
  return [];
}

function bezier(a, b, c, d, u) {
  const v = 1 - u;
  const x = v * v * v * a.x + 3 * v * v * u * b.x + 3 * v * u * u * c.x + u * u * u * d.x;
  const y = v * v * v * a.y + 3 * v * v * u * b.y + 3 * v * u * u * c.y + u * u * u * d.y;
  let dx = 3 * v * v * (b.x - a.x) + 6 * v * u * (c.x - b.x) + 3 * u * u * (d.x - c.x);
  let dy = 3 * v * v * (b.y - a.y) + 6 * v * u * (c.y - b.y) + 3 * u * u * (d.y - c.y);
  const l = Math.hypot(dx, dy) || 1;
  dx /= l; dy /= l;
  return { x, y, dx, dy };
}

// Xe ô tô theo kích thước trong STL: thân 60 x 145, cao tới 60 mm, đầu xe là trục +Z của nhóm
function makeCar(color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1324, metalness: 0.2, roughness: 0.05, clearcoat: 1 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x0f1115, roughness: 0.85 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.25 });
  const head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 1.6 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0xef4444, emissiveIntensity: 1.2 });
  const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };

  add(new THREE.Mesh(new RoundedBoxGeometry(58, 18, 143, 4, 7), paint), 0, 27, 0);     // thân (z 17..37)
  add(new THREE.Mesh(new RoundedBoxGeometry(50, 20, 80, 4, 9), glass), 0, 46, -11.5);   // cabin kính (z 37..57)
  add(new THREE.Mesh(new RoundedBoxGeometry(48, 4, 52, 3, 2), paint), 0, 57, -14);      // mui
  add(new THREE.Mesh(new RoundedBoxGeometry(46, 1.5, 34, 2, 0.7), paint), 0, 36.6, 46); // nắp capo
  for (const sx of [-1, 1]) {
    for (const zz of [46.5, -46.5]) {
      const wh = add(new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.2, 7, 24), tire), sx * 27, 19, zz);
      wh.rotation.z = Math.PI / 2;
      const r = add(new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 7.4, 16), rim), sx * 27, 19, zz);
      r.rotation.z = Math.PI / 2;
    }
    add(new THREE.Mesh(new RoundedBoxGeometry(13, 4, 2, 2, 1), head), sx * 19, 30, 72);   // đèn pha
    add(new THREE.Mesh(new RoundedBoxGeometry(13, 4, 2, 2, 1), tail), sx * 19, 30, -72);  // đèn hậu
    add(new THREE.Mesh(new RoundedBoxGeometry(4, 5, 6, 2, 1.5), paint), sx * 30.5, 42, 19.5); // gương
  }
  // Vệt đèn pha trên sàn phía trước xe
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(110, 150),
    new THREE.MeshBasicMaterial({ map: poolTexture(), color: 0xfff3d6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 11, 72 + 72);
  g.add(pool);
  g.userData = { head, tail, pool };
  return g;
}

function arrowGeometry() {
  // Mũi tên dài 140, rộng 44 như khối #61, mũi hướng sang phải (x tăng)
  const s = new THREE.Shape();
  s.moveTo(0, -9); s.lineTo(95, -9); s.lineTo(95, -22); s.lineTo(140, 0); s.lineTo(95, 22); s.lineTo(95, 9); s.lineTo(0, 9); s.lineTo(0, -9);
  return new THREE.ShapeGeometry(s);
}

// ---------- Texture vẽ bằng canvas (không cần ảnh ngoài) ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

function backgroundTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    const lin = g.createLinearGradient(0, 0, 0, h);
    lin.addColorStop(0, '#0b1d33'); lin.addColorStop(1, '#050c18');
    g.fillStyle = lin; g.fillRect(0, 0, w, h);
    const r1 = g.createRadialGradient(w * 0.12, 0, 0, w * 0.12, 0, w * 0.75);
    r1.addColorStop(0, 'rgba(45,212,191,.20)'); r1.addColorStop(1, 'rgba(45,212,191,0)');
    g.fillStyle = r1; g.fillRect(0, 0, w, h);
    const r2 = g.createRadialGradient(w, h * 0.1, 0, w, h * 0.1, w * 0.7);
    r2.addColorStop(0, 'rgba(56,189,248,.16)'); r2.addColorStop(1, 'rgba(56,189,248,0)');
    g.fillStyle = r2; g.fillRect(0, 0, w, h);
  });
}

function asphaltTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#262e3a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 28 + Math.random() * 40;
      g.fillStyle = `rgba(${v},${v + 6},${v + 14},${0.35 + Math.random() * 0.4})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4);
    }
  }, [3, 2]);
}

function stripeTexture(fine) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = fine ? '#f8fafc' : '#facc15'; g.fillRect(0, 0, w, h);
    g.fillStyle = fine ? '#ef4444' : '#111827';
    for (let i = -h; i < w + h; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - h, h); g.lineTo(i - h, h); g.fill(); }
  }, fine ? [1, 6] : [2, 1]);
}

function textTexture(text, { fg, size, w, h }) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = fg; g.font = `700 ${size}px "Space Grotesk", "Be Vietnam Pro", system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 6);
  });
}

function signTexture(text) {
  return canvasTex(512, 160, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#0b2440'); grd.addColorStop(1, '#0f3a4f');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2dd4bf'; g.fillRect(0, h - 14, w, 14);
    g.fillStyle = '#ffffff'; g.font = '700 104px "Space Grotesk", "Be Vietnam Pro", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 - 4);
  });
}

function puffTexture() {
  return canvasTex(64, 64, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
}

function poolTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h * 0.2, 0, w / 2, h * 0.35, w * 0.6);
    grd.addColorStop(0, 'rgba(255,255,255,.95)'); grd.addColorStop(0.5, 'rgba(255,255,255,.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
}

function setLabel(node, htmlStr) {
  if (node._h !== htmlStr) { node.innerHTML = htmlStr; node._h = htmlStr; }
}
