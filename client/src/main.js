import * as THREE from "three";
import { io } from "socket.io-client";
import gameData from "./data/gameData.json";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "";
const socket = SERVER_URL ? io(SERVER_URL, { autoConnect: true }) : null;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f172a);

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 250);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// Three-Point Lighting + PCF Shadow
const key = new THREE.DirectionalLight(0xfff4e6, 2.2);
key.position.set(12, 20, 10);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
scene.add(key);

const fill = new THREE.DirectionalLight(0x93c5fd, 0.75);
fill.position.set(-14, 8, -6);
scene.add(fill);

const rim = new THREE.DirectionalLight(0xf472b6, 1.35);
rim.position.set(-4, 10, -18);
scene.add(rim);

scene.add(new THREE.AmbientLight(0x334155, 0.55));

// Arena
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(140, 140),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Karakter Player
const playerMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 });
const player = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.9, 6, 12), playerMat);
player.position.y = 1.1;
player.castShadow = true;
scene.add(player);

// Monster
const monsters = [
  { id: "mob_1", hp: 120, maxHp: 120, alive: true, x: 14, z: -12 },
  { id: "mob_2", hp: 220, maxHp: 220, alive: true, x: 22, z: -18 }
];
const monsterMeshes = new Map();
for (const m of monsters) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 })
  );
  mesh.position.set(m.x, 1.1, m.z);
  mesh.castShadow = true;
  scene.add(mesh);
  monsterMeshes.set(m.id, mesh);
}

let level = 1, exp = 0, kills = 0, currentRole = "vanguard";

const hud = document.createElement("div");
hud.style.cssText =
  "position:fixed;top:10px;left:10px;z-index:30;background:rgba(15,23,42,.85);border:1px solid #475569;padding:10px 12px;border-radius:10px;font-size:12px;display:flex;flex-direction:column;gap:6px;max-width:92vw;";
hud.innerHTML = `
  <div id="statusLine">Mode: ${socket ? "Online" : "Offline/Solo"} | Lv.1 Vanguard | Kill: 0</div>
  <div style="display:flex;gap:6px;flex-wrap:wrap;">
    <select id="roleSel" style="background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:3px 6px;">
      <option value="vanguard">Vanguard</option>
      <option value="arcanist">Arcanist</option>
      <option value="strider">Strider</option>
    </select>
    <select id="armSel" style="background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:3px 6px;">
      <option value="#38bdf8">Traveler Tunic</option>
      <option value="#7c3aed">Eclipse Coat</option>
    </select>
    <label style="display:flex;align-items:center;gap:3px;"><input type="checkbox" id="wireChk" /> Wire</label>
  </div>
`;
document.body.appendChild(hud);

const statusLine = document.getElementById("statusLine");
const roleSel = document.getElementById("roleSel");
const armSel = document.getElementById("armSel");
const wireChk = document.getElementById("wireChk");

function refreshHud() {
  statusLine.textContent = `Mode: ${socket ? "Online" : "Offline/Solo"} | Lv.${level} ${gameData.roles[currentRole].name} | EXP:${exp} | Kill:${kills}`;
}
roleSel.addEventListener("change", () => { currentRole = roleSel.value; refreshHud(); });
armSel.addEventListener("change", () => { playerMat.color.set(armSel.value); });
wireChk.addEventListener("change", () => {
  const w = wireChk.checked;
  playerMat.wireframe = w;
  ground.material.wireframe = w;
  monsterMeshes.forEach((mesh) => { mesh.material.wireframe = w; });
});

// Kontrol HP (Joystick) & PC (WASD)
const keys = new Set();
window.addEventListener("keydown", (e) => keys.add(e.code));
window.addEventListener("keyup", (e) => keys.delete(e.code));

let joy = { x: 0, y: 0 };
const base = document.createElement("div");
base.style.cssText =
  "position:fixed;left:20px;bottom:20px;width:104px;height:104px;border-radius:50%;background:rgba(15,23,42,.55);border:1px solid #64748b;touch-action:none;z-index:20;";
document.body.appendChild(base);
base.addEventListener("touchmove", (e) => {
  const t = e.touches[0], r = base.getBoundingClientRect();
  joy.x = Math.max(-1, Math.min(1, (t.clientX - (r.left + 52)) / 38));
  joy.y = Math.max(-1, Math.min(1, (t.clientY - (r.top + 52)) / 38));
});
base.addEventListener("touchend", () => { joy = { x: 0, y: 0 }; });

function hitMonsterOffline(m) {
  if (!m.alive) return;
  m.hp = Math.max(0, m.hp - gameData.roles[currentRole].atk);
  if (m.hp === 0) {
    m.alive = false;
    const mesh = monsterMeshes.get(m.id);
    if (mesh) mesh.visible = false;
    kills += 1;
    exp += 50;
    if (exp >= level * 100) { exp -= level * 100; level += 1; }
    refreshHud();
    setTimeout(() => { m.hp = m.maxHp; m.alive = true; if (mesh) mesh.visible = true; }, 6000);
  }
}

const atk = document.createElement("button");
atk.textContent = "ATK";
atk.style.cssText =
  "position:fixed;right:24px;bottom:32px;width:72px;height:72px;border-radius:50%;background:#ef4444;color:#fff;border:none;font-weight:700;z-index:20;";
atk.onclick = () => {
  for (const m of monsters) {
    const mesh = monsterMeshes.get(m.id);
    if (m.alive && mesh && player.position.distanceTo(mesh.position) < 6) {
      if (socket && socket.connected) socket.emit("combat:hitMonster", { monsterId: m.id, damage: gameData.roles[currentRole].atk });
      else hitMonsterOffline(m);
    }
  }
};
document.body.appendChild(atk);

if (socket) {
  socket.on("monster:update", (m) => {
    const mesh = monsterMeshes.get(m.id);
    if (mesh) mesh.visible = m.alive;
  });
}

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = clock.getDelta();
  let mx = joy.x, mz = joy.y;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) mz -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) mz += 1;

  const mag = Math.hypot(mx, mz);
  if (mag > 0.05) {
    const nx = mag > 1 ? mx / mag : mx;
    const nz = mag > 1 ? mz / mag : mz;
    player.position.x += nx * 8 * dt;
    player.position.z += nz * 8 * dt;
    player.rotation.y = Math.atan2(nx, nz);
    if (socket && socket.connected) {
      socket.emit("player:move", { x: player.position.x, y: 0, z: player.position.z, rotY: player.rotation.y, anim: "run" });
    }
  }

  camera.position.lerp(new THREE.Vector3(player.position.x, 7.5, player.position.z + 11), 0.1);
  camera.lookAt(player.position.x, 1.4, player.position.z);
  renderer.render(scene, camera);
}
loop();

window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
