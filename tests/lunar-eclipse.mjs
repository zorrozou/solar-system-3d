import assert from 'node:assert/strict';
import { GeoMoon, HelioVector, KM_PER_AU } from '../lib/astronomy-2.1.19.js';
import { astronomyTime, sceneVector } from '../js/ephemeris.js';
import { lunarShadowStage } from '../js/lunar-eclipse.js';

// NASA's March 2025 lunar eclipse timetable and daily Moon guide.
// https://science.nasa.gov/solar-system/moon/what-you-need-to-know-about-the-march-2025-total-lunar-eclipse/
const cases = [
    ['2025-03-14T03:30:00Z', ''],
    ['2025-03-14T04:40:00Z', '半影月食'],
    ['2025-03-14T05:50:00Z', '月偏食'],
    ['2025-03-14T06:59:00Z', '月全食'],
    ['2025-03-14T08:00:00Z', '月偏食'],
    ['2025-03-14T09:15:00Z', '半影月食'],
    ['2025-03-14T10:30:00Z', ''],
    ['2025-04-13T00:22:00Z', ''], // full Moon, outside Earth's penumbra
    ['2000-01-14T13:34:00Z', ''], // first quarter
];
for (const [date, expected] of cases) {
    const time = astronomyTime(Date.parse(date));
    const geo = sceneVector(GeoMoon(time)), helio = sceneVector(HelioVector('Moon',time));
    const au = Math.hypot(helio.x,helio.y,helio.z);
    const light = { x:-helio.x/au, y:-helio.y/au, z:-helio.z/au };
    const distance = KM_PER_AU * Math.hypot(geo.x,geo.y,geo.z);
    assert.equal(lunarShadowStage(geo,light,distance,au), expected, date);
}
console.log('Nine lunar eclipse, full Moon, and first quarter phase checks passed.');
