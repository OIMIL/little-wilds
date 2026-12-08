import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { meadowFold, meadowFoldScale, meadowSheepScale, meadowFence, meadowGateLeaf, meadowHomes, createMeadowFlock } from './meadow-flock.js';
import {celRamp,INK,OUTLINE_SCALE} from './art-direction.js';
import {createTrailNetwork} from './trail-network.js';
import {createInkDetailPass} from './ink-detail.js';
import {meadowFoldWear,meadowFoldGrass} from './meadow-ground.js';
import {createSceneWarmup} from './scene-warmup.js';

const host = document.querySelector('#canvas-host');
const status = document.querySelector('#status');
const scene = new THREE.Scene();
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);
const inkDetailPass=createInkDetailPass(renderer);
host.appendChild(renderer.domElement);
renderer.domElement.setAttribute('aria-label', '拖动旋转草原，滚轮缩放，点击小羊');

const camera = new THREE.OrthographicCamera(-30, 30, 20, -20, .1, 220);
camera.position.set(33, 27, 38);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2.2, 0);
controls.enableDamping = true;
controls.dampingFactor = .055;
controls.enablePan = false;
controls.minZoom = .65;
controls.maxZoom = 2.8;
controls.minPolarAngle = .32;
controls.maxPolarAngle = Math.PI / 2.08;
controls.rotateSpeed = .65;
controls.update();
controls.saveState();

let seed = 58421;
function rand() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const range = (a, b) => a + rand() * (b - a);
const gradient = celRamp;
const palette = { ink: INK, cream: 0xf2e5b9, wood: 0x795e4c, roof: 0xbb6951, grass: 0x90a855 };
const materials = new Map();
function toon(color, options = {}) {
  const key = `${color}-${JSON.stringify(options)}`;
  if (!materials.has(key)) materials.set(key, new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...options }));
  return materials.get(key);
}
const ink = new THREE.MeshBasicMaterial({ color: palette.ink, side: THREE.BackSide });
function mesh(geometry, material, parent, pos = [0, 0, 0], scale = [1, 1, 1], outline = false) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...pos);
  object.scale.set(...scale);
  object.castShadow = true;
  object.receiveShadow = true;
  if (outline) {
    const shell = new THREE.Mesh(geometry, ink);
    shell.scale.setScalar(OUTLINE_SCALE);
    object.add(shell);
  }
  parent.add(object);
  return object;
}
const box = new THREE.BoxGeometry(1, 1, 1);
const sphere = new THREE.SphereGeometry(1, 12, 8);
const ico = new THREE.IcosahedronGeometry(1, 1);
function beam(parent, from, to, width, color, outline = true) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const object = mesh(box, toon(color), parent, a.clone().add(b).multiplyScalar(.5).toArray(), [width, a.distanceTo(b), width], outline);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return object;
}

const hemi = new THREE.HemisphereLight(0xf9f4d8, 0x777b9a, 2.05);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0c7, 2.15);
sun.position.set(-17, 30, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: .5, far: 90 });
sun.shadow.normalBias = .065;
sun.shadow.bias = -.00025;
sun.shadow.radius = 2;
scene.add(sun);

