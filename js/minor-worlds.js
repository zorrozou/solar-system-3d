import * as THREE from 'three';
import { astronomyTime } from './ephemeris.js';
import { minorState } from './minor-orbits.js';
import { vestaFigure } from './minor-figure-data.js';

export { createMainBelt, updateMainBelt } from './main-belt.js';

const DEG = Math.PI / 180;
const SOLAR_GM = 0.0002959122082855911; // AU³/day²
const loader = new THREE.TextureLoader();
const models = [
    {name: 'Ceres', name_cn: '谷神星', kind: 'dwarf', radius: 469.7, distance_from_sun: 2.77,
        orbital_period: 1680, rotation_period: 9.07417 / 24, moons: 0,
        description: '火星与木星之间最大的天体。奥卡托撞击坑内的浅色盐类沉积物，让暗色表面出现几处醒目的亮斑。',
        modelNote: 'NASA 三维模型的表面色彩图与法线图；轨道位置取自 JPL Horizons。',
        sourceUrl: 'https://science.nasa.gov/resource/ceres-3d-model/', sourceLabel: 'NASA · 谷神星模型',
        color: 0x777771, pole: [291.418, 66.764], prime: 170.650, spin: 952.1532},
    {name: 'Vesta', name_cn: '灶神星', kind: 'asteroid', radius: 262.7, distance_from_sun: 2.36,
        orbital_period: 1330, rotation_period: 5.34213 / 24, moons: 0,
        description: '一颗有分层内部结构的主带小行星。南极附近的雷亚希尔维亚撞击盆地改变了它的轮廓。',
        modelNote: 'NASA 模型的三维轮廓、明暗纹理与法线；影像保留了拍摄时的部分阴影。',
        sourceUrl: 'https://science.nasa.gov/resource/vesta-3d-model/', sourceLabel: 'NASA · 灶神星模型',
        color: 0x9e9486, pole: [309.03, 42.23], prime: 285.39, spin: 1617.3329428},
    {name: 'Haumea', name_cn: '妊神星', kind: 'dwarf', radius: 798, distance_from_sun: 43.1,
        orbital_period: 103000, rotation_period: 3.9154 / 24, moons: 2,
        description: '不到四小时便自转一周。掩星观测约束了三轴外形，并揭示出一圈与赤道接近共面的窄环。',
        modelNote: '外形和环采用掩星模型。表面色调与自转初相为示意。',
        sourceUrl: 'https://doi.org/10.1038/nature24051', sourceLabel: 'Ortiz 等 · 妊神星掩星观测',
        color: 0xd3d5d5, pole: [285.1, -10.6]},
    {name: 'Makemake', name_cn: '鸟神星', kind: 'dwarf', radius: 715, distance_from_sun: 45.6,
        orbital_period: 112000, rotation_period: 22.5 / 24, moons: 1,
        description: '海王星外的红色冰世界。光谱揭示了甲烷冰，遥远的表面目前仍缺少可分辨地貌的全球图。',
        modelNote: '颜色参照观测，自转朝向、明暗分布和轮廓为示意。',
        sourceUrl: 'https://science.nasa.gov/dwarf-planets/makemake/', sourceLabel: 'NASA · 鸟神星',
        color: 0xc49986},
    {name: 'Eris', name_cn: '阋神星', kind: 'dwarf', radius: 1163, distance_from_sun: 67.9,
        orbital_period: 205000, rotation_period: 15.7859, moons: 1,
        description: '明亮冰面所在的世界，沿倾斜而狭长的轨道运行。长期测光显示，它的自转与卫星阋卫一的公转接近同步。',
        modelNote: '亮色冰面为示意，地表尚无清晰全球影像。公转位置来自 JPL，自转周期来自测光研究。',
        sourceUrl: 'https://doi.org/10.3847/PSJ/acdd5f', sourceLabel: 'Planetary Science Journal · 阋神星自转',
        color: 0xe0e2e4},
];

function bodyOrientation(pivot, pole) {
    if (!pole) return;
    const alpha = pole[0] * DEG, delta = pole[1] * DEG;
    // ICRF to ecliptic J2000, then Y-up scene coordinates.
    const epsilon = 23.439291111 * DEG;
    function toScene(x, y, z) {
        return new THREE.Vector3(x, z * Math.cos(epsilon) - y * Math.sin(epsilon),
            -y * Math.cos(epsilon) - z * Math.sin(epsilon));
    }
    const north = toScene(Math.cos(alpha) * Math.cos(delta), Math.sin(alpha) * Math.cos(delta), Math.sin(delta));
    const zero = toScene(-Math.sin(alpha), Math.cos(alpha), 0);
    const east = zero.clone().cross(north);
    pivot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(zero, north, east));
}

