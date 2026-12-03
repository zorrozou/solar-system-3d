// 场景初始化：scene / camera / renderer / controls / 光照 / 星空 / 太阳
// 调用后 STATE 中的核心对象都已创建，但行星和月球还未加载（由 bodies.js 异步加载）

import * as THREE from 'three';
import { OrbitControls } from '../lib/OrbitControls.module.js';
import { registerTarget } from './tracking.js';
import { STATE } from './state.js';
import { seededRandom } from './factories.js';

import { createSun } from './sun.js';

export function initScene() {
    if (typeof THREE === 'undefined') {
        document.getElementById('loading').textContent = 'THREE 未定义';
        return false;
    }

    // ---- 场景与相机 ----
    STATE.scene = new THREE.Scene();
    STATE.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 30000);
    STATE.camera.position.set(26, 52, 98);

    // ---- 渲染器 ----
    STATE.renderer = new THREE.WebGLRenderer({ antialias: true });
    STATE.renderer.setSize(window.innerWidth, window.innerHeight);
    STATE.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // 阴影系统已关闭（PointLight 阴影开销大且效果不明显）
    STATE.renderer.shadowMap.enabled = false;
    STATE.renderer.shadowMap.type = THREE.PCFShadowMap;
    document.getElementById('canvas-container').appendChild(STATE.renderer.domElement);

    // ---- 控制器 ----
    STATE.controls = new OrbitControls(STATE.camera, STATE.renderer.domElement);
    STATE.controls.enableDamping = true;
    STATE.controls.dampingFactor = 0.08;
    STATE.controls.rotateSpeed = 0.8;
    STATE.controls.minDistance = 5;
    STATE.controls.maxDistance = 15000;

    STATE.controls.addEventListener('start', function () {
        STATE.isDragging = true;
        STATE.isFlying = false;
    });
    STATE.controls.addEventListener('end', function () {
        STATE.isDragging = false;
        if (STATE.trackTarget) {
            STATE.trackOffset = STATE.camera.position.clone().sub(STATE.trackTarget.position);
        }
    });

    // ---- 光照 ----
    STATE.renderer.setClearColor(0x060910);
    STATE.scene.add(new THREE.AmbientLight(0xc1c9da, 0.038));
    // Keep exposure comparable across compressed orbital distances, independent of scale.
    const sunLight = new THREE.PointLight(0xfff8ed, 3.6, 0, 0);
    STATE.scene.add(sunLight);

    // ---- 星空（10000 颗，多色） ----
    const sGeo = new THREE.BufferGeometry();
    const sPos = [];
    const sColors = [];
    const random=seededRandom(112358);
    for (let i=0;i<6200;i++) {
        const radius=6000+random()*2400;
        const lon=random()*2*Math.PI;
        let z=2*random()-1;
        if(i<2300) z=(random()+random()+random()-1.5)*.25;
        const c=Math.sqrt(1-z*z), x=c*Math.cos(lon), y=c*Math.sin(lon);
        sPos.push(radius*x,radius*(.46*y+.888*z),radius*(.888*y-.46*z));
        const brightness=.08+.62*random()**4, hue=random();
        sColors.push(brightness*(hue>.8?.74:1),brightness*.91,brightness*(hue<.15?.73:1));
    }
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    sGeo.setAttribute('color', new THREE.Float32BufferAttribute(sColors, 3));
    STATE.scene.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ size: 1.4, vertexColors: true, transparent:true, opacity:.82 })));

    // ---- 太阳本体 ----
    STATE.sunMesh = createSun(5);
    STATE.sunMesh.userData = {
        name: 'Sun',
        name_cn: '太阳',
        description: '太阳是太阳系的中心天体，占太阳系总质量的99.86%',
        radius: 695700,
        rotation_period: 25.4,
    };
    STATE.scene.add(STATE.sunMesh);

    // ---- 太阳标签 ----
    STATE.sunLabel = registerTarget(STATE.sunMesh, 5, STATE.sunMesh.userData);

    return true;
}
