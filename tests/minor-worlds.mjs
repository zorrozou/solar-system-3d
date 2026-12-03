import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { minorState } from '../js/minor-orbits.js';
import { beltElements } from '../js/main-belt-data.js';

const checks = JSON.parse(readFileSync(new URL('./minor-horizons.json', import.meta.url)));
const AU_KM = 149597870.7;
const DAY = 86400000;
let largest = 0;
for (const [name, observations] of Object.entries(checks)) {
    for (const [jd, x, y, z] of observations) {
        const ms = (jd - 2440587.5) * DAY;
        const state = minorState(name, ms);
        const error = Math.hypot(state.x - x, state.y - z, state.z + y) * AU_KM;
        assert.ok(error < 15, name + ' heliocentric interpolation residual ' + error + ' km');
        largest = Math.max(largest, error);
        const earlier = minorState(name, ms - DAY / 1000), later = minorState(name, ms + DAY / 1000);
        for (const axis of ['x', 'y', 'z']) {
            const slope = (later[axis] - earlier[axis]) * 500;
            assert.ok(Math.abs(slope - state['v' + axis]) < 1e-8);
        }
    }
    for (const date of ['1999-12-31T10:00Z', '2101-01-01T14:00Z']) {
        assert.ok(minorState(name, Date.parse(date)).au > 1);
    }
}
assert.equal(beltElements.length, 1800);
assert.equal(new Set(beltElements.map(row => row[0])).size, 1800);
assert.ok(beltElements.every(([id, a, e, inclination]) => id !== 1 && id !== 4 &&
    a > 1 && a < 5 && e >= 0 && e < 1 && inclination >= 0 && inclination < 90));
console.log('Independent JPL vector checks:', Object.values(checks).flat().length,
    'largest sampled difference', largest.toFixed(2), 'km. Catalogue rows:', beltElements.length);
