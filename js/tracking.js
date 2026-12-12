import * as THREE from 'three';
import { STATE } from './state.js';
import { category, observation, regions, observingExamples, solarViews } from './navigation.js';
import { updateMainBelt } from './main-belt.js';
import { setSatelliteOrbits } from './satellites.js';

const targets = new Map();
const pickOwners = new Map();
const byId = (id) => document.getElementById(id);
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const previousCenter = new THREE.Vector3();
const delta = new THREE.Vector3();
const destination = new THREE.Vector3();
let captionKey = '';
const englishParent = { Earth: '地球', Jupiter: '木星', Saturn: '土星', Neptune: '海王星' };
const primarySource = (name) =>
    name === 'Moon'
        ? 'https://science.nasa.gov/moon/'
        : 'https://science.nasa.gov/' +
          (name === 'Sun' ? 'sun' : name === 'Pluto' ? 'dwarf-planets/pluto' : name.toLowerCase()) +
          '/';

export function registerTarget(pivot, radius, data, orbit = null, mesh = pivot, surface = null) {
    pivot.userData = data;
    const kind = data.kind || ({ Sun: 'star', Moon: 'moon', Pluto: 'dwarf' }[data.name] ?? 'planet');
    data.kind = kind;
    const option = new Option(data.name_cn, data.name);
    option.dataset.kind = kind;
    byId('body-picker').add(option);
    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'planet-label';
    label.textContent = data.name_cn;
    label.tabIndex = -1;
    label.addEventListener('click', () => selectBody(data.name));
    byId('canvas-container').appendChild(label);
    const entry = { pivot, mesh, radius, data, orbit, label, surface };
    targets.set(data.name, entry);
    pickOwners.set(mesh, entry);
    for (const child of pivot.children) {
        if (child.geometry?.type === 'RingGeometry') pickOwners.set(child, entry);
    }
    return label;
}

function announce(view) {
    window.dispatchEvent(new CustomEvent('atlas:view', { detail: view }));
}

function frame(center, offset, minimum, instant) {
    STATE.controls.minDistance = minimum;
    STATE.camera.near = Math.max(0.008, Math.min(2, minimum * 0.08));
    STATE.camera.updateProjectionMatrix();
    STATE.trackOffset = offset;
    previousCenter.copy(center);
    STATE.flyStart = { cam: STATE.camera.position.clone(), target: STATE.controls.target.clone() };
    STATE.flyProgress = 0;
    STATE.isFlying = !instant && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!STATE.isFlying) {
        STATE.camera.position.copy(center).add(offset);
        STATE.controls.target.copy(center);
        STATE.controls.update();
    }
}

export function followCamera(elapsed) {
    const anchor = STATE.trackTarget || STATE.regionAnchor;
    if (!anchor) return;
    const center = anchor.position;
    if (STATE.observeFromParent && !STATE.isDragging) {
        const parent = targets.get(anchor.userData.parent);
        if (parent) {
            const length = STATE.camera.position.distanceTo(STATE.controls.target);
            destination.subVectors(parent.pivot.position, center).setLength(length);
            STATE.controls.target.copy(center);
            STATE.camera.position.copy(center).add(destination);
            previousCenter.copy(center);
            return;
        }
    }
    if (STATE.isFlying) {
        STATE.flyProgress = Math.min(1, STATE.flyProgress + elapsed / 780);
        const t = STATE.flyProgress;
        const ease = t * t * (3 - 2 * t);
        destination.copy(center).add(STATE.trackOffset);
        STATE.camera.position.lerpVectors(STATE.flyStart.cam, destination, ease);
        STATE.controls.target.lerpVectors(STATE.flyStart.target, center, ease);
        STATE.isFlying = t < 1;
    } else {
        // Carry the previous view with its moving origin, including while the user is dragging.
        delta.subVectors(center, previousCenter);
        STATE.camera.position.add(delta);
        STATE.controls.target.add(delta);
    }
    previousCenter.copy(center);
}

function parentSystem() {
    if (STATE.trackTarget) {
        const body = STATE.trackTarget.userData;
        return body.parent || body.name;
    }
    return regions[STATE.region]?.parent;
}