const island = new THREE.Group();
island.visible=false;
scene.add(island);
// The scene collection reuses the original meadow and its renderer intact.
export const collection = { lighting: false, update: null };
const HALF = 12.5;
function height(x, z) {
  return .35 + 1.85 * Math.exp(-((x + 6) ** 2 / 39 + (z + 5) ** 2 / 48))
    + 1.65 * Math.exp(-((x - 7) ** 2 / 32 + (z + 7) ** 2 / 35))
    + 1.3 * Math.exp(-((x - 5) ** 2 / 52 + (z - 6) ** 2 / 28))
    + .27 * Math.sin(x * .36 + z * .18) + .2 * Math.cos(z * .48 - x * .14);
}
const windUniforms = { uTime: { value: 0 }, uWind: { value: .38 } };
const grassMaterial = new THREE.MeshToonMaterial({ color: 0xffffff, side: THREE.DoubleSide, gradientMap: gradient });
// Shared grass belongs to the renderer kit, not the meadow's expensive model.
configureGrassMaterial();
let rotor,flock,foldLantern,millWindowMaterial,grass;
let trees=[],sheep=[],pickables=[],millWindowLights=[];
const sheepNames = ['棉花糖', '小云朵', '奶油', '糯米', '芝麻', '布丁', '麦麦', '团子', '雪球', '泡芙', '绵绵', '小满', '麦穗', '小岚', '奶盖', '团圆', '云片', '铃铛'];
let meadowModel;
export function buildMeadow(){
  if(meadowModel)return meadowModel;
  // Collection startup builds only the requested scene. The meadow uses the
  // same background build/style/GPU-ready pipeline as every other tab.
const terrainGeometry = new THREE.PlaneGeometry(25, 25, 100, 100);
terrainGeometry.rotateX(-Math.PI / 2);
const terrainPositions = terrainGeometry.attributes.position;
const terrainColors = [];
const terrainLow = new THREE.Color('#6f9653');
const terrainHigh = new THREE.Color('#a6b967');
const meadowPathColor=0xc8b787,foldSoil=new THREE.Color(meadowPathColor);
for (let i = 0; i < terrainPositions.count; i++) {
  const x = terrainPositions.getX(i), z = terrainPositions.getZ(i);
  const y = height(x, z);
  terrainPositions.setY(i, y);
  const tint = .33 + .18 * Math.sin(x * .4 + z * .18) + .15 * Math.cos(z * .6) + y * .065;
  const color = terrainLow.clone().lerp(terrainHigh, tint);
  color.lerp(foldSoil,meadowFoldWear(x,z));
  terrainColors.push(color.r, color.g, color.b);
}
terrainGeometry.setAttribute('color', new THREE.Float32BufferAttribute(terrainColors, 3));
terrainGeometry.computeVertexNormals();
const terrain = mesh(terrainGeometry, toon(0xffffff, { vertexColors: true }), island);
terrain.castShadow = false;

// Exposed earth makes the meadow a tangible square slice of landscape.
function earthStrip(depthTop, depthBottom, color, topFollows = false) {
  const vertices = [];
  const sides = [t => [-HALF + 25 * t, -HALF], t => [HALF, -HALF + 25 * t], t => [HALF - 25 * t, HALF], t => [-HALF, HALF - 25 * t]];
  for (const edge of sides) for (let i = 0; i < 100; i++) {
    const [x1, z1] = edge(i / 100), [x2, z2] = edge((i + 1) / 100);
    const top1 = topFollows ? height(x1, z1) : depthTop + Math.sin(x1 * .39 + z1 * .3) * .1;
    const top2 = topFollows ? height(x2, z2) : depthTop + Math.sin(x2 * .39 + z2 * .3) * .1;
    const bottom1 = depthBottom + Math.sin(x1 * .39 + z1 * .3) * .1;
    const bottom2 = depthBottom + Math.sin(x2 * .39 + z2 * .3) * .1;
    vertices.push(x1, top1, z1, x2, top2, z2, x1, bottom1, z1, x2, top2, z2, x2, bottom2, z2, x1, bottom1, z1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.computeVertexNormals();
  mesh(g, toon(color, { side: THREE.DoubleSide }), island);
}
earthStrip(0, -.3, 0x687343, true);
earthStrip(-.3, -1.35, 0xb49671);
earthStrip(-1.35, -2.3, 0xc9ad83);
earthStrip(-2.3, -3.4, 0xa78969);
mesh(box, toon(0xa78969), island, [0, -3.4, 0], [25, .15, 25]);
for (let side = 0; side < 4; side++) {
  const points = [];
  for (let j = 0; j <= 100; j++) {
    let x, z;
    if (side === 0) { x = -HALF + j / 4; z = HALF; }
    if (side === 1) { x = HALF; z = -HALF + j / 4; }
    if (side === 2) { x = -HALF + j / 4; z = -HALF; }
    if (side === 3) { x = -HALF; z = -HALF + j / 4; }
    points.push(new THREE.Vector3(x, height(x, z) + .015, z));
  }
  island.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x475748, transparent: true, opacity: .65 })));
}
// Parchment-colored stones in the cut soil.
for (let i = 0; i < 90; i++) {
  const face = Math.floor(rand() * 4), a = range(-12.2, 12.2), y = range(-3.15, -.45), s = range(.035, .13);
  const pos = face === 0 ? [a, y, HALF + .01] : face === 1 ? [HALF + .01, y, a] : face === 2 ? [a, y, -HALF - .01] : [-HALF - .01, y, a];
  mesh(ico, toon(i % 3 ? 0xd3bc94 : 0x806f5c), island, pos, [s * 1.5, s, s]);
}

// The main path now finishes at the mill's front door instead of passing
// through its base. Its long, quiet arc keeps the focus on open grassland.
const meadowTrails=createTrailNetwork([
  {points:[[-5.3,-3.99],[-5.98,-2.25],[-5.22,-.25],[-5.92,2.05],[-5.08,4.38],[-5.66,6.72],[-4.72,9.35],[-3.1,12.5]],width:1.16},
  {points:[[-5.52,6.15],[-3.72,5.7],[-1.82,6.24],[.18,5.67],[1.82,6.17],[meadowFold.minX,meadowFold.gateZ],[3.72,meadowFold.gateZ]],width:.8}
],{blend:1.4});
mesh(meadowTrails.surface(height).geometry,toon(meadowPathColor,{side:THREE.DoubleSide}),island).castShadow=false;
function nearPath(x,z,padding=.75){return meadowTrails.contains(x,z,Math.max(.1,padding-.5));}

