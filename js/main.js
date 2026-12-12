import { initScene } from './scene-setup.js';
import { fetchCatalog, createBodies } from './bodies.js';
import { initUI } from './ui.js';
import { selectBody, showRegion, setParentView, restoreFraming } from './tracking.js';
import { STATE, SPEED_LEVELS } from './state.js';
import { readObservation } from './navigation.js';
import { animate } from './animate.js';
import { updateTimeDisplay } from './time.js';

const loading = document.getElementById('loading');
const message = document.getElementById('loading-message');
const retry = document.getElementById('retry-load');
const start = readObservation(location.search,Date.now());
Object.assign(STATE, {layers:start.layers, solarLens:start.solarLens, simTime:start.time, timeDirection:start.direction, currentSpeedIndex:start.speed,
    speedMultiplier:SPEED_LEVELS[start.speed], paused:start.paused});
async function load() {
    retry.hidden = true;
    message.textContent = '正在读取天体数据…';
    let rows;
    try {
        rows = await fetchCatalog();
    } catch {
        message.textContent = '暂时无法读取天体数据。请检查网络后重试。';
        retry.hidden = false;
        return;
    }
    try {
        createBodies(rows);
        loading.hidden = true;
        const target = start.body;
        if (target && [...document.getElementById('body-picker').options].some(o => o.value === target)) {
            selectBody(target,true);
        } else {
            showRegion(start.region || 'inner',true);
        }
        restoreFraming(start.camera,start.pan);
        if (start.fromParent) setParentView(true);
        STATE.ready = true;
        STATE.lastRealTime = performance.now();
    } catch (error) {
        console.error(error);
        message.textContent = '场景初始化失败。请重新载入页面。';
        retry.onclick = () => location.reload();
        retry.hidden = false;
    }
}
try {
    updateTimeDisplay();
    if (initScene()) {
        initUI();
        animate();
        retry.onclick = load;
        load();
    }
} catch {
    document.documentElement.classList.add('static-mode');
    document.querySelector('main').hidden = true;
    document.getElementById('controls').hidden = true;
    document.getElementById('share-view').hidden = true;
    document.getElementById('static-observations').hidden = false;
}