// Prevent compressed-orbit planets from being mistaken for transits
// in the solar instrument. Allow the rest of the system back on zoom-out.
let solarCloseUp = false;
export function syncSolarFraming() {
    const inFrame = STATE.trackTarget === STATE.sunMesh
        && STATE.camera.position.distanceTo(STATE.sunMesh.position) < STATE.sunMesh.geometry.parameters.radius * 10;
    if (inFrame !== solarCloseUp) {
        solarCloseUp = inFrame;
        applyLayers();
    }
}

export function applyLayers() {
    const parent = parentSystem();
    const viewingSun = STATE.trackTarget === STATE.sunMesh;
    byId('solar-lenses').hidden = !viewingSun;
    const lens = viewingSun ? STATE.solarLens : 'disk';
    STATE.sunMesh.material.uniforms.lens.value = {disk: 0, euv: 1, corona: 2}[lens];
    for (const button of document.querySelectorAll('[data-lens]')) {
        button.setAttribute('aria-pressed', String(button.dataset.lens === lens));
    }
    for (const sat of STATE.satellites) sat.pivot.visible = sat.data.parent === parent;
    if (STATE.moon) STATE.moon.orbit.visible = STATE.layers.orbits && parent === 'Earth';
    setSatelliteOrbits(STATE.satellites, STATE.layers.orbits ? parent || null : null);
    const local = !STATE.trackTarget && Boolean(regions[STATE.region]?.parent);
    const isolate = viewingSun && solarCloseUp;
    const showOrbit = STATE.layers.orbits && !local && !isolate;
    // Only the parent and its satellites belong on a planet-centred diagram.
    for (const body of [...STATE.planets, ...STATE.minorWorlds])
        body.pivot.visible = !isolate && (!local || body.data.name === parent);
    if (STATE.moon) STATE.moon.pivot.visible = !isolate && (!local || parent === 'Earth');
    STATE.sunMesh.visible = !local;
    for (const entry of targets.values()) {
        if (!entry.orbit || entry.data.kind === 'moon') continue;
        const focus = STATE.trackTarget === entry.pivot;
        entry.orbit.visible = showOrbit;
        entry.orbit.material.color.set(focus ? 0xb1b99f : 0x586c76);
        entry.orbit.material.opacity = STATE.trackTarget ? (focus ? 0.32 : 0.08) : 0.46;
    }
    if (STATE.asteroidBelt) {
        const show = STATE.layers.belt && !STATE.trackTarget && !local;
        if (show && !STATE.asteroidBelt.visible) updateMainBelt(STATE.asteroidBelt, STATE.simTime);
        STATE.asteroidBelt.visible = show;
    }
    for (const button of document.querySelectorAll('[data-layer]')) {
        button.setAttribute('aria-pressed', String(STATE.layers[button.dataset.layer]));
    }
}

export function showRegion(id, instant = false) {
    const region = regions[id];
    if (!region || !STATE.sunMesh) return;
    const anchor = region.parent ? targets.get(region.parent)?.pivot : STATE.sunMesh;
    if (!anchor) return;
    STATE.observeFromParent = false;
    STATE.region = id;
    STATE.trackTarget = null;
    STATE.regionAnchor = anchor;
    let extent = region.radius;
    if (region.parent) {
        extent = Math.max(
            region.parent === 'Earth' ? 4.95 : 0,
            targets.get(region.parent).radius * 2.7,
            ...STATE.satellites.filter((s) => s.data.parent === region.parent).map((s) => s.systemExtent),
        );
    }
    const halfFov = THREE.MathUtils.degToRad(STATE.camera.fov / 2);
    const narrowFov = Math.atan(Math.tan(halfFov) * Math.min(1, STATE.camera.aspect));
    const offset = new THREE.Vector3(...region.direction);
    if (region.parent) offset.applyQuaternion(anchor.quaternion);
    offset.normalize().multiplyScalar((extent * 1.06) / Math.sin(narrowFov));
    STATE.controls.enablePan = true;
    frame(anchor.position, offset, region.parent ? 1.5 : 5, instant);
    byId('body-picker').value = '';
    byId('info-panel').hidden = true;
    byId('body-info-toggle').setAttribute('aria-expanded', 'false');
    captionKey = '';
    applyLayers();
    announce({ ...region, region: id, kind: 'region' });
}

