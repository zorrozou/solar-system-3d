// 主循环 animate()
// 每帧推进：模拟时间 → 太阳/行星位置和自转 → 月球 → 小行星带 → 飞行/跟踪 → 标签和 LOD → 渲染

import * as THREE from 'three';
import { followCamera, syncSolarFraming } from './tracking.js';
import { setMinorDetail } from './minor-worlds.js';
import { setSatelliteDetail } from './satellites.js';
import { detailLevel } from './textures.js';
import { STATE } from './state.js';
import { updateSimulation, updateTimeDisplay } from './time.js';

const v = new THREE.Vector3();
let lastPose = NaN;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const startTime = new Date(2000, 0, 1).getTime();
const endTime = new Date(2101, 0, 1).getTime() - 1;

// Labels share one overlay. Keep the projected X coordinate and move crowded
// labels vertically, with a leader back to the original projected position.
function placeLabel(label, x, y, occupied) {
    const halfWidth = 7 * label.textContent.length + 7;
    if (x < halfWidth || x + halfWidth > innerWidth) return false;
    for (const offset of [0, -24, 24, -48, 48, -72, 72, -96, 96]) {
        const bottom = y + offset;
        if (bottom < 23 || bottom > innerHeight) continue;
        if (
            occupied.some(
                (box) => Math.abs(box.x - x) < box.halfWidth + halfWidth && Math.abs(box.bottom - bottom) < 24
            )
        )
            continue;
        occupied.push({ x, halfWidth, bottom });
        label.style.left = x + 'px';
        label.style.top = bottom + 'px';
        label.style.setProperty(
            '--leader-height',
            Math.max(0, Math.abs(offset) - (offset > 0 ? 22 : 0)) + 'px'
        );
        label.classList.toggle('below-anchor', offset > 0);
        return true;
    }
    return false;
}

// Compare silhouettes in the occluder's local frame. The flattened, tilted
// gas giants become spheres there. Enclosing the target conservatively keeps
// its label visible until its entire disk has slipped behind the limb.
const blockerCache = new WeakMap();
const blockers = [];
const localTarget = new THREE.Vector3();
const towardTarget = new THREE.Vector3();
const worldScale = new THREE.Vector3();

function addBlocker(mesh, pivot) {
    if (!pivot.visible || !mesh.visible) return;
    let entry = blockerCache.get(mesh);
    if (!entry) {
        entry = {pivot, inverse: new THREE.Matrix4(), eye: new THREE.Vector3()};
        blockerCache.set(mesh, entry);
    }
    mesh.updateWorldMatrix(true, false);
    worldScale.setFromMatrixScale(mesh.matrixWorld);
    entry.inverse.copy(mesh.matrixWorld).invert();
    entry.eye.copy(STATE.camera.position).applyMatrix4(entry.inverse);
    entry.radius = mesh.geometry.parameters.radius;
    entry.minScale = Math.min(worldScale.x, worldScale.y, worldScale.z);
    entry.eyeDistance = entry.eye.length();
    if (entry.eyeDistance > entry.radius) blockers.push(entry);
}

function hiddenBehindBody(pivot, radius) {
    for (const blocker of blockers) {
        if (blocker.pivot === pivot) continue;
        localTarget.copy(pivot.position).applyMatrix4(blocker.inverse);
        towardTarget.subVectors(localTarget, blocker.eye);
        const distance = towardTarget.length();
        if (distance <= blocker.eyeDistance) continue;
        const bound = radius / blocker.minScale;
        if (localTarget.lengthSq() <= (bound + blocker.radius) ** 2) continue;
        const disk = bound / distance, limb = blocker.radius / blocker.eyeDistance;
        if (disk >= limb) continue;
        const alignment = -blocker.eye.dot(towardTarget) / (blocker.eyeDistance * distance);
        // cos(separation) >= cos(angularRadiusOfBlocker - angularRadiusOfTarget).
        if (alignment > disk * limb + Math.sqrt((1 - disk * disk) * (1 - limb * limb))) return true;
    }
    return false;
}