// GPU-driven grass: a travelling broad gust plus smaller individual ripples.
const blade = new THREE.BufferGeometry();
blade.setAttribute('position', new THREE.Float32BufferAttribute([-.045, 0, 0, .045, 0, 0, -.029, .45, .015, .029, .45, .015, .006, .83, -.04], 3));
blade.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, .54, 1, .54, .5, 1], 2));
blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
blade.computeVertexNormals();
const grassCount = innerWidth < 700 ? 34000 : 62000;
grass = new THREE.InstancedMesh(blade, grassMaterial, grassCount);
const dummy = new THREE.Object3D();
const grassColors = ['#82a253', '#99b366', '#acba6a', '#749850', '#8aa95a', '#b4be79'].map(c => new THREE.Color(c));
let grassIndex = 0;
for (let i = 0; i < grassCount; i++) {
  const x = range(-HALF + .04, HALF - .04), z = range(-HALF + .04, HALF - .04);
  const atMill = Math.hypot(x + 5.3, z + 5) < 1.38;
  const foldGrowth=meadowFoldGrass(x,z);
  if (nearPath(x, z) || atMill || foldGrowth.density===0 || rand()>foldGrowth.density) continue;
  dummy.position.set(x, height(x, z) - .02, z);
  dummy.rotation.set(0, range(0, Math.PI * 2), range(-.08, .08));
  const size = range(.55, 1.04);
  dummy.scale.set(range(.75, 1.5), size * (.75 + .25 * Math.sin(z * .3 + x * .2))*foldGrowth.height, 1);
  dummy.updateMatrix();
  grass.setMatrixAt(grassIndex, dummy.matrix);
  const patch = Math.sin(x * .44 + z * .21) * .45 + Math.sin(z * .68 - x * .13) * .3 + rand() * .25;
  grass.setColorAt(grassIndex, grassColors[THREE.MathUtils.clamp(Math.floor((patch + .75) * 3.5), 0, grassColors.length - 1)]);
  grassIndex++;
}
grass.count = grassIndex;
grass.receiveShadow = true;
grass.frustumCulled = false;
island.add(grass);

// A traditional plaster-and-timber windmill with four linen sails.
const mill = new THREE.Group();
mill.position.set(-5.3, height(-5.3, -5) - .05, -5);
mill.scale.setScalar(.66);
island.add(mill);
mesh(new THREE.CylinderGeometry(1.55, 1.9, .35, 16), toon(0xb2a58b), mill, [0, .17, 0], [1, 1, 1], true);
mesh(new THREE.CylinderGeometry(1.08, 1.57, 7.4, 18), toon(0xe8dfba), mill, [0, 3.9, 0], [1, 1, 1], true);
mesh(new THREE.CylinderGeometry(1.19, 1.22, .23, 18), toon(0xc9bf9f), mill, [0, 7.48, 0], [1, 1, 1], true);
mesh(new THREE.ConeGeometry(1.62, 1.65, 18), toon(palette.roof), mill, [0, 8.35, 0], [1, 1, 1], true);
mesh(sphere, toon(0x53575b), mill, [0, 9.23, 0], [.1, .16, .1]);
// Mill door and small blue shutters face the viewer.
mesh(box, toon(0x536c6b), mill, [0, .94, 1.53], [.72, 1.5, .12], true);
mesh(box, toon(0x9eae97), mill, [0, .95, 1.61], [.51, 1.21, .055]);
for (const x of [-.15, 0, .15]) mesh(box, toon(0x6e8376), mill, [x, .94, 1.65], [.025, 1.21, .025]);
mesh(sphere, toon(0xd8b673), mill, [.19, .93, 1.69], [.045, .045, .035]);
millWindowMaterial = toon(0x95b5a2, { emissive: 0xffb754, emissiveIntensity: 0 });
millWindowLights = [];
for (const [x, y, z, ry] of [[0, 4.05, 1.38, 0], [-1.3, 5.4, 0, -Math.PI / 2], [0, 6.15, -1.18, Math.PI]]) {
  const win = new THREE.Group(); win.position.set(x, y, z); win.rotation.y = ry; mill.add(win);
  mesh(box, toon(0x484e5d), win, [0, 0, 0], [.49, .65, .1], true);
  mesh(box, millWindowMaterial, win, [0, 0, .065], [.31, .48, .035]);
  mesh(box, toon(0x6e7460), win, [0, 0, .09], [.025, .48, .025]);
  mesh(box, toon(0x6e7460), win, [0, -.04, .09], [.31, .025, .025]);
  const glow = new THREE.PointLight(0xffbf70, 0, 2.9, 2); glow.position.set(0,-.04,.35); win.add(glow); millWindowLights.push(glow);
  for (const dx of [-.34, .34]) mesh(box, toon(0x688b85), win, [dx, 0, .02], [.17, .66, .1], true);
  mesh(box, toon(0xc9bc94), win, [0, -.4, .02], [.78, .11, .26]);
}
for (let i = 0; i < 21; i++) {
  const angle = range(0, Math.PI * 2), y = range(.4, 7.1), radius = 1.57 - (y / 7.4) * .49;
  const brick = mesh(box, toon(i % 2 ? 0xc8bea2 : 0xd8ccad), mill, [Math.sin(angle) * (radius + .015), y, Math.cos(angle) * (radius + .015)], [range(.18, .36), .12, .05]);
  brick.rotation.y = angle;
}
rotor = new THREE.Group();
rotor.position.set(0, 6.43, 1.49);
rotor.rotation.z = .55;
mill.add(rotor);
mesh(new THREE.CylinderGeometry(.25, .25, .65, 12), toon(palette.wood), rotor, [0, 0, .07], [1, 1, 1], true).rotation.x = Math.PI / 2;
for (let i = 0; i < 4; i++) {
  const sail = new THREE.Group(); sail.rotation.z = i * Math.PI / 2; rotor.add(sail);
  mesh(box, toon(0x695e52), sail, [0, 2.1, .1], [.13, 4.65, .12], true);
  mesh(box, toon(0xf2e6bb), sail, [.44, 2.8, .09], [.72, 2.62, .065], true);
  for (const x of [.09, .81]) mesh(box, toon(0x8a7859), sail, [x, 2.8, .15], [.055, 2.72, .06]);
  for (let k = 0; k < 7; k++) mesh(box, toon(0x9f8d68), sail, [.45, 1.5 + k * .43, .16], [.8, .045, .07]);
}

