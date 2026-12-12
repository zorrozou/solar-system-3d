import assert from 'node:assert/strict';
import { readObservation, observationLink, solarViews } from '../js/navigation.js';

globalThis.location = {href: 'https://zorrozou.online/solar-system/?event=shadow'};
const time = Date.parse('2026-06-21T08:25:01Z');
const layers = {orbits: false, labels: false, belt: true};
for (const lens of Object.keys(solarViews)) {
    const opts = {trackTarget: {userData: {name:'Sun'}}, isFlying:true,
        trackOffset: {toArray: () => [10,5,12]}, layers, simTime: time,
        currentSpeedIndex: 3, paused:true, timeDirection:-1, solarLens:lens};
    const link = new URL(observationLink(opts));
    const parsed = readObservation(link.search, 0);
    assert.equal(parsed.body, 'Sun');
    assert.equal(parsed.solarLens, lens);
    assert.equal(parsed.time, time);
    assert.deepEqual(parsed.camera, [10,5,12]);
    assert.deepEqual(parsed.layers, layers);
    assert.equal(parsed.direction,-1);
    assert.equal(parsed.paused, true);
    assert.equal(parsed.speed, 3);
    assert.equal(link.searchParams.has('event'), false);
}
assert.equal(readObservation('?body=Sun&lens=invalid', time).solarLens, 'disk');
assert.equal(readObservation('?body=Sun&lens=__proto__', time).solarLens, 'disk');
console.log('Passed solar optics, camera, timestamp and layer sharing checks.');
