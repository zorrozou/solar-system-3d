// JPL geometric, heliocentric states on the J2000 ecliptic. The file contains
// Chebyshev coefficients fitted to Horizons positions and velocities in AU/day.
import { minorEphemerides } from './minor-ephemeris-data.js';

const DAY = 86400000;
const UNIX_EPOCH_JD = 2440587.5;

function evaluateAxis(coefficients, x) {
    let previous = 1, current = x, previousSlope = 0, slope = 1;
    let position = coefficients[0] + x * coefficients[1], velocity = coefficients[1];
    for (let i = 2; i < coefficients.length; i++) {
        const next = 2 * x * current - previous;
        const nextSlope = 2 * current + 2 * x * slope - previousSlope;
        position += coefficients[i] * next;
        velocity += coefficients[i] * nextSlope;
        previous = current;
        current = next;
        previousSlope = slope;
        slope = nextSlope;
    }
    return [position, velocity];
}

export function minorState(name, ms) {
    const table = minorEphemerides[name];
    const jd = ms / DAY + UNIX_EPOCH_JD;
    if (!table || !Number.isFinite(jd) || jd < table.epoch || jd > table.end)
        throw new RangeError('Outside minor-world ephemeris: ' + name);
    const index = Math.min(table.segments.length - 1, Math.floor((jd - table.epoch) / table.step));
    const start = table.epoch + index * table.step;
    const rate = 2 / (Math.min(table.end, start + table.step) - start);
    const t = (jd - start) * rate - 1;
    const [eclipticX, eclipticY, eclipticZ] = table.segments[index].map(axis => evaluateAxis(axis, t));
    return {
        x: eclipticX[0], y: eclipticZ[0], z: -eclipticY[0],
        vx: eclipticX[1] * rate, vy: eclipticZ[1] * rate, vz: -eclipticY[1] * rate,
        au: Math.hypot(eclipticX[0], eclipticY[0], eclipticZ[0]),
    };
}