// Tuscan cypresses, soft shrubs and hand-placed rocks.
trees = [];
for (const [x, z, scale] of [[8.7, -8.9, 1], [10.5, -7.7, .76], [6.9, -9.9, .81], [-10.2, -7.8, .68], [-9, -9.6, .84]]) {
  const tree = new THREE.Group(); tree.position.set(x, height(x, z), z); tree.scale.setScalar(scale * .72); island.add(tree);
  mesh(new THREE.CylinderGeometry(.13, .23, 1.8, 7), toon(0x7c6d53), tree, [0, .9, 0], [1, 1, 1], true);
  const crown = new THREE.Group(); crown.position.y = .8; tree.add(crown);
  mesh(ico, toon(0x526e54), crown, [0, 1.8, 0], [.87, 2.4, .81], true);
  mesh(ico, toon(0x64805b), crown, [-.18, 2.95, .05], [.56, 1.6, .56], true);
  trees.push({ crown, phase: rand() * 6 });
}
for (const [x, z, s] of [[-10.2, 4.5, 1.1], [10.5, -.2, .8], [-8.9, -1.9, .8], [6.2, -10.8, .65]]) {
  const group = new THREE.Group(); group.position.set(x, height(x, z), z); island.add(group);
  for (let j = 0; j < 4; j++) mesh(ico, toon([0x77895b, 0x657e55, 0x87975c][j % 3]), group, [range(-.5, .5), .3, range(-.4, .4)], [s * range(.6, 1), s * range(.35, .7), s * range(.5, .8)], true);
}
for (const [x, z, s] of [[11.3, 1, .7], [-9.3, 6.5, .65], [5.4, -3, .45], [-2.2, -9.7, .6]]) {
  const rock = mesh(ico, toon(0x9b9d83), island, [x, height(x, z) + .1, z], [s, s * .58, s * .7], true);
  rock.rotation.set(.1, rand() * 4, .2);
}
// Small fence frames the back edge without enclosing the flock.
const fencePoints = [[-11, -11], [-8, -11], [-5, -11], [-2, -11], [1, -11], [4, -11]];
for (let i = 0; i < fencePoints.length; i++) {
  const [x, z] = fencePoints[i], y = height(x, z);
  mesh(box, toon(0xa29470), island, [x, y + .6, z], [.14, 1.35, .14], true);
  if (i) {
    const [px, pz] = fencePoints[i - 1];
    for (const dy of [.45, .98]) beam(island, [px, height(px, pz) + dy, pz], [x, y + dy, z], .09, 0xb5a37c, false);
  }
}

// The mill has a modest working yard: sacks, a barrow and cut timber give the
// larger meadow a human scale without turning it into a village.
const millYard = new THREE.Group(); millYard.position.set(-7.15, height(-7.15, -4.15), -4.15); millYard.rotation.y = -.28; millYard.scale.setScalar(.78); island.add(millYard);
for (const [x, z, s] of [[-.38, .1, .34], [.08, -.12, .29], [.42, .18, .24]]) {
  mesh(sphere, toon(0xd2bd87), millYard, [x, s * .62, z], [s, s * .62, s], true);
}
mesh(box, toon(0x85684d), millYard, [.72, .22, .05], [.72, .24, .48], true);
for (const side of [-1, 1]) {
  const wheel = mesh(new THREE.CylinderGeometry(.23, .23, .075, 10), toon(0x4f4c48), millYard, [.72 + side * .22, .2, -.18], [1, 1, 1], true);
  wheel.rotation.x = Math.PI / 2;
}
for (let i = 0; i < 4; i++) mesh(new THREE.CylinderGeometry(.09, .11, .78, 8), toon(0x9b7652), millYard, [-.72 + i * .18, .17, -.48], [1, 1, 1], true).rotation.z = Math.PI / 2;

