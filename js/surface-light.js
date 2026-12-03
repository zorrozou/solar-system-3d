import * as THREE from 'three';
import { addAtmosphere } from './factories.js';
import { makeRings } from './rings.js';
import { lunarEclipseFragment } from './lunar-eclipse.js';

// Polar / equatorial radius, with a separate shell only on bodies where it is visible.
const models = {
    Mercury: { relief: 13000 / 2439400 },
    Venus: { air: [0.016, 0xffdf94], wind: 4.2 },
    Earth: { pole: 0.99665, air: [0.012, 0x77acff], weather: true },
    Mars: { pole: 0.9941, air: [0.006, 0xe39e73], relief: 48000 / 3389500 },
    Jupiter: { pole: 0.9351, air: [0.006, 0xdfc2a2], wind: 18 },
    Saturn: { pole: 0.902, air: [0.007, 0xf2d3a5], wind: 24, rings: true },
    Uranus: { pole: 0.9771, air: [0.008, 0x96dfd8], wind: 31, rings: true },
    Neptune: { pole: 0.9829, air: [0.009, 0x85c5dd], wind: 16 },
    Moon: { relief: 22000 / 1737400 },
    Pluto: { tint: 0xf7e8dd, air: [0.006, 0x8ea4d8] },
};
const dummy = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
dummy.needsUpdate = true;

function earthClouds(ground, uniforms) {
    const clouds = new THREE.Mesh(
        ground.geometry,
        new THREE.ShaderMaterial({
            uniforms,
            transparent: true,
            depthWrite: false,
            vertexShader: `
            varying vec2 coords;
            varying vec3 n,v;
            void main(){
                coords=uv; n=normalMatrix*normal;
                vec4 p=modelViewMatrix*vec4(position,1.);
                v=-p.xyz; gl_Position=projectionMatrix*p;
            }`,
            fragmentShader: `
            uniform sampler2D layers;
            uniform float cloudOffset;
            uniform vec3 solarDirection;
            varying vec2 coords;
            varying vec3 n,v;
            void main(){
                float fog=texture2D(layers,vec2(coords.x+cloudOffset,coords.y)).r;
                float day=dot(normalize(n),normalize(mat3(viewMatrix)*solarDirection));
                float rim=pow(1.-max(dot(normalize(n),normalize(v)),0.),3.);
                vec3 color=vec3(.018,.027,.046)+vec3(1.,.98,.95)*pow(max(day,0.),.6);
                color+=vec3(.055,.11,.19)*rim*smoothstep(-.12,.32,day);
                gl_FragColor=vec4(color,smoothstep(.08,.87,fog)*.91);
                #include <colorspace_fragment>
            }`,
        }),
    );
    clouds.scale.setScalar(1.004);
    clouds.visible = false;
    ground.add(clouds);
    return clouds;
}

