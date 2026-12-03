import * as THREE from 'three';
import { seededRandom } from './factories.js';

// A repeatable granulation tile. Red is distance to the cell boundary,
// green identifies the granule and blue carries a coarser active-region field.
function photosphereTile() {
    const size = 256,
        cells = 24,
        random = seededRandom(6265);
    const centers = Array.from({ length: cells * cells }, () => [
        0.12 + 0.76 * random(),
        0.12 + 0.76 * random(),
        random(),
    ]);
    const samples = new Uint8Array(size * size * 4);
    const wrap = (x, n) => ((x % n) + n) % n;
    for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
            const u = (x / size) * cells,
                v = (y / size) * cells,
                i = Math.floor(u),
                j = Math.floor(v);
            let nearest = 9,
                second = 9,
                shade = 0;
            for (let dy = -1; dy <= 1; dy++)
                for (let dx = -1; dx <= 1; dx++) {
                    const c = centers[wrap(j + dy, cells) * cells + wrap(i + dx, cells)];
                    const d = (i + dx + c[0] - u) ** 2 + (j + dy + c[1] - v) ** 2;
                    if (d < nearest) {
                        second = nearest;
                        nearest = d;
                        shade = c[2];
                    } else second = Math.min(d, second);
                }
            const k = (y * size + x) * 4;
            samples[k] = 255 * Math.min(1, (Math.sqrt(second) - Math.sqrt(nearest)) * 2.5);
            samples[k + 1] = shade * 255;
            const a = (x / size) * 2 * Math.PI,
                b = (y / size) * 2 * Math.PI;
            samples[k + 2] =
                128 +
                38 * Math.sin(a + 1.2 * Math.sin(b)) +
                32 * Math.cos(2 * b - Math.sin(2 * a)) +
                17 * Math.sin(3 * a + 2 * b);
            samples[k + 3] = 255;
        }
    const t = new THREE.DataTexture(samples, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
}
export function createSun(radius) {
    const phase = { value: 0 };
    const material = new THREE.ShaderMaterial({
        uniforms: { cells: { value: photosphereTile() }, phase },
        vertexShader: `
            varying vec3 sphere,n,v;
            void main() {
                sphere=normalize(position);
                n=normalMatrix*normal;
                vec4 p=modelViewMatrix*vec4(position,1.);
                v=-p.xyz;
                gl_Position=projectionMatrix*p;
            }`,
        fragmentShader: `
            varying vec3 sphere,n,v;
            uniform sampler2D cells;
            uniform float phase;
            vec3 field(vec3 p,vec3 w) {
                return texture2D(cells,p.yz).rgb*w.x+texture2D(cells,p.zx).rgb*w.y+texture2D(cells,p.xy).rgb*w.z;
            }
            float spot(vec3 p,vec3 center,float radius) {
                return 1.-smoothstep(radius*.45,radius,length(p-normalize(center)));
            }
            void main(){
                vec3 p=normalize(sphere), w=pow(abs(p),vec3(6.)); w/=w.x+w.y+w.z;
                float region=field(p*.73+.03*sin(phase),w).b;
                vec3 flow=.018*sin(p.zxy*13.+phase+region*3.);
                vec3 granules=field((p+flow)*3.5,w);
                float mu=clamp(dot(normalize(n),normalize(v)),0.,1.);
                float activity=0.;
                activity+=spot(p,vec3(.79,.23,.49),.048)+.68*spot(p,vec3(.81,.21,.46),.020);
                activity+=spot(p,vec3(-.35,-.30,.88),.036)+.55*spot(p,vec3(-.38,-.31,.84),.016);
                activity+=spot(p,vec3(-.72,.39,-.59),.031)+.72*spot(p,vec3(.53,-.19,-.82),.022);
                float convect=.38+.43*granules.r+.18*granules.g+.24*region;
                vec3 core=vec3(1.10,.80,.41)*convect;
                vec3 rim=vec3(.82,.27,.049)*convect;
                vec3 rgb=mix(rim,core,pow(mu,.56))*(1.-.82*min(1.,activity));
                gl_FragColor=vec4(rgb,1.);
                #include <colorspace_fragment>
            }`,
    });
    const sun = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), material);
    const glow = document.createElement('canvas');
    glow.width = glow.height = 256;
    const ctx = glow.getContext('2d'),
        g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [r, c] of [
        [0, 'rgba(255,185,95,.08)'],
        [0.38, 'rgba(255,194,102,.10)'],
        [0.46, 'rgba(255,178,84,.24)'],
        [0.5, 'rgba(255,171,77,.16)'],
        [0.58, 'rgba(255,145,55,.063)'],
        [0.78, 'rgba(235,128,56,.02)'],
        [1, 'rgba(228,119,51,0)'],
    ])
        g.addColorStop(r, c);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const map = new THREE.CanvasTexture(glow);
    map.colorSpace = THREE.SRGBColorSpace;
    const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        }),
    );
    halo.scale.setScalar(radius * 4.3);
    sun.add(halo);
    // Fine bundles of arching prominence threads, anchored at both ends.
    const random = seededRandom(717),
        vertices = [];
    for (let i = 0; i < 11; i++) {
        const lon = i * 2.4,
            lat = 0.13 + 0.39 * random();
        const center = new THREE.Vector3(
            Math.cos(lon) * Math.cos(lat),
            Math.sin(i % 2 ? lat : -lat),
            Math.sin(lon) * Math.cos(lat),
        );
        const east = new THREE.Vector3(-Math.sin(lon), 0, Math.cos(lon));
        const north = new THREE.Vector3().crossVectors(center, east).normalize();
        const height = 0.027 + 0.066 * random(),
            width = 0.028 + 0.051 * random();
        for (let strand = 0; strand < 9; strand++) {
            let last;
            for (let step = 0; step <= 26; step++) {
                const a = (step / 26) * Math.PI,
                    s = strand / 8;
                const point = center
                    .clone()
                    .addScaledVector(east, width * (0.72 + 0.28 * s) * Math.cos(a))
                    .addScaledVector(north, (s - 0.5) * 0.022 + 0.016 * Math.sin(2 * a + i))
                    .normalize()
                    .multiplyScalar(radius * (0.998 + height * (0.74 + 0.26 * s) * Math.sin(a)));
                if (last) {
                    vertices.push(...last.toArray(), ...point.toArray());
                }
                last = point;
            }
        }
    }
    const arcs = new THREE.BufferGeometry();
    arcs.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    const prominence = new THREE.ShaderMaterial({
        uniforms: { radius: { value: radius } },
        vertexShader: `
            uniform float radius;
            varying float impact;
            void main(){
                vec3 p = (modelViewMatrix*vec4(position,1.)).xyz;
                // Distance of this ray from the apparent centre of the Sun.
                impact = length(cross(normalize(p),modelViewMatrix[3].xyz))/radius;
                gl_Position = projectionMatrix*vec4(p,1.);
            }`,
        fragmentShader: `
            varying float impact;
            void main(){
                float limb=smoothstep(.997,1.015,impact);
                gl_FragColor=vec4(.86,.25,.065,limb*.33);
                #include <colorspace_fragment>
            }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    sun.add(new THREE.LineSegments(arcs, prominence));
    return sun;
}