// The larger fold occupies the foreground hillside. Subdivide every rail so
// both rendering and collision use the same ground-following boundary.
const foldPosts = new Set();
const foldPostHeight=1.02*meadowFoldScale,foldPostY=.48*meadowFoldScale,foldPostWidth=.12*meadowFoldScale;
const foldRailLevels=[.32,.73].map(v=>v*meadowFoldScale),foldRailWidth=.065*meadowFoldScale;
for (const [a,b] of meadowFence.slice(0,-1)) {
  const count = Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/(1.5*meadowFoldScale));
  for(let i=0;i<=count;i++){
    const x=THREE.MathUtils.lerp(a[0],b[0],i/count),z=THREE.MathUtils.lerp(a[1],b[1],i/count),key=`${x.toFixed(3)},${z.toFixed(3)}`;
    if(!foldPosts.has(key)){mesh(box,toon(0xa28a61),island,[x,height(x,z)+foldPostY,z],[foldPostWidth,foldPostHeight,foldPostWidth],true);foldPosts.add(key);}
    if(i){const px=THREE.MathUtils.lerp(a[0],b[0],(i-1)/count),pz=THREE.MathUtils.lerp(a[1],b[1],(i-1)/count);
      for(const level of foldRailLevels)beam(island,[px,height(px,pz)+level,pz],[x,height(x,z)+level,z],foldRailWidth,0xb49b70,false);}
  }
}
// A gate leaf stands fully open along the outside, leaving the route unobstructed.
const gateX=meadowFold.minX,gateZ=meadowFold.gateZ-meadowFold.gateWidth/2;
const [gateA,gateB]=meadowGateLeaf;
for(const y of foldRailLevels)beam(island,[gateA[0],height(...gateA)+y,gateA[1]],[gateB[0],height(...gateB)+y,gateB[1]],.055*meadowFoldScale,0x9c8059,false);
beam(island,[gateA[0],height(...gateA)+.27*meadowFoldScale,gateA[1]],[gateB[0],height(...gateB)+.79*meadowFoldScale,gateB[1]],.045*meadowFoldScale,0x9c8059,false);
const troughX=4.183333,troughZ=8.708333;
const trough = new THREE.Group(); trough.position.set(troughX, height(troughX, troughZ) + .16*meadowFoldScale, troughZ); trough.rotation.y = -.15; trough.scale.setScalar(meadowFoldScale); island.add(trough);
mesh(box, toon(0x817665), trough, [0, .12, 0], [1.1, .3, .46], true);
mesh(box, toon(0x6f9fb0), trough, [0, .29, 0], [.78, .04, .2]);
for (const [x, z] of [[7.216667,2.941667], [7.65,2.875], [8.05,2.975]]) {
  const bale = mesh(new THREE.CylinderGeometry(.34, .34, .53, 10), toon(0xd9bd6f), island, [x, height(x, z) + .34*meadowFoldScale, z], [meadowFoldScale, meadowFoldScale, meadowFoldScale], true);
  bale.rotation.z = Math.PI / 2; bale.rotation.y = .3;
}
const lanternX=gateX-.08;
foldLantern = new THREE.PointLight(0xffc36e, 0, 4.35, 2); foldLantern.position.set(lanternX, height(gateX, gateZ) + .835, gateZ); island.add(foldLantern);
beam(island,[lanternX,height(gateX,gateZ),gateZ],foldLantern.position.toArray(),.043,0x806749,false);
mesh(new THREE.SphereGeometry(.1, 8, 6), toon(0xffd58c), island, foldLantern.position.toArray(), [meadowFoldScale, meadowFoldScale, meadowFoldScale], true);