export function animate() {
    requestAnimationFrame(animate);

    // ---- 真实时间流逝 ----
    const realNow = performance.now();
    let realElapsed = realNow - STATE.lastRealTime;
    // delta cap：防止切标签页回来时模拟时间跳变
    if (realElapsed > 2000) realElapsed = 2000;
    STATE.lastRealTime = realNow;

    // ---- 推进模拟时间 ----
    if (STATE.ready && !STATE.paused) {
        STATE.simTime += realElapsed * STATE.speedMultiplier * STATE.timeDirection;
        if (STATE.simTime >= endTime || STATE.simTime <= startTime) {
            STATE.simTime = THREE.MathUtils.clamp(STATE.simTime,startTime,endTime);
            STATE.paused = true;
            document.getElementById('pause-btn').textContent = '▶ 继续';
        }
        updateTimeDisplay();
    }

    if (
        STATE.simTime !== lastPose &&
        (!Number.isFinite(lastPose) || STATE.paused || Math.abs(STATE.simTime - lastPose) >= 100)
    ) {
        updateSimulation(STATE.simTime);
        lastPose = STATE.simTime;
    }

    followCamera(realElapsed);
    // Gentle illustrative flow at normal speed. The spin itself is always
    // astronomical. Freeze plasma on pause and avoid fast flicker on time lapse.
    const sun = STATE.sunMesh;
    const nearby = sun.visible && STATE.camera.position.distanceTo(sun.position) < 31 * sun.geometry.parameters.radius;
    sun.prominences.visible = nearby;
    if (nearby && STATE.ready && !STATE.paused && !reducedMotion.matches) {
        const pulse = sun.material.uniforms.pulse;
        pulse.value = (pulse.value + Math.min(realElapsed, 100)*.00046*STATE.timeDirection) % (2*Math.PI);
    }
    STATE.controls.update();
    syncSolarFraming();
    STATE.camera.updateMatrixWorld();
    if (STATE.frameCount % 3 === 0) {
        const occupied = [];
        const focus = STATE.trackTarget;
        const system = focus?.userData.parent || focus?.userData.name;
        const local = !focus && STATE.regionAnchor && STATE.regionAnchor !== STATE.sunMesh;
        blockers.length = 0;
        if (STATE.layers.labels) {
            if (STATE.sunMesh) addBlocker(STATE.sunMesh, STATE.sunMesh);
            for (const p of STATE.planets) addBlocker(p.mesh, p.pivot);
            if (STATE.moon) addBlocker(STATE.moon.mesh, STATE.moon.pivot);
            for (const p of STATE.satellites) addBlocker(p.mesh, p.pivot);
        }
        function labelAt(label, pivot, radius, height, surface, inRegion = true) {
            v.copy(pivot.position);
            v.y += height;
            v.project(STATE.camera);
            const visible = Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && Math.abs(v.z) <= 1;
            const related = pivot !== focus && (pivot.userData.name === system || pivot.userData.parent === system);
            label.hidden = !STATE.layers.labels || !pivot.visible || !visible ||
                !(focus ? related : inRegion) || hiddenBehindBody(pivot, radius) ||
                !placeLabel(label, ((v.x + 1) * innerWidth) / 2, ((1 - v.y) * innerHeight) / 2, occupied);
            if (surface) {
                const dist = STATE.camera.position.distanceTo(pivot.position);
                const threshold = Math.max(4, height * (surface.near ? 18 : 14));
                detailLevel(surface, (visible || focus === pivot) && dist < threshold);
            }
        }
        for (const p of STATE.satellites) {
            labelAt(p.label, p.pivot, p.radius, p.radius + .09, null, p.data.parent === STATE.regionAnchor?.userData.name);
            const distance = STATE.camera.position.distanceTo(p.pivot.position);
            setSatelliteDetail(p, p.pivot.visible && distance < p.radius * (p.near ? 26 : 21));
        }
        for (const p of STATE.planets) {
            const radius = p.mesh.geometry.parameters.radius;
            labelAt(p.label, p.pivot, radius, radius + .35, p.surface, !local || STATE.regionAnchor === p.pivot);
        }
        if (STATE.sunLabel) labelAt(STATE.sunLabel, STATE.sunMesh, 5, 6, null, !local);
        if (STATE.moon) labelAt(STATE.moon.label, STATE.moon.pivot, STATE.moon.mesh.geometry.parameters.radius, .5, STATE.moon.surface, !local || STATE.region === 'earth');
        for (const p of STATE.minorWorlds) {
            labelAt(p.label, p.pivot, p.radius, p.radius + .15, null, !local);
            const near = focus === p.pivot && !STATE.isFlying &&
                STATE.camera.position.distanceTo(p.pivot.position) < p.radius * 26;
            setMinorDetail(p, near);
        }
    }
    STATE.renderer.render(STATE.scene, STATE.camera);
    STATE.frameCount++;
}