export function stopTrack() {
    showRegion('all');
}

export function exitFocus() {
    const data = STATE.trackTarget?.userData;
    if (!data) {
        stopTrack();
        return;
    }
    const system = Object.entries(regions).find(([, region]) => region.parent === (data.parent || data.name));
    if (system) showRegion(system[0]);
    else if (data.name === 'Ceres' || data.name === 'Vesta') showRegion('belt');
    else showRegion(data.currentAU > 5 ? 'outer' : 'inner');
}

export function selectBody(name, instant = false) {
    const target = targets.get(name);
    if (!target) {
        stopTrack();
        return;
    }
    const { pivot, radius, data } = target;
    STATE.observeFromParent = false;
    STATE.trackTarget = pivot;
    STATE.regionAnchor = null;
    const light = target.surface?.sunDirection;
    const north = new THREE.Vector3(0, 1, 0).applyQuaternion(pivot.quaternion);
    const angle = new THREE.Vector3(0.66, 0.31, 1).normalize();
    if (light) {
        const side = new THREE.Vector3().crossVectors(light, north);
        if (side.lengthSq() < 0.0001) side.crossVectors(light, new THREE.Vector3(0, 0, 1));
        side.normalize();
        angle
            .copy(light)
            .multiplyScalar(0.74)
            .addScaledVector(side, 0.8)
            .addScaledVector(north, 0.32)
            .normalize();
    }
    const wide = name === 'Saturn' || name === 'Uranus';
    const distance = name === 'Sun' ? 3.43 / Math.min(1, STATE.camera.aspect * 1.26)
        : (wide ? 5.35 : 4.2) / Math.min(1, STATE.camera.aspect * (wide ? 1.1 : 1.52));
    STATE.controls.enablePan = false;
    frame(pivot.position, angle.multiplyScalar(radius * distance), radius * 1.5, instant);
    byId('body-picker').value = name;
    byId('info-panel').hidden = false;
    byId('planet-name').textContent = data.name_cn + ' (' + name + ')';
    applyLayers();
    renderDetails(data);
    syncObservationCaption(true);
}

export function syncObservationCaption(force = false) {
    const data = STATE.trackTarget?.userData;
    if (!data) return;
    const example = Object.values(observingExamples).find(
        (item) => item.body === data.name && Math.abs(STATE.simTime - item.time) <= item.window,
    );
    const key = data.name + (example?.time || '');
    if (!force && captionKey === key) return;
    captionKey = key;
    announce({
        title: data.name_cn,
        english: data.name,
        category: category[data.kind],
        kind: data.kind,
        body: data.name,
        description: data.name === 'Sun' ? solarViews[STATE.solarLens] : example?.description || observation[data.name] || data.description || data.modelNote,
    });
}

export function restoreFraming(camera, pan) {
    const anchor = STATE.trackTarget || STATE.regionAnchor;
    if (!anchor || !camera) return;
    const offset = new THREE.Vector3(...camera);
    if (offset.length() < STATE.controls.minDistance || offset.length() > STATE.controls.maxDistance) return;
    STATE.controls.target.copy(anchor.position);
    if (!STATE.trackTarget && pan) STATE.controls.target.add(new THREE.Vector3(...pan));
    STATE.camera.position.copy(STATE.controls.target).add(offset);
    STATE.trackOffset.copy(offset);
    STATE.isFlying = false;
    STATE.controls.update();
}

export function setParentView(active) {
    const body = STATE.trackTarget?.userData;
    const parent = targets.get(body?.parent);
    STATE.observeFromParent = Boolean(active && parent);
    if (STATE.observeFromParent) {
        const separation = STATE.camera.position.distanceTo(STATE.controls.target);
        const distance = STATE.isFlying ? STATE.trackOffset.length() : separation;
        const offset = new THREE.Vector3()
            .subVectors(parent.pivot.position, STATE.trackTarget.position)
            .setLength(distance);
        frame(STATE.trackTarget.position, offset, STATE.controls.minDistance, true);
    }
    byId('parent-view')?.setAttribute('aria-pressed', String(STATE.observeFromParent));
}

