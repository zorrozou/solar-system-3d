// Parent-centred geometric state vectors in scene axes, km and km/s.
import { JupiterMoons, Vector } from '../lib/astronomy-2.1.19.js';
import { sceneVector } from './ephemeris.js';
import { satelliteElements } from './satellite-elements.js';

export const AU_KM = 149597870.7;
export const parentGravity = { Jupiter: 126686534.0, Saturn: 37940184.4, Neptune: 6836528.46 };
const samples = new Map();
const tau = 2 * Math.PI;

function samplesFor(name) {
    if (!samples.has(name)) {
        const bytes = Uint8Array.from(atob(satelliteElements[name].data), c => c.charCodeAt(0));
        samples.set(name, new DataView(bytes.buffer));
    }
    return samples.get(name);
}

// Interpolate eccentricity and orientation as pairs, so circular orbits and
// wrapped longitudes remain continuous. The fast orbital motion is analytic.
function tabulatedState(name, time, mu) {
    const table = satelliteElements[name];
    const values = samplesFor(name);
    const days = time.tt - (table.first - 2451545);
    const u = Math.max(0, Math.min(values.byteLength / 12 - 1, days / table.step));
    const i = Math.min(Math.floor(u), values.byteLength / 12 - 2);
    const f = u - i;
    function element(channel) {
        const byte = i * 12 + channel * 2;
        const v0 = values.getUint16(byte, true), v1 = values.getUint16(byte + 12, true);
        return table.offsets[channel] + table.scales[channel] * (v0 + f * (v1 - v0));
    }
    const a = element(0), k = element(1), h = element(2), q = element(3), p = element(4);
    const e = Math.hypot(k, h), longitudePeriapsis = Math.atan2(h, k);
    const inclination = 2 * Math.atan(Math.hypot(q, p)), node = Math.atan2(p, q);
    const periapsis = longitudePeriapsis - node;
    const meanAnomaly = (element(5) + days * table.rate - longitudePeriapsis) % tau;
    let E = meanAnomaly;
    for (let n = 0; n < 4; n++) E += (meanAnomaly - E + e * Math.sin(E)) / (1 - e * Math.cos(E));
    const root = Math.sqrt(1 - e * e);
    const x = a * (Math.cos(E) - e), y = a * root * Math.sin(E);
    const speed = Math.sqrt(mu / a) / (1 - e * Math.cos(E));
    const vx = -speed * Math.sin(E), vy = speed * root * Math.cos(E);

    const cw = Math.cos(periapsis), sw = Math.sin(periapsis);
    const co = Math.cos(node), so = Math.sin(node);
    const ci = Math.cos(inclination), si = Math.sin(inclination);
    function rotate(x, y) {
        const xx = cw * x - sw * y, yy = sw * x + cw * y;
        return [co * xx - so * yy * ci, yy * si, -so * xx - co * yy * ci];
    }
    const pos = rotate(x, y), vel = rotate(vx, vy);
    return { x: pos[0], y: pos[1], z: pos[2], vx: vel[0], vy: vel[1], vz: vel[2] };
}

export function satelliteStates(time) {
    const jupiter = JupiterMoons(time);
    const result = {};
    for (const [key, state] of Object.entries(jupiter)) {
        const pos = sceneVector(state);
        const vel = sceneVector(new Vector(state.vx, state.vy, state.vz, time));
        const name = key[0].toUpperCase() + key.slice(1);
        result[name] = {
            x: pos.x * AU_KM, y: pos.y * AU_KM, z: pos.z * AU_KM,
            vx: vel.x * AU_KM / 86400, vy: vel.y * AU_KM / 86400, vz: vel.z * AU_KM / 86400,
        };
    }
    result.Titan = tabulatedState('Titan', time, parentGravity.Saturn);
    result.Triton = tabulatedState('Triton', time, parentGravity.Neptune);
    return result;
}