function vestaShape(radius) {
    const {width, height, xyz} = vestaFigure;
    const bytes = Uint8Array.from(atob(xyz), c => c.charCodeAt(0));
    const samples = new DataView(bytes.buffer);
    const shape = new THREE.SphereGeometry(radius, width, height);
    const positions = shape.attributes.position;
    for (let i = 0; i < positions.count; i++) {
        const k = 6 * i, scale = radius / 32767;
        positions.setXYZ(i, samples.getInt16(k, true) * scale,
            samples.getInt16(k + 2, true) * scale, samples.getInt16(k + 4, true) * scale);
    }
    shape.computeVertexNormals();
    // Join the seam normals of the cylindrical map and the duplicated poles.
    const normals = shape.attributes.normal;
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let y = 0; y <= height; y++) {
        const start = y * (width + 1), end = start + width;
        if (y === 0 || y === height) {
            a.set(0, 0, 0);
            for (let i = start; i <= end; i++) a.add(b.fromBufferAttribute(normals, i));
            a.normalize();
            for (let i = start; i <= end; i++) normals.setXYZ(i, a.x, a.y, a.z);
        } else {
            a.fromBufferAttribute(normals, start).add(b.fromBufferAttribute(normals, end)).normalize();
            normals.setXYZ(start, a.x, a.y, a.z);
            normals.setXYZ(end, a.x, a.y, a.z);
        }
    }
    shape.rotateY(0.62); // Map's zero-longitude seam to local +X.
    return shape;
}

const NEAR_SETTLE_MS = 120;
const FAR_RELEASE_MS = 900;
const RETRY_DELAY_MS = 20000;

function disposePair(pair) {
    if (pair) for (const texture of pair) texture.dispose();
}

function requestDawnPair(world) {
    const detail = world.dawnDetail;
    detail.loading = true;
    const folder = new URL('../textures/minor/', import.meta.url);
    const stem = world.data.name.toLowerCase();
    const requests = ['color', 'normal'].map(key =>
        loader.loadAsync(new URL(stem + '-' + key + '.webp', folder).href));
    Promise.allSettled(requests).then(results => {
        detail.loading = false;
        const decoded = results.filter(item => item.status === 'fulfilled').map(item => item.value);
        if (decoded.length === 2 && (detail.near || detail.releaseTimer !== null)) {
            decoded[0].colorSpace = THREE.SRGBColorSpace;
            // Binding happens only on a new selection/distance check in the frame loop.
            detail.pair = decoded;
        } else {
            disposePair(decoded);
            if (decoded.length !== 2) detail.retryAt = performance.now() + RETRY_DELAY_MS;
        }
    });
}

export function setMinorDetail(world, near) {
    const detail = world.dawnDetail;
    if (!detail) return;
    const material = world.mesh.material;
    const now = performance.now();
    if (detail.near !== near) {
        detail.near = near;
        clearTimeout(detail.releaseTimer);
        detail.releaseTimer = null;
        if (!near) {
            if (material.map) {
                material.map = material.normalMap = null;
                material.color.set(world.model.color);
                material.needsUpdate = true;
            }
            // A quick move away and back reuses both decoded images and their GPU textures.
            detail.releaseTimer = setTimeout(() => {
                disposePair(detail.pair);
                detail.pair = null;
                detail.releaseTimer = null;
            }, FAR_RELEASE_MS);
            return;
        }
        detail.readyAt = now + NEAR_SETTLE_MS;
        detail.retryAt = 0;
    }
    if (!near) return;
    if (detail.pair) {
        if (!material.map) {
            [material.map, material.normalMap] = detail.pair;
            material.color.set(0xffffff);
            material.normalScale.setScalar(world.data.name === 'Vesta' ? 0.68 : 0.78);
            material.needsUpdate = true;
        }
    } else if (!detail.loading && now >= detail.readyAt && now >= detail.retryAt) {
        requestDawnPair(world);
    }
}