// White clover and golden buttercups, sparse enough to read as accents.
const flowerGroup = new THREE.Group(); island.add(flowerGroup);
const flowerGeo = new THREE.IcosahedronGeometry(.065, 0);
const flowers = new THREE.InstancedMesh(flowerGeo, toon(0xfff3c9), 420);
const flowerColors = [new THREE.Color(0xfff0b7), new THREE.Color(0xe9d384), new THREE.Color(0xf4eed6)];
let flowerIndex = 0;
for (let i = 0; i < 420; i++) {
  const x = range(-12, 12), z = range(-12, 12);
  if (nearPath(x, z, 1) || Math.hypot(x + 5.3, z + 5) < 1.45 || rand()>meadowFoldGrass(x,z).density**2) continue;
  dummy.position.set(x, height(x, z) + range(.27, .55), z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(range(.7, 1.35)); dummy.updateMatrix();
  flowers.setMatrixAt(flowerIndex, dummy.matrix); flowers.setColorAt(flowerIndex, flowerColors[i % 3]); flowerIndex++;
}
flowers.count = flowerIndex; flowerGroup.add(flowers);

// Sheep are articulated, grounded to the hill surface, and have independent routines.
sheep = [];
const sheepSpots = meadowHomes;
const woolMaterial = toon(0xf1ead3);
const faceMaterial = toon(0x4d5154);
const hoofMaterial = toon(0x3f4350);
pickables = [];
function createSheep(index, x, z) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); island.add(root);
  const woolBits = [];
  for (let i = 0; i < 19; i++) {
    const geometry = sphere.clone();
    const az = i * 2.39996, h = 1 - 2 * (i + .5) / 19, r = Math.sqrt(1 - h * h);
    geometry.scale(.26 + rand() * .07, .27 + rand() * .07, .29 + rand() * .04);
    geometry.translate(Math.cos(az) * r * .37, .94 + h * .27, Math.sin(az) * r * .53);
    woolBits.push(geometry);
  }
  const core = sphere.clone(); core.scale(.48, .43, .67); core.translate(0, .94, 0); woolBits.push(core);
  const wool = mesh(mergeGeometries(woolBits), woolMaterial, body, [0, 0, 0], [1, 1, 1], true);
  woolBits.forEach(g => g.dispose());
  wool.userData.sheepIndex = index; pickables.push(wool);
  const legs = [];
  for (const dx of [-.28, .28]) for (const dz of [-.4, .4]) {
    const leg = new THREE.Group(); leg.position.set(dx, .65, dz); body.add(leg);
    mesh(new THREE.CylinderGeometry(.065, .055, .5, 7), faceMaterial, leg, [0, -.24, 0]);
    mesh(box, hoofMaterial, leg, [0, -.49, .025], [.14, .13, .19], true); legs.push(leg);
  }
  const head = new THREE.Group(); head.position.set(0, 1.12, .55); body.add(head);
  mesh(sphere, faceMaterial, head, [0, -.05, .2], [.24, .31, .31], true);
  mesh(sphere, woolMaterial, head, [0, .18, .04], [.29, .19, .23], true);
  for (const side of [-1, 1]) {
    const ear = mesh(sphere, faceMaterial, head, [side * .31, .03, .1], [.18, .075, .105], true); ear.rotation.z = side * -.25;
    mesh(sphere, toon(0xeee9cc), head, [side * .199, .028, .366], [.047, .055, .029]);
    mesh(sphere, toon(0x2f3842), head, [side * .205, .028, .387], [.021, .03, .015]);
  }
  mesh(sphere, woolMaterial, body, [0, 1.05, -.69], [.13, .14, .17], true);
  const scale = (index === 3 || index === 9 ? .56 : range(.64, .78)) * meadowSheepScale;
  root.scale.setScalar(scale);
  const angle = range(0, Math.PI * 2);
  root.rotation.y = angle;
  const data = { root, body, head, legs, x, z, homeX: x, homeZ: z, angle, targetAngle: angle, phase: range(0, 30), mode: 'graze', nextChange: range(3, 9), alertUntil: 0, index, scale };
  root.position.set(x, height(x, z) + .06, z);
  sheep.push(data);
}
sheepSpots.forEach(([x, z], i) => createSheep(i, x, z));
flock = createMeadowFlock(sheep,rand);
  meadowModel={root:island,tick(){},light(night){collection.meadowNight=night;}};
  return meadowModel;
}

function configureGrassMaterial(){
grassMaterial.onBeforeCompile = shader => {
  Object.assign(shader.uniforms, windUniforms);
  shader.vertexShader = `uniform float uTime; uniform float uWind; varying float vTip; varying float vGust;\n${shader.vertexShader}`;
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vec3 root = instanceMatrix[3].xyz;
    float broad = sin(root.x * 0.36 + root.z * 0.25 - uTime * (0.9 + uWind * 1.2));
    float ripple = sin(root.x * 1.25 - root.z * 0.9 - uTime * 2.7);
    float gust = (0.60 + broad * 0.34 + ripple * 0.12) * uWind;
    float tip = position.y / 0.83;
    vec2 localDirection = vec2(instanceMatrix[0].x + instanceMatrix[0].z * 0.45, instanceMatrix[2].x + instanceMatrix[2].z * 0.45);
    localDirection = normalize(localDirection);
    float bend = gust * 1.15 + sin(uTime * 2.3 + root.x * 3.0) * 0.045 * uWind;
    transformed.x += tip * tip * bend * localDirection.x;
    transformed.z += tip * tip * bend * localDirection.y;
    transformed.y -= tip * tip * gust * 0.20;
    vTip = tip; vGust = broad * uWind;
  `);
  shader.fragmentShader = `varying float vTip; varying float vGust;\n${shader.fragmentShader}`;
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb *= mix(0.72, 1.12, vTip) + vGust * 0.13;
  `);
};
}
// The single-scene pages keep their original immediate meadow construction.
if(!document.querySelector('.scene-nav')){buildMeadow();island.visible=true;}

// Loose seeds drift with the breeze.
const seedPositions = new Float32Array(65 * 3);
for (let i = 0; i < 65; i++) { seedPositions[i * 3] = range(-15, 15); seedPositions[i * 3 + 1] = range(1.5, 9); seedPositions[i * 3 + 2] = range(-14, 14); }
const seedGeometry = new THREE.BufferGeometry(); seedGeometry.setAttribute('position', new THREE.BufferAttribute(seedPositions, 3));
const driftingSeeds = new THREE.Points(seedGeometry, new THREE.PointsMaterial({ color: 0xfff8cc, size: .065, transparent: true, opacity: .72, depthWrite: false }));
scene.add(driftingSeeds);

