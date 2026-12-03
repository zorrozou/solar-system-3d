import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AstroTime } from '../lib/astronomy-2.1.19.js';
import { satelliteStates } from '../js/satellite-orbits.js';

// JPL Horizons geometric vectors, parent centre, ecliptic J2000 converted to
// scene axes (x,z,-y), numerically independent of the production models.
const fixtures = JSON.parse(readFileSync(new URL('./satellite-vectors.json', import.meta.url)));
const maxError = {};
for (const [name, jd, x, y, z] of fixtures) {
    const state = satelliteStates(AstroTime.FromTerrestrialTime(jd - 2451545))[name];
    const error = Math.hypot(state.x - x, state.y - y, state.z - z);
    maxError[name] = Math.max(maxError[name] || 0, error);
    const limit = { Io: 1000, Europa: 1200, Ganymede: 1200, Callisto: 2400, Titan: 75, Triton: 25 }[name];
    assert.ok(error < limit, name + ' deviates from Horizons by ' + error.toFixed(1) + ' km');
    const angularMomentumY = state.z * state.vx - state.x * state.vz;
    assert.ok(name === 'Triton' ? angularMomentumY < 0 : angularMomentumY > 0, name + ' orbital sense');
}
console.log('Maximum parent-centred position residuals (km)', maxError);

// A reproducible classroom observation. Compare each satellite's physical miss
// distance from the Sun–Jupiter axis with Jupiter's equatorial radius.
const { planetPosition } = await import('../js/ephemeris.js');
const transit = new AstroTime(new Date('2026-12-26T01:10:00Z'));
const jupiter = planetPosition('Jupiter', transit);
const length = Math.hypot(jupiter.x, jupiter.y, jupiter.z);
const sun = [-jupiter.x / length, -jupiter.y / length, -jupiter.z / length];
const states = satelliteStates(transit);
for (const name of ['Io', 'Europa']) {
    const v = states[name];
    const towardsSun = v.x * sun[0] + v.y * sun[1] + v.z * sun[2];
    const miss = Math.hypot(v.x - towardsSun * sun[0], v.y - towardsSun * sun[1], v.z - towardsSun * sun[2]);
    assert.ok(towardsSun > 0 && miss < 71492, name + ' shadow misses Jupiter');
}
