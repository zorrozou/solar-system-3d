import * as THREE from 'three';
import { astronomyTime } from './ephemeris.js';
import { beltElements } from './main-belt-data.js';

const radians = Math.PI / 180;

function prepareOrbit([id, a, e, i, node, perihelion, anomaly, motion, epoch, magnitude]) {
    const co = Math.cos(node * radians), so = Math.sin(node * radians);
    const cw = Math.cos(perihelion * radians), sw = Math.sin(perihelion * radians);
    const ci = Math.cos(i * radians), si = Math.sin(i * radians);
    // Two unit vectors from the orbital plane to the viewer's (X, Z, -Y) basis.
    const along = [co * cw - so * sw * ci, sw * si, -so * cw - co * sw * ci];
    const across = [-co * sw - so * cw * ci, cw * si, so * sw - co * cw * ci];
    return {a, e, along, across, b: a * Math.sqrt(1 - e * e), epoch, magnitude,
        mean: anomaly * radians, motion: motion * radians};
}

export function createMainBelt() {
    const orbits = beltElements.map(prepareOrbit);
    const geometry = new THREE.BufferGeometry();
    const positions = new THREE.Float32BufferAttribute(new Float32Array(3 * orbits.length), 3);
    positions.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', positions);
    const colors = [];
    for (const orbit of orbits) {
        const value = THREE.MathUtils.clamp(0.95 - 0.053 * (orbit.magnitude - 4), 0.30, 0.95);
        colors.push(value, value * 0.87, value * 0.70);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const farthest = Math.max(...orbits.map(orbit => orbit.a * (1 + orbit.e)));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 30 * farthest + 10);
    // At system scale each point is a catalogue marker; preserve its legibility on high-DPI screens.
    const material = new THREE.PointsMaterial({
        size: 1.75, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.81, depthWrite: false,
    });
    material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>',
            '#include <color_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(0.24, 0.52, length(gl_PointCoord - 0.5));');
    };
    const dots = new THREE.Points(geometry, material);
    dots.userData.orbits = orbits;
    return dots;
}

export function updateMainBelt(points, ms) {
    // A one-minute bin is far below one projected pixel and is deterministic on seek.
    const minute = Math.floor(ms / 60000);
    if (points.userData.minute === minute) return;
    const jd = 2451545 + astronomyTime(minute * 60000).tt; // TT approximates TDB to milliseconds.
    const position = points.geometry.attributes.position;
    const orbits = points.userData.orbits;
    for (let i = 0; i < orbits.length; i++) {
        const {a, b, e, along, across, mean, motion, epoch} = orbits[i];
        const M = (mean + motion * (jd - epoch)) % (2 * Math.PI);
        let E = M + e * Math.sin(M);
        for (let step = 0; step < 3; step++)
            E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
        const p = a * (Math.cos(E) - e), q = b * Math.sin(E);
        const scale = 30 + 10 / Math.hypot(p, q);
        position.setXYZ(i, (along[0] * p + across[0] * q) * scale,
            (along[1] * p + across[1] * q) * scale, (along[2] * p + across[2] * q) * scale);
    }
    position.needsUpdate = true;
    points.userData.minute = minute;
}
