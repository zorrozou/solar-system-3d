import * as THREE from 'three';
import { Observer, ObserverVector, RotationAxis, Vector, HelioVector, KM_PER_AU, Illumination } from '../lib/astronomy-2.1.19.js';
import { orbitPoints, lunarOrbitPoints } from './orbits.js';
import { updateMinorWorlds, updateMainBelt } from './minor-worlds.js';
import { updateLunarEclipse } from './lunar-eclipse.js';
import { updateSatellites } from './satellites.js';
import { formatLightTime, syncObservationCaption } from './tracking.js';
import { STATE } from './state.js';
import { syncSurfaceTime } from './surface-light.js';
import { astronomyTime, planetPosition, moonOffset, sceneVector, solarTerm, DAY, LUNAR_SCALE } from './ephemeris.js';

const pad = (n) => String(n).padStart(2, '0');
let lastSecond;
let orbitEpoch, lunarEpoch;

export function updateTimeDisplay() {
    const second = Math.floor(STATE.simTime / 1000);
    if (second === lastSecond) return;
    lastSecond = second;
    const d = new Date(STATE.simTime);
    document.getElementById('sim-time').textContent = [d.getHours(), d.getMinutes(), d.getSeconds()]
        .map(pad)
        .join(':');
    document.getElementById('sim-date').textContent = [
        d.getFullYear(),
        pad(d.getMonth() + 1),
        pad(d.getDate()),
    ].join('-');
    document.getElementById('season-info').textContent = solarTerm(astronomyTime(STATE.simTime));
}

// The central meridian of an equirectangular map lies on local +X.
// Construct its IAU pole and prime meridian before applying the rotation angle W.
const prime = new THREE.Vector3(),
    north = new THREE.Vector3(),
    east = new THREE.Vector3();
const basis = new THREE.Matrix4();
const greenwich = new Observer(0, 0, 0);
function orient(pivot, mesh, name, time) {
    const axis = RotationAxis(name, time);
    north.copy(sceneVector(axis.north)).normalize();
    let spin = 0;
    if (name === 'Earth') {
        // The terrestrial prime meridian is defined even with the pole at the celestial pole.
        prime.copy(sceneVector(ObserverVector(time, greenwich, false))).normalize();
    } else {
        const alpha = (axis.ra * Math.PI) / 12;
        prime.copy(sceneVector(new Vector(-Math.sin(alpha), Math.cos(alpha), 0, time)));
        spin = ((axis.spin % 360) * Math.PI) / 180;
    }
    east.crossVectors(prime, north).normalize();
    basis.makeBasis(prime, north, east);
    pivot.quaternion.setFromRotationMatrix(basis);
    if (pivot === mesh) pivot.rotateY(spin);
    else mesh.rotation.y = spin;
}

export function updateSimulation(ms) {
    const time = astronomyTime(ms);
    const days = (ms - Date.UTC(2000, 0, 1, 12)) / DAY;
    if (STATE.sunMesh) {
        orient(STATE.sunMesh, STATE.sunMesh, 'Sun', time);
        // Preserve the date-derived spin. Avoid strobing the illustrative
        // plasma at month/year playback rates.
        if (STATE.paused || STATE.speedMultiplier <= DAY) {
            STATE.sunMesh.material.uniforms.phase.value = (days % 3) / 3 * 2 * Math.PI;
        }
    }
    if (STATE.asteroidBelt?.visible) updateMainBelt(STATE.asteroidBelt, ms);
    for (const p of STATE.planets) {
        const pos = planetPosition(p.data.name, time);
        p.pivot.position.copy(pos);
        p.data.currentAU = pos.au;
        p.surface.sunDirection.copy(pos).negate().normalize();
        orient(p.pivot, p.mesh, p.data.name, time);
        syncSurfaceTime(p.surface, days);
    }
    if (STATE.moon) {
        const moon = STATE.moon;
        const offset = moonOffset(time);
        moon.pivot.position.copy(STATE.earthPlanet.pivot.position).add(offset);
        moon.orbit.position.copy(STATE.earthPlanet.pivot.position);
        moon.data.parentDistanceKm = Math.hypot(offset.x,offset.y,offset.z) * KM_PER_AU / LUNAR_SCALE;
        const heliocentric = sceneVector(HelioVector('Moon', time));
        moon.data.currentAU = Math.hypot(heliocentric.x,heliocentric.y,heliocentric.z);
        // From Earth's centre. The fly-around camera can view a different hemisphere.
        moon.data.illuminated = Illumination('Moon', time).phase_fraction;
        const halfDay = Math.floor(ms / (DAY/2)) * DAY/2;
        if (halfDay !== lunarEpoch) {
            moon.orbit.geometry.setFromPoints(lunarOrbitPoints(halfDay));
            moon.orbit.geometry.computeBoundingSphere();
            lunarEpoch = halfDay;
        }
        orient(moon.pivot, moon.mesh, 'Moon', time);
        moon.surface.sunDirection
            .copy(heliocentric)
            .negate()
            .normalize();
        moon.data.eclipse = updateLunarEclipse(moon.surface, offset, moon.data.parentDistanceKm, moon.data.currentAU);
    }
    if (STATE.minorWorlds.length) updateMinorWorlds(STATE.minorWorlds, ms);
    if (STATE.satellites.length) updateSatellites(STATE.satellites, time);
    // Each UTC month uses one deterministic osculating orbit, even after a seek.
    const date = time.date;
    const epoch = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 12);
    if (STATE.planets.length && epoch !== orbitEpoch) {
        STATE.planets.forEach((p, i) => {
            const geometry = STATE.orbitLines[i].geometry;
            geometry.setFromPoints(orbitPoints(p.data.name, epoch));
            geometry.computeBoundingSphere();
        });
        orbitEpoch = epoch;
    }
    syncObservationCaption();
    const selected = STATE.trackTarget?.userData;
    if (selected) {
        if (selected.currentAU) {
            writeReadout('current-distance',selected.currentAU.toFixed(4)+' AU');
            writeReadout('light-time',formatLightTime(selected.currentAU));
        }
        if (selected.parentDistanceKm) writeReadout('parent-distance',Math.round(selected.parentDistanceKm).toLocaleString('en-US')+' km');
        if (selected.name === 'Moon') {
            writeReadout('phase-percent',(selected.illuminated*100).toFixed(1)+'%');
            writeReadout('eclipse-state',selected.eclipse || '未进入地影');
        }
    }
}

function writeReadout(id, text) {
    const field = document.getElementById(id);
    if (field && field.textContent !== text) field.textContent = text;
}
