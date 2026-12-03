import * as THREE from 'three';
import { makeJovianShadows } from './jovian-shadows.js';
import { addAtmosphere } from './factories.js';
import { AU_KM, parentGravity, satelliteStates } from './satellite-orbits.js';

const jupiterModel = '位置由 L1.2 伽利略卫星模型计算；地貌来自旅行者号与伽利略号镶嵌图。';
const tablesModel = '位置插值自 JPL Horizons 的母星中心轨道根数。';
const jupiterMaps = 'https://astrogeology.usgs.gov/search/map/jupiter-voyager-and-galileo-global-mosaics';
const catalogue = [
    {
        name: 'Io', name_cn: '木卫一', parent: 'Jupiter', radius: 1821.49, distanceKm: 421800,
        orbital_period: 1.769138, color: 0xd2b579, modelNote: jupiterModel, sourceUrl: jupiterMaps,
        description: '木星的潮汐挤压为内部供热。黄色硫质平原间，黑暗火口与环形喷发沉积记录着剧烈的火山活动。',
    },
    {
        name: 'Europa', name_cn: '木卫二', parent: 'Jupiter', radius: 1560.8, distanceKm: 671100,
        orbital_period: 3.551181, color: 0xd6c7b0, modelNote: 'L1.2 轨道模型。冰壳明暗取自航天器镶嵌图，裂带采用示意暖色。',
        sourceUrl: 'https://astrogeology.usgs.gov/search/map/europa_voyager_galileo_ssi_global_mosaic_500m',
        description: '低撞击坑密度的冰壳上布满相交的长裂带。磁场与地质证据表明冰层下很可能存在全球液态海洋。',
    },
    {
        name: 'Ganymede', name_cn: '木卫三', parent: 'Jupiter', radius: 2631.2, distanceKm: 1070400,
        orbital_period: 7.154553, color: 0x958c80, modelNote: jupiterModel, sourceUrl: jupiterMaps,
        description: '太阳系最大的卫星拥有自身磁场。暗色古老地形与较明亮的沟槽带并置，展示了冰壳的变形历史。',
    },
    {
        name: 'Callisto', name_cn: '木卫四', parent: 'Jupiter', radius: 2410.3, distanceKm: 1882700,
        orbital_period: 16.689018, color: 0x887f74, modelNote: jupiterModel, sourceUrl: jupiterMaps,
        description: '冰岩混合的古老表面布满撞击坑。明亮的年轻撞击痕迹散落在暗色背景上，部分撞击形成多环盆地。',
    },
    {
        name: 'Titan', name_cn: '土卫六', parent: 'Saturn', radius: 2574.76, distanceKm: 1221870,
        orbital_period: 15.945421, color: 0xdeb178, modelNote: tablesModel + '橙色霾层是可见光外观的示意模型。',
        sourceUrl: 'https://science.nasa.gov/saturn/moons/titan/',
        description: '富氮大气中的光化学霾遮蔽了地表。卡西尼号用雷达和红外观察到沙丘，以及由液态甲烷、乙烷组成的湖海。',
    },
    {
        name: 'Triton', name_cn: '海卫一', parent: 'Neptune', radius: 1352.6, distanceKm: 354760,
        orbital_period: 5.876854, color: 0xc5beb6, modelNote: tablesModel + '表面取自旅行者二号；斜纹表示影像缺测区。',
        sourceUrl: 'https://science.nasa.gov/resource/map-of-triton/',
        description: '海卫一沿着与海王星自转相反的方向公转。旅行者二号飞越时拍到了南极冰层、条状暗迹和羽状喷流。',
    },
];

const parentRadii = { Jupiter: 71492, Saturn: 60268, Neptune: 24764 };
const loader = new THREE.TextureLoader();
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;
const segments = 96;
const rotation = new THREE.Matrix4();
const towardsParent = new THREE.Vector3(), pole = new THREE.Vector3(), east = new THREE.Vector3();
const velocity = new THREE.Vector3(), relative = new THREE.Vector3(), heliocentric = new THREE.Vector3();
const periapsis = new THREE.Vector3(), transverse = new THREE.Vector3();