// A very light contact shadow anchors the floating, cutaway landscape.
const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 128;
const ctx = shadowCanvas.getContext('2d');
const shadowGradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
shadowGradient.addColorStop(0, 'rgba(48,75,54,0.22)'); shadowGradient.addColorStop(.55, 'rgba(48,75,54,0.11)'); shadowGradient.addColorStop(1, 'rgba(48,75,54,0)');
ctx.fillStyle = shadowGradient; ctx.fillRect(0, 0, 128, 128);
const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
const groundShadow = new THREE.Mesh(new THREE.PlaneGeometry(43, 39), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }));
groundShadow.rotation.x = -Math.PI / 2; groundShadow.position.set(.8, -4.3, .5); scene.add(groundShadow);

let wind = .38, paused = false, sunset = false, elapsed = 0, selected = null, selectionUntil = 0;
const windSlider = document.querySelector('#wind');
function windName(value) { return value < .02 ? '无风' : value < .3 ? '轻风' : value < .62 ? '微风' : value < .86 ? '和风' : '强风'; }
function weather() { document.querySelector('#weather-label').textContent = `${sunset ? '落日' : '晴日'} · ${windName(wind)}`; }
windSlider.addEventListener('input', () => { wind = Number(windSlider.value) / 100; windUniforms.uWind.value = wind; document.querySelector('#wind-value').value = windName(wind); weather(); });
document.querySelector('#pause').addEventListener('click', () => {
  paused = !paused;
  document.querySelector('#pause-icon').textContent = paused ? '▷' : 'Ⅱ';
  document.querySelector('#pause-text').textContent = paused ? '继续' : '暂停';
  document.querySelector('#pause').setAttribute('aria-label', paused ? '继续动画' : '暂停动画');
  document.querySelector('#pause').setAttribute('aria-pressed', String(paused));
  status.textContent = paused ? '场景动画已暂停，仍可以旋转视角' : '场景动画已继续';
});
document.querySelector('#reset').addEventListener('click', () => { if(collection.resetView)collection.resetView();else controls.reset(); selected = null; document.querySelector('#sheep-label').hidden = true; });
document.querySelector('#day-toggle').addEventListener('click', () => {
  sunset = !sunset;
  document.querySelector('#day-icon').textContent = sunset ? '◒' : '☀';
  document.querySelector('#day-text').textContent = sunset ? '落日' : '晴日';
  document.querySelector('#day-toggle').setAttribute('aria-label', sunset ? '切换为晴日' : '切换为落日');
  document.querySelector('#world').style.background = sunset ? 'radial-gradient(ellipse at 64% 40%,#ffecd0 0%,#eadcc8 48%,#cbd3ca 100%)' : '';
  weather();
});

const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
let pointerDown = { x: 0, y: 0 };
const pickPointers=new Set();
let multiplePointers=false;
renderer.domElement.addEventListener('pointerdown', event => {
  if(!pickPointers.size){multiplePointers=false;pointerDown={x:event.clientX,y:event.clientY};}
  pickPointers.add(event.pointerId);
  if(pickPointers.size>1)multiplePointers=true;
});
renderer.domElement.addEventListener('pointercancel',event=>{pickPointers.delete(event.pointerId);multiplePointers=true;});
renderer.domElement.addEventListener('pointerup', event => {
  pickPointers.delete(event.pointerId);
  // A pinch / pan must not also select a sheep when either finger is released.
  if(multiplePointers||event.button!==0)return;
  if (!island.visible) return;
  if (Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 7) return;
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(pickables, false)[0];
  if (hit) {
    selected = sheep[hit.object.userData.sheepIndex];
    selected.alertUntil = elapsed + 4; selected.mode = 'look';
    selected.targetAngle = Math.atan2(camera.position.x - selected.x, camera.position.z - selected.z);
    selectionUntil = performance.now() + 7000;
    document.querySelector('#sheep-name').textContent = sheepNames[selected.index];
    document.querySelector('#sheep-state').textContent = '咩～ 你也来吹风吗？';
    document.querySelector('#sheep-label').hidden = false;
    status.textContent = `你遇到了${sheepNames[selected.index]}，它抬头向你打招呼`;
  } else { selected = null; document.querySelector('#sheep-label').hidden = true; }
});

function resize() {
  const width = host.clientWidth, h = host.clientHeight, aspect = width / h;
  const viewHeight = width < 760 ? Math.max(48, 38 / aspect) : 39.5;
  const shift = width < 760 ? 0 : viewHeight * aspect * .115;
  camera.left = -viewHeight * aspect / 2 - shift; camera.right = viewHeight * aspect / 2 - shift;
  const verticalShift = width < 760 ? 3 : 0;
  camera.top = viewHeight / 2 + verticalShift; camera.bottom = -viewHeight / 2 + verticalShift;
  camera.updateProjectionMatrix(); renderer.setSize(width, h);
}
new ResizeObserver(resize).observe(host);
resize();

