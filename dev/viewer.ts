import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
const q = new URLSearchParams(location.search);
const r = new THREE.WebGLRenderer({ antialias: true });
r.setSize(innerWidth, innerHeight); r.setPixelRatio(1);
r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fb4d8);
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x4a5a3a, 1.0));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(3, 6, 5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = sun.shadow.camera.bottom = -4; sun.shadow.camera.right = sun.shadow.camera.top = 4; sun.shadow.bias=-0.0005; sun.shadow.normalBias=0.02;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(8, 48), new THREE.MeshStandardMaterial({ color: 0x5a7a44, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const cam = new THREE.PerspectiveCamera(+(q.get('fov') || 30), innerWidth / innerHeight, 0.05, 100);
const yaw = +(q.get('yaw') || 0.4), dist = +(q.get('d') || 4), ty = +(q.get('ty') || 1), pitch = +(q.get('p') || 0.12);
const tx = +(q.get('tx') || 0);
cam.position.set(tx + Math.sin(yaw) * dist * Math.cos(pitch), ty + Math.sin(pitch) * dist, Math.cos(yaw) * dist * Math.cos(pitch));
cam.lookAt(tx, ty, 0);
if (!q.get('rig')) new GLTFLoader().load(`/models/${q.get('m') || 'wren'}.glb`, (g) => {
  let x = 0.9;
  g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } });
  if (q.get('m') === 'enemies' || q.get('m') === 'npcs') { let ex = 0; for (const c of [...g.scene.children]) { c.position.x = ex; ex += c.name.includes('sentinel') ? 3.6 : q.get('m') === 'npcs' ? 0.9 : 2.1; } }
  else for (const c of [...g.scene.children]) {
    if (c.name !== 'WrenRig' && !c.name.endsWith('Rig') && q.get('props') !== '0' && !(c as THREE.Mesh).isSkinnedMesh) { c.position.x += x; x += 0.5; }
  }
  (window as any).__g = g;
  scene.add(g.scene);
  if (g.animations.length) { const mx = new THREE.AnimationMixer(g.scene); mx.clipAction(g.animations[0]).play(); mx.update(+(q.get('t') || 0.3)); }
  r.render(scene, cam); (window as any).__ready = true;
});
// ?rig=1 : real game rig + model, posed to check skinning
import { buildWrenHero, createMaterialLibrary } from '../src/game/voxelBuilder';
import { applyWrenModel, markRest, loadModel } from '../src/game/models';
if (q.get('rig')) {
  const hero = buildWrenHero(createMaterialLibrary(4));
  markRest(hero.root);
  scene.add(hero.root);
  loadModel('wren').then((g) => {
    const link = applyWrenModel(hero, g)!;
    const poses: Record<string, [number, number, number]> = JSON.parse(q.get('pose') || '{}');
    for (const [k, v] of Object.entries(poses)) (hero as any)[k].rotation.set(...v);
    hero.bowGroup.visible = q.get('bow') === '1';
    hero.gliderGroup.visible = q.get('glider') === '1';
    link.sync();
    r.render(scene, cam);
  });
}