function minorSurface(model, radius) {
    const dawn = model.name === 'Ceres' || model.name === 'Vesta';
    const shape = model.name === 'Vesta' ? vestaShape(radius) : new THREE.SphereGeometry(radius, 72, 48);
    const material = new THREE.MeshPhongMaterial({color: model.color, specular: 0x040404, shininess: 6});
    const mesh = new THREE.Mesh(shape, material);
    if (model.name === 'Ceres') {
        shape.rotateY(Math.PI);
        mesh.scale.y = 0.924;
    }
    if (model.name === 'Haumea') mesh.scale.set(1, 513 / 1161, 852 / 1161);
    if (!dawn) {
        // Low-contrast surface tones convey a light curve without inventing mapped craters.
        const normals = shape.attributes.normal, colors = [];
        for (let i = 0; i < normals.count; i++) {
            const x = normals.getX(i), y = normals.getY(i), z = normals.getZ(i);
            const tone = 0.95 + 0.026 * Math.sin(4.4 * x - y + 2.6 * z) + 0.018 * Math.cos(7 * z + 3 * y - 2 * x);
            colors.push(tone, tone, tone);
        }
        shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        material.vertexColors = true;
        // Size and colour are constrained better than the surface maps. Accentuate
        // fine frost tones without drawing fictional landforms.
        material.onBeforeCompile = shader => {
            shader.vertexShader = 'varying vec3 frostLocal;\n' +
                shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfrostLocal = normal;');
            shader.fragmentShader = 'varying vec3 frostLocal;\n' + shader.fragmentShader.replace(
                '#include <color_fragment>', `#include <color_fragment>
                vec3 fp = normalize(frostLocal);
                float mottling = sin(11.0*fp.y + 2.6*sin(fp.z*5.3)) * sin(8.0*fp.x - 3.0*fp.z);
                float grain = sin(dot(fp,vec3(123.,93.,71.))) * sin(dot(fp,vec3(-61.,117.,153.)));
                diffuseColor.rgb *= 1.0 + 0.018*mottling + 0.009*grain;`);
        };
    }
    return mesh;
}

export function createMinorWorlds() {
    return models.map(model => {
        const bodyRadius = Math.max(0.39, 1.25 * (model.radius / 6371) ** 0.53);
        const pivot = new THREE.Group();
        const mesh = minorSurface(model, bodyRadius);
        bodyOrientation(pivot, model.pole);
        pivot.add(mesh);
        let radius = bodyRadius;
        if (model.name === 'Haumea') {
            const ring = new THREE.Mesh(new THREE.RingGeometry(bodyRadius * 2252 / 1161, bodyRadius * 2322 / 1161, 144),
                new THREE.MeshBasicMaterial({color: 0xb6ac9c, transparent: true, opacity: 0.56,
                    side: THREE.DoubleSide, depthWrite: false}));
            ring.rotation.x = Math.PI / 2;
            pivot.add(ring);
            radius *= 2322 / 1161;
        }
        const orbit = new THREE.LineLoop(new THREE.BufferGeometry(),
            new THREE.LineBasicMaterial({color: 0x506063, transparent: true, opacity: 0.38}));
        const {color, pole, prime, spin, ...data} = model;
        const dawnDetail = model.name === 'Ceres' || model.name === 'Vesta' ?
            {near: false, pair: null, loading: false, releaseTimer: null, readyAt: 0, retryAt: 0} : null;
        return {pivot, mesh, data, model, radius, orbit, dawnDetail, orbitMonth: NaN,
            surface: {sunDirection: new THREE.Vector3()}};
    });
}

function updateOrbit(line, state) {
    const r = new THREE.Vector3(state.x, state.y, state.z);
    const v = new THREE.Vector3(state.vx, state.vy, state.vz);
    const h = r.clone().cross(v);
    const u = v.clone().cross(h).divideScalar(SOLAR_GM).sub(r.clone().normalize());
    const eccentricity = u.length();
    u.normalize();
    const transverse = h.clone().normalize().cross(u);
    const p = h.lengthSq() / SOLAR_GM, points = [];
    for (let i = 0; i < 192; i++) {
        const theta = i * 2 * Math.PI / 192;
        const radius = 10 + 30 * p / (1 + eccentricity * Math.cos(theta));
        points.push(u.clone().multiplyScalar(radius * Math.cos(theta)).addScaledVector(transverse, radius * Math.sin(theta)));
    }
    line.geometry.setFromPoints(points);
    line.geometry.computeBoundingSphere();
}

export function updateMinorWorlds(worlds, ms) {
    const time = astronomyTime(ms);
    const orbitMonth = Date.UTC(time.date.getUTCFullYear(), time.date.getUTCMonth(), 1, 12);
    for (const world of worlds) {
        const {data, model} = world;
        const state = minorState(data.name, ms);
        world.pivot.position.set(state.x, state.y, state.z).multiplyScalar(30 + 10 / state.au);
        data.currentAU = state.au;
        world.surface.sunDirection.copy(world.pivot.position).negate().normalize();
        const spin = model.spin || 360 / data.rotation_period;
        world.mesh.rotation.y = ((model.prime || 0) + (time.tt * spin) % 360) * DEG;
        if (world.orbitMonth !== orbitMonth) {
            updateOrbit(world.orbit, minorState(data.name, orbitMonth));
            world.orbitMonth = orbitMonth;
        }
    }
}
