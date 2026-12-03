import * as THREE from 'three';
import { STATE } from './state.js';
import { createMinorWorlds, createMainBelt } from './minor-worlds.js';
import { createSatellites } from './satellites.js';
import { updateSimulation } from './time.js';
import { makeSurface, sceneReady } from './textures.js';
import { registerTarget, applyLayers } from './tracking.js';

const bodyNames = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];

export async function fetchCatalog() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        const response = await fetch('/solar-system/api/planets.php', { signal: controller.signal });
        if (!response.ok) throw new Error('天体数据暂不可用');
        const rows = await response.json();
        if (
            !Array.isArray(rows) ||
            rows.length !== bodyNames.length ||
            !bodyNames.every((name) =>
                rows.some(
                    (r) =>
                        r?.name === name &&
                        Number.isFinite(r.radius) &&
                        r.radius > 0 &&
                        Number.isFinite(r.distance_from_sun) &&
                        r.distance_from_sun > 0
                )
            )
        )
            throw new Error('天体数据不完整');
        return rows;
    } finally {
        clearTimeout(timeout);
    }
}

export function createBodies(data) {
    for (const d of data) {
        const radius = Math.max(0.45, 1.25 * Math.pow(d.radius / 6371, 0.53));
        const pivot = new THREE.Object3D();
        const mat = new THREE.MeshPhongMaterial({ color: d.color || 0x888888, shininess: 5 });
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 28), mat);
        pivot.add(mesh);
        const surface = makeSurface(mesh, d.name);
        // ---- 自转轴指示器 ----
        const axisLength = radius * 1.15;
        const axisGeometry = new THREE.CylinderGeometry(0.003, 0.003, axisLength * 2, 8);
        const axisMaterial = new THREE.MeshBasicMaterial({
            color: 0x888888,
            transparent: true,
            opacity: 0.4,
        });
        const axisMesh = new THREE.Mesh(axisGeometry, axisMaterial);
        pivot.add(axisMesh);

        const northPole = new THREE.Mesh(
            new THREE.SphereGeometry(radius * .012, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0x8e9399 })
        );
        northPole.position.y = axisLength;
        axisMesh.add(northPole);

        const southPole = new THREE.Mesh(
            new THREE.SphereGeometry(radius * .009, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0x666666 })
        );
        southPole.position.y = -axisLength;
        axisMesh.add(southPole);

        STATE.scene.add(pivot);
        const line = new THREE.LineLoop(
            new THREE.BufferGeometry(),
            new THREE.LineBasicMaterial({ color: 0x334455, transparent: true, opacity: 0.5 })
        );
        STATE.scene.add(line);
        STATE.orbitLines.push(line);
        const label = registerTarget(pivot, radius, d, line, mesh, surface);
        const planet = { pivot, mesh, label, surface, data: d };
        STATE.planets.push(planet);
        if (d.name === 'Earth') STATE.earthPlanet = planet;
    }
    const pivot = new THREE.Object3D();
    const radius = 0.34;
    const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 40, 28),
        new THREE.MeshPhongMaterial({ color: 0xaaaaaa })
    );
    pivot.add(mesh);
    STATE.scene.add(pivot);
    const dataMoon = {
        name: 'Moon',
        parent: 'Earth',
        orbital_period: 27.3217,
        name_cn: '月球',
        modelNote: '月面使用 LRO 影像与 LOLA 测高。地影按日、地视圆盘交叠计算，食甚时的红铜色与亮度采用大气折射近似。',
        sourceUrl:'https://svs.gsfc.nasa.gov/4720/',sourceLabel:'NASA 月面模型 ↗',
        radius: 1737.4,
        rotation_period: 27.3217,
        description: '月球是地球的天然卫星。月相由日、地、月三者的相对位置决定。',
    };
    const surface = makeSurface(mesh, 'Moon');
    const orbit = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({
        color: 0x7fabae, opacity: .5, transparent:true,
    }));
    STATE.scene.add(orbit);
    const label = registerTarget(pivot, radius, dataMoon, orbit, mesh, surface);
    STATE.moon = { pivot, mesh, label, orbit, surface, data:dataMoon };
    STATE.minorWorlds = createMinorWorlds();
    for (const body of STATE.minorWorlds) {
        STATE.scene.add(body.pivot, body.orbit);
        body.label = registerTarget(body.pivot, body.radius, body.data, body.orbit, body.mesh, body.surface);
    }
    STATE.satellites = createSatellites(STATE.scene, STATE.planets);
    for (const body of STATE.satellites) {
        body.label = registerTarget(body.pivot, body.radius, body.data, body.orbit, body.mesh, body.surface);
    }
    STATE.asteroidBelt = createMainBelt();
    STATE.scene.add(STATE.asteroidBelt);
    applyLayers();

    updateSimulation(STATE.simTime);
    sceneReady();
}
