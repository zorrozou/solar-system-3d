import * as THREE from 'three';
import { activityField, addCorona } from './solar-limb.js';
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
// Illustrative bipolar regions. Keep the bright arcades and the two
// photospheric footpoints in the same rotating reference frame.
function activeRegions() {
    const random = seededRandom(3457);
    return Array.from({length: 9}, (_, i) => {
        const lon = 2 * Math.PI * (i + .28 * random()) / 9;
        const lat = (.13 + .42 * random()) * (i % 2 ? 1 : -1);
        const normal = new THREE.Vector3(Math.cos(lon)*Math.cos(lat), Math.sin(lat), Math.sin(lon)*Math.cos(lat));
        const axis = new THREE.Vector3(-Math.sin(lon), 0, Math.cos(lon));
        axis.applyAxisAngle(normal, (random()-.5)*1.6);
        const across = new THREE.Vector3().crossVectors(normal, axis);
        const span = .052 + .057 * random();
        const height = .105 + .095 * random();
        return {normal, axis, across, span, height};
    });
}

export function createSun(radius) {
    const regions = activeRegions();
    const uniforms = {
        plasma: {value: activityField()}, phase: {value: 0}, pulse: {value: 0}, lens: {value: 0},
    };
    const material = new THREE.ShaderMaterial({
        uniforms: {
            ...uniforms, cells: {value: photosphereTile()},
            origins: {value: regions.map(r => r.normal)},
            poles: {value: regions.map(r => r.axis.clone().multiplyScalar(r.span))},
        },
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
            uniform highp sampler3D plasma;
            uniform float phase,pulse;
            uniform int lens;
            uniform vec3 origins[9],poles[9];
            vec3 field(vec3 p){return texture(plasma,p).rgb-.5;}
            vec3 grains(vec3 p,vec3 w) {
                return texture2D(cells,p.yz).rgb*w.x+texture2D(cells,p.zx).rgb*w.y+texture2D(cells,p.xy).rgb*w.z;
            }
            void main(){
                if(lens==2){
                    // Virtual occulter. Do not change the illumination of orbiting bodies.
                    gl_FragColor=vec4(.018,.033,.054,1.);
                    return;
                }
                float mu=clamp(dot(normalize(n),normalize(v)),0.,1.);
                vec3 p=normalize(sphere);
                vec3 w=pow(abs(p),vec3(6.)); w/=w.x+w.y+w.z;
                float t=phase+pulse;
                vec3 drift=.007*vec3(sin(t),cos(t),sin(t+1.4));
                vec3 swell=field(p*.18+drift);
                vec3 eddy=field(p*.47+swell*.063+drift);
                vec3 flow=p+.066*swell+.028*eddy;
                vec3 turbulence=field(flow*.91+.011*eddy+drift);
                flow+=.012*turbulence;
                vec3 cellsRGB=grains(flow*5.8,w);
                vec3 streaks=field(flow*2.46+drift);
                vec3 fine=field(flow*6.5+streaks*.045);
                float grain=(cellsRGB.r-.57)*.41+(cellsRGB.g-.5)*.32;
                float hot=dot(vec3(.32,.40,.25),vec3(swell.x,eddy.z,turbulence.r))
                         +.25*streaks.g+.23*fine.y+grain;
                float spots=0.,flux=0.,bright=0.;
                for(int i=0;i<9;i++){
                    vec3 d=p-origins[i];
                    if(dot(d,d)>.14) continue;
                    vec3 axis=poles[i];
                    vec3 jitter=d+.012*streaks+.009*turbulence;
                    float a=length(jitter-axis);
                    float b=length(jitter+.81*axis);
                    float radius=length(axis)*.34;
                    float umbra=min(a,b*1.56)/radius;
                    spots+=.56*(1.-smoothstep(.28,1.25,umbra))+.42*(1.-smoothstep(.31,.57,umbra));
                    flux+=max(0.,1.-length(d+.045*eddy)/.31);
                    bright+=exp(-14.*min(a,b));
                }
                // Limb darkening, a cooler penumbra and bright facular patches.
                float network=abs(turbulence.z+.45*streaks.x+.23*fine.b);
                float plage=flux*(.28+1.12*network)+bright;
                float fire=clamp(.47+hot*.94+plage*.35,0.,1.);
                vec3 rgb;
                if(lens==1){
                    // False colour emphasizes loop footpoints and fine emission threads.
                    float filaments=1.-smoothstep(.0,.13,network);
                    float emission=max(0.,.23+.69*hot+.29*filaments+.88*plage+.18*(1.-mu));
                    rgb=vec3(.006,.033,.059)+vec3(.013,.47,.53)*emission*emission;
                    rgb+=vec3(.86,.61,.51)*pow(max(0.,emission-.47),2.4);
                }else{
                    rgb=mix(vec3(.64,.052,.005),vec3(1.37,.56,.062),smoothstep(.03,.68,fire));
                    rgb+=vec3(.26,.51,.39)*smoothstep(.57,1.,fire);
                    rgb*=mix(vec3(.55,.31,.20),vec3(1.),pow(mu,.60));
                    rgb*=1.-min(.975,spots);
                    rgb+=vec3(.53,.135,.013)*exp(-21.*mu);
                }
                gl_FragColor=vec4(rgb,1.);
                #include <colorspace_fragment>
            }`,
    });
    const sun = new THREE.Mesh(new THREE.SphereGeometry(radius, 128, 88), material);
    addCorona(sun, uniforms);
    sun.prominences = prominences(radius, regions, uniforms);
    sun.add(sun.prominences);
    return sun;
}

// Tapered 3D ribbons, each with two buried endpoints. The vertex shader
// opens the ribbon across the eye ray; the disk hides its far side.
function prominences(radius, regions, uniforms) {
    const random = seededRandom(717);
    const points = [], tangents = [], params = [], indices = [];
    const steps = 36;
    for (const {normal, axis, across, span, height} of regions) {
        for (let i=0; i<18; i++) {
            const size = .54 + .58*random();
            const tilt = random()-.5;
            const seed = random()*Math.PI*2;
            const skew = (random()-.5)*.066;
            function curve(u) {
                const a = u * Math.PI, arch = Math.sin(a);
                const wave = Math.sin(a*3+seed)*.008 + Math.sin(7*a+seed)*.003;
                return normal.clone()
                    .addScaledVector(axis, span*(size*Math.cos(a)+.28*arch))
                    .addScaledVector(across, skew + arch*(.098*tilt+wave+.022*Math.sin(a*2+size)))
                    .normalize().multiplyScalar(radius*(.994+arch*(height*size+wave)));
            }
            for(let step=0;step<=steps;step++){
                const u=step/steps;
                const p=curve(u), tangent=curve(u+.002).sub(curve(u-.002)).normalize();
                const k=points.length/3;
                for(const edge of [-1,1]){
                    points.push(p.x,p.y,p.z);
                    tangents.push(tangent.x,tangent.y,tangent.z);
                    params.push(edge,u,seed,i%3===0 ? .017 : .007);
                }
                if(step>0) indices.push(k-2,k-1,k,k-1,k+1,k);
            }
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geometry.setAttribute('along',new THREE.Float32BufferAttribute(tangents,3));
    geometry.setAttribute('strip',new THREE.Float32BufferAttribute(params,4));
    geometry.setIndex(indices);
    const material = new THREE.ShaderMaterial({
        uniforms: { ...uniforms, radius: {value:radius} },
        side:THREE.DoubleSide, transparent:true, forceSinglePass:true,
        depthWrite:false, blending:THREE.AdditiveBlending,
        vertexShader:`
            uniform float radius,phase,pulse;
            attribute vec3 along;
            attribute vec4 strip;
            varying vec4 thread;
            void main(){
                vec3 center=modelViewMatrix[3].xyz;
                float u=strip.y, a=u*3.14159265;
                vec3 p=(modelViewMatrix*vec4(position,1.)).xyz;
                vec3 lateral=cross(mat3(modelViewMatrix)*along,normalize(p));
                float t=phase+pulse;
                p+=radius*normalize(p-center)*sin(a)*(.012*sin(2.*t+strip.z)+.016*sin(t+a));
                p+=radius*lateral/max(length(lateral),.001)*strip.x*strip.w*(1.-.28*sin(a));
                float impact=length(cross(normalize(p),center))/radius;
                float trail=sin(14.*a-6.*t+strip.z+1.7*sin(4.*a+strip.z));
                float power=.6+.31*trail+.17*cos(strip.z+t*3.);
                thread=vec4(strip.x,impact,power,1.-smoothstep(12.,31.,length(center)/radius));
                gl_Position=projectionMatrix*vec4(p,1.);
            }`,
        fragmentShader:`
            uniform int lens;
            varying vec4 thread;
            void main(){
                float x=abs(thread.x);
                float glow=.44*exp(-x*x*30.)+.31*(1.-smoothstep(.0,1.,x));
                float limb=smoothstep(.992,1.016,thread.y);
                vec3 color=vec3(1.,.265,.04);
                float disk=.077;
                if(lens==1){color=vec3(.42,.92,1.);disk=.38;}
                if(lens==2){color=vec3(.64,.85,1.);disk=0.;}
                float alpha=glow*thread.z*thread.w*mix(disk,lens==2 ? .32 : .92,limb);
                gl_FragColor=vec4(color,alpha);
            }`
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.raycast=()=>{};
    return mesh;
}
