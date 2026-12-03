import * as THREE from 'three';
import { HelioState, GeoMoonState, Vector } from '../lib/astronomy-2.1.19.js';
import { astronomyTime, sceneVector, LUNAR_SCALE } from './ephemeris.js';

// Instantaneous ellipse in the same reference frame and scale as the planet.
export function orbitPoints(name, ms) {
    const time = astronomyTime(ms);
    return conicPoints(HelioState(name,time), time, .0002959122082855911, 30, 10);
}

export function lunarOrbitPoints(ms) {
    const time = astronomyTime(ms);
    // Earth + Moon gravitational parameter, converted from km³/s² to AU³/day².
    const mu = 403503.2356 * (86400 ** 2) / (149597870.7 ** 3);
    return conicPoints(GeoMoonState(time), time, mu, LUNAR_SCALE, 0);
}

function conicPoints(s, time, mu, scale, offset) {
    const r = new THREE.Vector3().copy(sceneVector(new Vector(s.x, s.y, s.z, time)));
    const v = new THREE.Vector3().copy(sceneVector(new Vector(s.vx, s.vy, s.vz, time)));
    const h = new THREE.Vector3().crossVectors(r, v);
    const axis = new THREE.Vector3().crossVectors(v, h).divideScalar(mu).sub(r.clone().normalize());
    const e = axis.length();
    axis.normalize();
    const transverse = new THREE.Vector3().crossVectors(h, axis).normalize();
    const latus = h.lengthSq() / mu;
    const points = [];
    for (let i = 0; i < 192; i++) {
        const t = (i * 2 * Math.PI) / 192;
        const dist = scale * latus / (1 + e * Math.cos(t)) + offset;
        points.push(
            axis
                .clone()
                .multiplyScalar(dist * Math.cos(t))
                .addScaledVector(transverse, dist * Math.sin(t))
        );
    }
    return points;
}