function renderDetails(data) {
    const info = byId('planet-info');
    info.replaceChildren();
    function stat(label, value, id) {
        const row = document.createElement('div'),
            key = document.createElement('span'),
            val = document.createElement('span');
        row.className = 'stat';
        key.className = 'stat-label';
        val.className = 'stat-value';
        key.textContent = label;
        val.textContent = value;
        if (id) val.id = id;
        row.append(key, val);
        info.append(row);
    }
    stat('天体分类', category[data.kind]);
    if (data.parent) stat('绕行天体', englishParent[data.parent] || data.parent);
    if (data.radius) stat('平均半径', data.radius.toLocaleString('en-US') + ' km');
    if (data.orbital_period)
        stat(
            data.parent ? '绕母星周期' : '公转周期',
            Math.abs(data.orbital_period).toLocaleString('zh-CN', { maximumFractionDigits: 4 }) + ' 天',
        );
    if (data.rotation_period)
        stat(
            '自转周期',
            Math.abs(data.rotation_period).toLocaleString('zh-CN', { maximumFractionDigits: 4 }) + ' 天',
        );
    if (data.axial_tilt != null) stat('轴倾角', data.axial_tilt + '°');
    if (data.currentAU > 0) {
        stat('当前日距', data.currentAU.toFixed(4) + ' AU', 'current-distance');
        stat('日光抵达用时', formatLightTime(data.currentAU), 'light-time');
    }
    if (data.name === 'Moon') {
        stat('几何亮面比例', (data.illuminated * 100).toFixed(1) + '%', 'phase-percent');
        stat('地影状态', data.eclipse || '未进入地影', 'eclipse-state');
    }
    if (data.parent && data.parentDistanceKm)
        stat(
            '距母星中心',
            Math.round(data.parentDistanceKm).toLocaleString('en-US') + ' km',
            'parent-distance',
        );
    const note = document.createElement('p');
    note.className = 'planet-desc';
    note.textContent = data.modelNote || '位置按所选时刻计算。天体和轨道分别缩放，以便在同一屏幕观察。';
    info.append(note);
    const source = document.createElement('a');
    source.href = data.sourceUrl || primarySource(data.name);
    source.target = '_blank';
    source.rel = 'noopener';
    source.className = 'model-source';
    source.textContent = data.sourceLabel || (data.sourceUrl ? '模型与观测资料 ↗' : 'NASA 天体资料 ↗');
    info.append(source);
    if (data.parent) {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = 'parent-view';
        button.setAttribute('aria-pressed', 'false');
        button.textContent = '从' + (englishParent[data.parent] || data.parent) + '方向观察';
        button.addEventListener('click', () => setParentView(!STATE.observeFromParent));
        info.append(button);
    }
    const system = Object.entries(regions).find(([, v]) => v.parent === (data.parent || data.name));
    if (system) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'system-link';
        button.textContent = '进入' + system[1].title;
        button.addEventListener('click', () => showRegion(system[0]));
        info.append(button);
    }
    const related = [...targets.values()].filter(
        (e) => e.data.parent === data.name || e.data.name === data.parent,
    );
    if (related.length) {
        const nav = document.createElement('div');
        nav.className = 'related-targets';
        for (const e of related) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = '观察' + e.data.name_cn;
            button.addEventListener('click', () => selectBody(e.data.name));
            nav.append(button);
        }
        info.append(nav);
    }
}

export function formatLightTime(au) {
    const seconds = Math.round(au * 499.004784);
    if (seconds < 3600) return Math.floor(seconds / 60) + ' 分 ' + (seconds % 60) + ' 秒';
    return Math.floor(seconds / 3600) + ' 时 ' + (Math.floor(seconds / 60) % 60) + ' 分';
}

export function pickBody(x, y) {
    const rect = STATE.renderer.domElement.getBoundingClientRect();
    pointer.set(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2);
    ray.setFromCamera(pointer, STATE.camera);
    const candidates = [...pickOwners.keys()].filter((object) => pickOwners.get(object).pivot.visible);
    const hits = ray.intersectObjects(candidates, false);
    if (!hits.length) return false;
    const selected = pickOwners.get(hits[0].object);
    if (selected.pivot !== STATE.trackTarget) selectBody(selected.data.name);
    return true;
}