const targetSunColor = new THREE.Color(), targetSkyColor = new THREE.Color();
const projected = new THREE.Vector3();
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.max(0,Math.min((now - last) / 1000, .045)); last = now;
  if (!paused && island.visible && flock) {
    elapsed += dt;
    windUniforms.uTime.value = elapsed;
    rotor.rotation.z -= dt * wind * .95;
    for (const { crown, phase } of trees) crown.rotation.z = Math.sin(elapsed * 1.5 + phase) * .018 * wind;
    const meadowNight = collection.meadowNight ?? (sunset ? .45 : 0);
    flock.tick(dt,meadowNight>.42);
    for (const s of sheep) {
      s.root.position.set(s.x, height(s.x, s.z) + .06, s.z); s.root.rotation.y = s.angle;
      const forwardHeight = height(s.x + Math.sin(s.angle) * .5, s.z + Math.cos(s.angle) * .5);
      const backwardHeight = height(s.x - Math.sin(s.angle) * .5, s.z - Math.cos(s.angle) * .5);
      s.body.rotation.x = -(forwardHeight - backwardHeight) * .65;
      const walking = s.moving;
      s.body.position.y = walking ? Math.abs(Math.sin(s.gaitPhase)) * .045 : Math.sin(elapsed * 1.7 + s.phase) * .012;
      const settled = s.mode === 'settle';
      s.head.rotation.x = THREE.MathUtils.damp(s.head.rotation.x, s.mode === 'graze' ? 1.13 + Math.sin(elapsed * 3 + s.phase) * .08 : settled ? .72 + Math.sin(elapsed * 2 + s.phase) * .05 : -.08, 4, dt);
      s.head.position.y = THREE.MathUtils.damp(s.head.position.y, s.mode === 'graze' ? .77 : settled ? .88 : 1.12, 4, dt);
      s.legs.forEach((leg, i) => { leg.rotation.x = walking ? Math.sin(s.gaitPhase + (i === 0 || i === 3 ? 0 : Math.PI)) * .31 : Math.sin(elapsed + s.phase + i) * .015; });
    }
    for (let i = 0; i < 65; i++) {
      seedPositions[i * 3] += dt * wind * .7; seedPositions[i * 3 + 2] += dt * wind * .28;
      if (seedPositions[i * 3] > 15) seedPositions[i * 3] = -15;
      if (seedPositions[i * 3 + 2] > 15) seedPositions[i * 3 + 2] = -15;
    }
    seedGeometry.attributes.position.needsUpdate = true;
  }
  if (!collection.lighting) {
  targetSunColor.set(sunset ? 0xffbc7b : 0xfff0c7); targetSkyColor.set(sunset ? 0xffdbb6 : 0xf9f4d8);
  sun.color.lerp(targetSunColor, dt * 2); hemi.color.lerp(targetSkyColor, dt * 2);
  sun.position.lerp(new THREE.Vector3(sunset ? -25 : -17, sunset ? 12 : 30, 12), dt * 2);
  sun.intensity = THREE.MathUtils.damp(sun.intensity, sunset ? 1.8 : 2.15, 2, dt);
  }
  collection.update?.(dt, { paused, wind });
  const nightLight=island.visible?(collection.meadowNight??(sunset?.45:0)):0;
  if(foldLantern){
  foldLantern.intensity=nightLight*1.45;
  millWindowMaterial.color.set(0x95b5a2).lerp(new THREE.Color(0xffd495),nightLight);
  millWindowMaterial.emissiveIntensity=nightLight*1.6;
  millWindowLights.forEach(light=>{light.intensity=nightLight*1.35;});
  }
  controls.update();
  if (selected) {
    projected.copy(selected.root.position); projected.y += 1.9 * selected.scale; projected.project(camera);
    const label = document.querySelector('#sheep-label');
    label.style.left = `${(projected.x * .5 + .5) * host.clientWidth}px`;
    label.style.top = `${(-projected.y * .5 + .5) * host.clientHeight}px`;
    if (now > selectionUntil) { selected = null; label.hidden = true; }
  }
  inkDetailPass.render(scene, camera);
}
requestAnimationFrame(frame);
export const createWarmup=config=>createSceneWarmup({renderer,sun,hemi,inkDetailPass,config});
// Collection startup owns its loader until the requested scene has rendered.
// Keep the original standalone meadow pages' existing fade-out behaviour.
if(!document.querySelector('.scene-nav')){
  document.querySelector('#loading').classList.add('done');
  setTimeout(() => document.querySelector('#loading').remove(), 800);
}
// Read-only scene statistics are useful when checking the running prototype.
window.__meadow = { get state() { return { wind, paused, sunset, elapsed, sheep: sheep.length, grassBlades: grass?.count ?? 0, draws: renderer.info.render.calls, triangles: renderer.info.render.triangles, selected: selected?.index ?? null }; }, sheepPositions: () => sheep.map(s => { const p = s.root.position.clone(); p.y += .9; p.project(camera); return { name: sheepNames[s.index], x: (p.x * .5 + .5) * host.clientWidth, y: (-p.y * .5 + .5) * host.clientHeight, mode: s.mode }; }) };
export { scene, renderer, camera, controls, sun, hemi, island, mesh, toon, beam, box, sphere, ico, grassMaterial, windUniforms, gradient };