function surfaceMaterial(data, sunDirection) {
    return new THREE.ShaderMaterial({
        uniforms: {
            sunlight: { value: sunDirection }, sunlightFraction: { value: 1 },
            base: { value: new THREE.Color(data.color) }, atlas: { value: white }, mapped: { value: 0 },
        },
        defines: data.name === 'Titan' ? { TITAN_HAZE: 1 } : {},
        vertexShader: `
            varying vec3 n, eye, localNormal;
            varying vec2 tex;
            void main(){
                tex = uv; localNormal = normal; n = normalMatrix * normal;
                vec4 p = modelViewMatrix * vec4(position, 1.);
                eye = -p.xyz; gl_Position = projectionMatrix * p;
            }`,
        fragmentShader: `
            varying vec3 n, eye, localNormal;
            varying vec2 tex;
            uniform vec3 sunlight, base;
            uniform float sunlightFraction, mapped;
            uniform sampler2D atlas;
            void main(){
                vec3 N = normalize(n), L = normalize(mat3(viewMatrix)*sunlight), V = normalize(eye);
                float mu = dot(N,L);
                vec3 albedo = mix(base,texture2D(atlas,tex).rgb,mapped);
                float illumination = pow(max(mu,0.),0.77);
                vec3 color = albedo * (0.024 + 1.17 * illumination * sunlightFraction);
                #ifdef TITAN_HAZE
                float lat=normalize(localNormal).y;
                float bands=.025*sin(10.*lat+.4)+.015*cos(19.*lat);
                float polar=smoothstep(.45,.88,abs(lat));
                float limb=pow(1.-max(dot(N,V),0.),2.5);
                vec3 ochre=mix(vec3(.74,.41,.15),vec3(.55,.36,.19),polar)+bands;
                float day=smoothstep(-.13,.32,mu);
                color=ochre*(.023+sunlightFraction*(.16*day+.88*illumination));
                color += vec3(.48,.59,.63)*limb*day*sunlightFraction*.48;
                #endif
                gl_FragColor=vec4(color,1.);
                #include <colorspace_fragment>
            }`,
    });
}

export function createSatellites(scene, planets) {
    const shadows = makeJovianShadows(planets.find(planet => planet.data.name === 'Jupiter'));
    let shadowIndex = 0;
    return catalogue.map(item => {
        const data = { ...item, kind: 'moon' };
        const parent = planets.find(planet => planet.data.name === data.parent);
        const parentRadius = parent.mesh.geometry.parameters.radius;
        // All satellite distances within a system use the same linear factor.
        const scale = 0.4 * parentRadius / parentRadii[data.parent];
        const radius = parentRadius * Math.pow(data.radius / parentRadii[data.parent], 0.62);
        const pivot = new THREE.Object3D(), sunDirection = new THREE.Vector3(1, 0, 0);
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 40), surfaceMaterial(data, sunDirection));
        if (data.name === 'Titan') addAtmosphere(mesh, 0.026, 0xc8d6d9, sunDirection);
        pivot.add(mesh);
        scene.add(pivot);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(segments * 3), 3));
        const orbit = new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({
            color: 0x9bacae, transparent: true, opacity: 0.31, depthWrite: false,
        }));
        orbit.visible = false;
        scene.add(orbit);
        const orbitRadius = data.distanceKm * scale;
        return { data, pivot, mesh, surface: { sunDirection }, orbit, orbitRadius, radius, parent, scale,
            jovianShadow: data.parent === 'Jupiter' ? { screen: shadows, index: shadowIndex++ } : null,
            systemExtent: orbitRadius * 1.05 + radius, state: null, orbitEpoch: null,
            near: false, pending: false, retryAt: 0, texture: null };
    });
}

// No map downloads in the distant solar-system view. A missed texture retains
// the neutral surface, and an in-flight request never resurrects an old LOD.
export function setSatelliteDetail(body, near) {
    body.near = near;
    if (body.data.name === 'Titan') return;
    const uniforms = body.mesh.material.uniforms;
    if (!near) {
        if (body.texture) {
            uniforms.atlas.value = white;
            uniforms.mapped.value = 0;
            body.texture.dispose();
            body.texture = null;
        }
        return;
    }
    if (body.texture || body.pending || performance.now() < body.retryAt) return;
    body.pending = true;
    const url = new URL('../textures/satellites/' + body.data.name + '.webp', import.meta.url);
    loader.load(url.href, texture => {
        body.pending = false;
        if (!body.near) { texture.dispose(); return; }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.anisotropy = 4;
        body.texture = texture;
        uniforms.atlas.value = texture;
        uniforms.mapped.value = 1;
    }, undefined, () => { body.pending = false; body.retryAt = performance.now() + 15000; });
}

