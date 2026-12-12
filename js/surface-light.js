import * as THREE from 'three';
import { addAtmosphere } from './factories.js';
import { makeRings } from './rings.js';
import { lunarEclipseFragment } from './lunar-eclipse.js';

// Polar / equatorial radius, with a separate shell only on bodies where it is visible.
const models = {
    Mercury: { relief: 13000 / 2439400, regolith: 0.43 },
    Venus: { air: [0.016, 0xffe5b0], wind: 4.2 },
    Earth: { pole: 0.99665, air: [0.014, 0x6daaff], weather: true },
    Mars: { pole: 0.9941, air: [0.006, 0xe39e73], relief: 48000 / 3389500 },
    Jupiter: { pole: 0.9351, air: [0.006, 0xdfc2a2], wind: 18 },
    Saturn: { pole: 0.902, air: [0.007, 0xf2d3a5], wind: 24, rings: true },
    Uranus: { pole: 0.9771, air: [0.008, 0x96dfd8], wind: 31, rings: true },
    Neptune: { pole: 0.9829, air: [0.009, 0x85c5dd], wind: 16 },
    Moon: { relief: 22000 / 1737400, regolith: 0.62 },
    Pluto: { tint: 0xf7e8dd, air: [0.006, 0x8ea4d8], regolith: 0.25 },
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
                vec2 cloudUv=coords+vec2(cloudOffset,0.);
                float fog=texture2D(layers,cloudUv).r;
                float ridge=fog-texture2D(layers,cloudUv,1.8).r;
                vec3 N=normalize(n), L=normalize(mat3(viewMatrix)*solarDirection);
                float day=dot(N,L);
                float rim=pow(clamp(1.-dot(N,normalize(v)),0.,1.),3.);
                // Cloud tops catch light just before the surface below them.
                float twilight=smoothstep(-.09,.01,day)*(1.-smoothstep(.01,.23,day));
                vec3 color=vec3(.005,.010,.021)+vec3(1.,.985,.965)*pow(max(day,0.),.64);
                color+=vec3(.22,.082,.026)*twilight+vec3(.065,.16,.34)*rim*smoothstep(-.07,.32,day);
                color*=clamp(.9+.15*fog+.62*ridge,.68,1.12);
                gl_FragColor=vec4(color,smoothstep(.045,.85,fog)*.94);
                #include <colorspace_fragment>
            }`,
        }),
    );
    clouds.scale.setScalar(1.004);
    clouds.visible = false;
    ground.add(clouds);
    return clouds;
}

// Near the terminator, compare two points on the measured height field with
// the solar ray above a curved reference surface. No extra maps or passes.
const terrainShadow = `
    #ifdef USE_NORMALMAP
        vec3 ground=normalize(vLocalGlobe), toSun=normalize(vLocalSun);
        float elevation=dot(ground,toSun);
        float widthAtLat=max(.075,length(ground.xz));
        vec3 east=vec3(ground.z,0.,-ground.x)/widthAtLat;
        vec2 path=vec2(dot(toSun,east)/widthAtLat,2.*dot(toSun,cross(ground,east)))/6.2831853;
        float baseHeight=texture2D(layers,vSurfaceUv).a;
        float nearRise=(texture2D(layers,vSurfaceUv+.005*path).a-baseHeight)*reliefRange/.005-.0025;
        float farRise=(texture2D(layers,vSurfaceUv+.017*path).a-baseHeight)*reliefRange/.017-.0085;
        float horizon=max(-.035,max(nearRise,farRise));
        float lit=smoothstep(horizon-.022,horizon+.022,elevation);
        reflectedLight.directDiffuse*=lit;
        reflectedLight.directSpecular*=lit;
    #endif`;