export function buildSurface(surface) {
    const { mesh, name } = surface,
        profile = models[name],
        radius = mesh.geometry.parameters.radius;
    const polarRatio = profile.pole || 1;
    mesh.scale.y = polarRatio;
    surface.sunDirection = new THREE.Vector3(1, 0, 0);
    const uniforms = {
        solarDirection: { value: surface.sunDirection },
        layers: { value: dummy },
        cloudOffset: { value: 0 },
        weatherPhase: { value: 0 },
        bodyRadius: { value: radius },
        reliefRange: { value: profile.relief || 0 },
    };
    if (name === 'Moon') {
        uniforms.terrestrialShadow = { value: 0 };
        uniforms.lunarEarthKm = { value: new THREE.Vector3() };
        uniforms.lunarSunKm = { value: 149597870.7 };
    }
    surface.uniforms = uniforms;
    surface.tint = profile.tint || 0xffffff;
    if (profile.air) addAtmosphere(mesh, ...profile.air, surface.sunDirection);
    if (profile.weather) surface.clouds = earthClouds(mesh, uniforms);
    if (profile.rings) {
        const rings = makeRings(name, radius, polarRatio, surface.sunDirection);
        mesh.parent.add(rings.mesh);
        uniforms.ringProfile = rings.uniforms.ringProfile;
        uniforms.ringBounds = rings.uniforms.ringBounds;
    }
    surface.hasLayers = Boolean(profile.relief || profile.weather);
    mesh.material.specular.set(0x030303);
    mesh.material.shininess = 5;
    mesh.material.customProgramCacheKey = () => name;
    mesh.material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        const varyings = 'varying vec3 vBodyPoint,vPole,vLocalGlobe,vLocalSun; varying vec2 vSurfaceUv;';
        shader.vertexShader =
            varyings +
            '\nuniform float bodyRadius, reliefRange;\nuniform vec3 solarDirection;\nuniform sampler2D layers;\n' +
            shader.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                vSurfaceUv=uv;vLocalGlobe=normalize(position);
                vBodyPoint=mat3(modelMatrix)*position/bodyRadius;
                vPole=normalize(modelMatrix[1].xyz);
                vLocalSun=vec3(dot(solarDirection,normalize(modelMatrix[0].xyz)),dot(solarDirection,vPole),dot(solarDirection,normalize(modelMatrix[2].xyz)));
                #ifdef USE_NORMALMAP
                transformed+=normal*(texture2D(layers,uv).a-.5)*reliefRange*bodyRadius;
                #endif`,
            );
        const light = THREE.ShaderChunk.lights_fragment_begin.replace(
            'getPointLightInfo( pointLight, geometryPosition, directLight );',
            `$&\n directLight.direction=normalize(mat3(viewMatrix)*solarDirection);
             ${
                 profile.rings
                     ? `
                float incidence=dot(solarDirection,vPole);
                if(abs(incidence)>.0001){
                    float t=-dot(vBodyPoint,vPole)/incidence;
                    float rr=length(vBodyPoint+solarDirection*t);
                    if(t>0. && rr>ringBounds.x && rr<ringBounds.y){
                        float density=texture2D(ringProfile,vec2((rr-ringBounds.x)/(ringBounds.y-ringBounds.x),.5)).a;
                        directLight.color*=1.-.83*density;
                    }
                }`
                     : ''
             }`,
        );
        let albedo = '#include <map_fragment>';
        if (profile.wind) {
            // Differential zonal advection is periodic, bounded and date-driven.
            // Both mappings meet at the seam and vanish into the poles.
            albedo = `#ifdef USE_MAP
                float lat=vLocalGlobe.y;
                float drift=sin(lat*13.+.6*sin(lat*24.))*(1.-lat*lat);
                vec2 windUv=vMapUv;
                ${name === 'Venus' ? 'windUv.x+=weatherPhase/6.2831853;' : ''}
                windUv.x+=${name === 'Venus' ? '.024' : '.006'}*drift*sin(weatherPhase);
                diffuseColor*=texture2D(map,windUv);
            #endif`;
        }
        const treatment = {
            Mercury: 'diffuseColor.rgb*=vec3(.98,.96,.94);',
            Mars: 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.27,.63,.10))),diffuseColor.rgb,.77)*vec3(1.07,.97,.90);',
            Neptune:
                'diffuseColor.rgb*=vec3(.89,.96,1.05)*(.975+.034*sin(17.*vLocalGlobe.y)+.020*sin(37.*vLocalGlobe.y));',
            Jupiter:
                'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.27,.63,.10))),diffuseColor.rgb,1.12);',
            Uranus: 'diffuseColor.rgb*=.95 + .055*smoothstep(.49,.84,vLocalGlobe.y) + .016*sin(24.*vLocalGlobe.y);',
            Saturn: `float theta=atan(vLocalGlobe.z,vLocalGlobe.x);
                float hexRadius=.243/cos(mod(theta+.524,1.047)-.524);
                float polar=length(vLocalGlobe.xz)-hexRadius;
                float hex=exp(-abs(polar)*75.)*smoothstep(.83,.94,vLocalGlobe.y);
                diffuseColor.rgb*=1.-.21*hex;`,
        };
        const daylight = 'dot(normalize(vNormal),normalize(mat3(viewMatrix)*solarDirection))';
        const landTreatment = profile.weather
            ? `
            // Intersect a ground-to-Sun ray with the elevated cloud deck.
            vec3 ground=normalize(vLocalGlobe), toSun=normalize(vLocalSun);
            float mu=dot(ground,toSun);
            float travel=sqrt(mu*mu+1.004*1.004-1.)-mu;
            vec3 hit=normalize(ground+travel*toSun);
            vec2 shadowUv=vec2(.5+atan(-hit.z,hit.x)/6.2831853+cloudOffset,.5+asin(clamp(hit.y,-1.,1.))/3.1415927);
            float shadow=texture2D(layers,shadowUv).r;
            diffuseColor.rgb*=1.-.33*shadow*smoothstep(-.04,.12,mu);
            `
            : '';
        const cityLight = profile.weather
            ? `
            vec3 N=normalize(vNormal), L=normalize(mat3(viewMatrix)*solarDirection);
            vec3 V=normalize(vViewPosition);
            float day=dot(N,L);
            vec3 terrestrial=texture2D(layers,vSurfaceUv).rgb;
            float glint=pow(max(dot(N,normalize(L+V)),0.),120.);
            outgoingLight+=vec3(1.,.87,.63)*glint*terrestrial.b*smoothstep(.0,.3,day)*.28;
            outgoingLight+=vec3(.94,.54,.20)*terrestrial.g*(1.-smoothstep(-.15,.065,day));
            `
            : '';
        const air = profile.air
            ? `
            float rim=pow(1.-max(dot(normalize(vNormal),normalize(vViewPosition)),0.),3.6);
            outgoingLight+=vec3(${new THREE.Color(profile.air[1]).toArray().join(',')})*.21*rim*smoothstep(-.1,.55,${daylight});`
            : '';
        shader.fragmentShader =
            `${varyings}
            ${name === 'Moon' ? lunarEclipseFragment : ''}
            uniform vec3 solarDirection;
            uniform sampler2D layers,ringProfile;
            uniform vec2 ringBounds;
            uniform float cloudOffset,weatherPhase;
            ` +
            shader.fragmentShader
                .replace(
                    '#include <map_fragment>',
                    albedo + '\n' + (treatment[name] || '') + '\n' + landTreatment,
                )
                .replace('#include <lights_fragment_begin>', light)
                .replace(
                    '#include <opaque_fragment>',
                    cityLight + '\n' + air
                    + (name === 'Moon' ? '\noutgoingLight *= lunarShadowFilter(vBodyPoint,solarDirection);' : '')
                    + '\n#include <opaque_fragment>',
                );
    };
}
export function syncSurfaceTime(s, days) {
    const wind = models[s.name].wind;
    if (wind) s.uniforms.weatherPhase.value = ((days % wind) / wind) * 2 * Math.PI;
    if (s.clouds) s.uniforms.cloudOffset.value = (days % 48) / 48;
}
export function setLayers(s, map) {
    s.uniforms.layers.value = map || dummy;
    if (s.clouds) s.clouds.visible = !!map;
    else {
        s.mesh.material.normalMap = map;
        s.mesh.material.needsUpdate = true;
    }
}