// Fraction of the solar disk visible from the satellite centre. Use physical
// radii and distances here, independently of the exaggeration in the scene.
function solarVisibility(body, radiusKm, sunKm, separationCosine) {
    const sun = Math.asin(695700 / sunKm), planet = Math.asin(parentRadii[body.data.parent] / radiusKm);
    if (separationCosine < Math.cos(planet + sun)) return 1;
    const d = Math.acos(THREE.MathUtils.clamp(separationCosine, -1, 1));
    if (d <= planet - sun) return 0;
    const angle = cosine => Math.acos(THREE.MathUtils.clamp(cosine, -1, 1));
    const a = angle((d*d + sun*sun - planet*planet)/(2*d*sun));
    const b = angle((d*d + planet*planet - sun*sun)/(2*d*planet));
    const chord = Math.sqrt(Math.max(0, (-d+sun+planet)*(d+sun-planet)*(d-sun+planet)*(d+sun+planet)));
    return THREE.MathUtils.clamp(1 - (sun*sun*a + planet*planet*b - chord/2)/(Math.PI*sun*sun), 0, 1);
}

function traceOrbit(body) {
    const state = body.state;
    if (!state) return;
    relative.set(state.x, state.y, state.z);
    velocity.set(state.vx, state.vy, state.vz);
    const radius = relative.length();
    pole.crossVectors(relative, velocity);
    periapsis.crossVectors(velocity, pole).divideScalar(parentGravity[body.data.parent])
        .addScaledVector(relative, -1 / radius);
    const e = periapsis.length();
    const axis = 1 / (2 / radius - velocity.lengthSq() / parentGravity[body.data.parent]);
    if (e < 0.00001) periapsis.copy(relative);
    periapsis.normalize(); pole.normalize();
    transverse.crossVectors(pole, periapsis);
    const points = body.orbit.geometry.attributes.position;
    for (let i = 0; i < segments; i++) {
        const angle = i * 2*Math.PI / segments;
        const x = axis * (Math.cos(angle)-e) * body.scale;
        const y = axis * Math.sqrt(1-e*e) * Math.sin(angle) * body.scale;
        points.setXYZ(i, periapsis.x*x + transverse.x*y, periapsis.y*x + transverse.y*y, periapsis.z*x + transverse.z*y);
    }
    points.needsUpdate = true;
    body.orbit.geometry.computeBoundingSphere();
}

export function setSatelliteOrbits(bodies, parentName) {
    for (const body of bodies) {
        const visible = body.data.parent === parentName;
        if (visible && !body.orbit.visible) traceOrbit(body);
        body.orbit.visible = visible;
    }
}

export function updateSatellites(bodies, time) {
    if (!bodies.length) return;
    const states = satelliteStates(time), epoch = Math.floor(time.tt);
    for (const body of bodies) {
        const state = states[body.data.name], parent = body.parent;
        body.state = state;
        relative.set(state.x, state.y, state.z);
        velocity.set(state.vx, state.vy, state.vz);
        const radiusKm = relative.length();
        body.data.parentDistanceKm = radiusKm;
        body.pivot.position.copy(parent.pivot.position).addScaledVector(relative, body.scale);
        body.orbit.position.copy(parent.pivot.position);
        towardsParent.copy(relative).multiplyScalar(-1 / radiusKm);
        pole.crossVectors(relative, velocity).normalize();
        // IAU north on Triton is opposite its retrograde angular momentum.
        if (body.data.name === 'Triton') pole.negate();
        east.crossVectors(towardsParent, pole).normalize();
        rotation.makeBasis(towardsParent, pole, east);
        body.pivot.quaternion.setFromRotationMatrix(rotation);
        heliocentric.copy(parent.pivot.position).normalize().multiplyScalar(parent.data.currentAU * AU_KM).add(relative);
        const sunKm = heliocentric.length();
        body.data.currentAU = sunKm / AU_KM;
        const light = body.surface.sunDirection.copy(heliocentric).multiplyScalar(-1/sunKm);
        const sunlight = solarVisibility(body, radiusKm, sunKm, light.dot(towardsParent));
        body.mesh.material.uniforms.sunlightFraction.value = sunlight;
        body.data.sunlightFraction = sunlight;
        if (body.jovianShadow) {
            const { screen, index } = body.jovianShadow;
            const eq = parentRadii.Jupiter;
            if (index === 0) {
                screen.sun.copy(parent.pivot.position).normalize().negate();
                screen.sunSlope.value = 695700 / (parent.data.currentAU * AU_KM);
                screen.mesh.visible = false;
            }
            screen.moons[index].set(relative.x / eq, relative.y / eq, relative.z / eq, body.data.radius / eq);
            const towardsSun = relative.dot(screen.sun);
            const miss = Math.sqrt(Math.max(0, radiusKm * radiusKm - towardsSun * towardsSun));
            if (towardsSun > 0 && miss < eq + body.data.radius + towardsSun * screen.sunSlope.value)
                screen.mesh.visible = true;
        }
        if (body.mesh.children[0]) body.mesh.children[0].visible = sunlight > .01;
        if (body.orbit.visible && epoch !== body.orbitEpoch) { traceOrbit(body); body.orbitEpoch = epoch; }
    }
}