// A Lambert / Lommel-Seeliger blend retains crater detail near the limb.
function groundLighting(profile) {
    const rock = profile.regolith ? `
        float incidence=max(0.,dot(normal,normalize(mat3(viewMatrix)*solarDirection)));
        float emission=max(0.,dot(normal,geometryViewDir));
        reflectedLight.directDiffuse*=mix(1.,1.72/max(.46,incidence+emission),${profile.regolith});
    ` : '';
    return rock + (profile.relief ? terrainShadow : '');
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
    mesh.material.specular.set(profile.wind ? 0x040404 : 0x000000);
    if (profile.relief) mesh.material.normalScale.setScalar(name === 'Mars' ? 1.65 : 1.12);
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
                        float transmission=pow(1.-density,1./max(.22,abs(incidence)));
                        directLight.color*=.12+.88*transmission;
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
                float lat=normalize(vLocalGlobe).y;
                float drift=sin(lat*13.+.6*sin(lat*24.))*(1.-lat*lat);
                vec2 windUv=vMapUv;
                ${name === 'Venus' ? 'windUv.x+=weatherPhase/6.2831853;' : ''}
                windUv.x+=${name === 'Venus' ? '.024' : '.006'}*drift*sin(weatherPhase);
                // Emphasize filaments in the source map at the current screen scale.
                vec3 clouds=texture2D(map,windUv).rgb;
                vec3 broad=texture2D(map,windUv,2.2).rgb;
                diffuseColor.rgb*=max(vec3(0.),clouds+.38*(clouds-broad));
            #endif`;
        }
        const treatment = {
            Mercury: 'diffuseColor.rgb*=vec3(.98,.955,.92);',
            Venus: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.83,.63),.17);',
            Mars: 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.27,.63,.10))),diffuseColor.rgb,.72)*vec3(1.06,.965,.925);',
            Neptune:
                'diffuseColor.rgb*=vec3(.78,.924,1.14)*(.97+.048*sin(17.*vLocalGlobe.y)+.03*sin(37.*vLocalGlobe.y));',
            Jupiter:
                'diffuseColor.rgb=max(vec3(0.),mix(vec3(dot(diffuseColor.rgb,vec3(.27,.63,.10))),diffuseColor.rgb,1.14));',
            Uranus: `float cap=smoothstep(.65,.77,vLocalGlobe.y);
                float collar=exp(-abs(vLocalGlobe.y-.69)*52.);
                diffuseColor.rgb*=.93+.032*sin(24.*vLocalGlobe.y)+.095*collar;
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.67,.86,.87),.24*cap);`,
            Saturn: `float theta=atan(vLocalGlobe.z,vLocalGlobe.x);
                float hexRadius=.243/cos(mod(theta+.524,1.047)-.524);
                float polar=length(vLocalGlobe.xz)-hexRadius;
                float hex=exp(-abs(polar)*75.)*smoothstep(.83,.94,vLocalGlobe.y);
                float bands=sin(71.*vLocalGlobe.y+2.*sin(19.*vLocalGlobe.y));
                diffuseColor.rgb*=1.-.24*hex+.033*bands*(1.-smoothstep(.012,.04,fwidth(vLocalGlobe.y)));
                diffuseColor.rgb*=1.-vec3(.23,.13,.045)*smoothstep(.94,.99,vLocalGlobe.y);`,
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
            diffuseColor.rgb*=1.-.54*shadow*smoothstep(-.04,.12,mu);
            diffuseColor.rgb*=mix(vec3(1.,.66,.43),vec3(1.),smoothstep(.0,.18,mu));
            `
            : '';
        const cityLight = profile.weather
            ? `
            vec3 N=normalize(vNormal), L=normalize(mat3(viewMatrix)*solarDirection);
            vec3 V=normalize(vViewPosition);
            float day=dot(N,L);
            vec3 terrestrial=texture2D(layers,vSurfaceUv).rgb;
            float spec=max(dot(N,normalize(L+V)),0.);
            float glint=.19*pow(spec,45.)+.52*pow(spec,320.);
            outgoingLight+=vec3(1.,.89,.69)*glint*terrestrial.b*smoothstep(.0,.19,day)*(1.-.75*shadow);
            float night=1.-smoothstep(-.14,.015,day);
            outgoingLight+=vec3(1.,.56,.21)*max(0.,terrestrial.g-.012)*night*1.22;
            outgoingLight+=vec3(.009,.028,.069)*smoothstep(-.10,.28,day);
            `
            : '';
        const air = profile.air
            ? `
            float grazing=clamp(1.-dot(normalize(vNormal),geometryViewDir),0.,1.);
            float rim=.11*pow(grazing,2.4)+.20*pow(grazing,10.);
            vec3 haze=vec3(${new THREE.Color(profile.air[1]).toArray().join(',')});
            outgoingLight=mix(outgoingLight,haze,rim*smoothstep(-.11,.35,${daylight}));`
            : '';
        shader.fragmentShader =
            `${varyings}
            ${name === 'Moon' ? lunarEclipseFragment : ''}
            uniform vec3 solarDirection;
            uniform sampler2D layers,ringProfile;
            uniform vec2 ringBounds;
            uniform float cloudOffset,weatherPhase,reliefRange;
            ` +
            shader.fragmentShader
                .replace(
                    '#include <map_fragment>',
                    albedo + '\n' + (treatment[name] || '') + '\n' + landTreatment,
                )
                .replace('#include <lights_fragment_begin>', light)
                .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + groundLighting(profile))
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
