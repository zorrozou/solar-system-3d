import * as THREE from 'three';

// Solar occultations use physical distances. The moons and Jupiter are visually
// enlarged by different factors in the scene, so renderer shadow maps would put
// shadows at the wrong longitude and greatly exaggerate their diameter.
export function makeJovianShadows(jupiter) {
    const sun = new THREE.Vector3(1, 0, 0);
    const moons = Array.from({length: 4}, () => new THREE.Vector4());
    const sunSlope = { value: 0 };
    const material = new THREE.ShaderMaterial({
        uniforms: {
            moons: { value: moons }, sun: { value: sun }, sunSlope,
            displayRadius: { value: jupiter.mesh.geometry.parameters.radius },
        },
        transparent: true, depthWrite: false, polygonOffset: true,
        polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        vertexShader: `
            varying vec3 point;
            uniform float displayRadius;
            void main(){
                point=mat3(modelMatrix)*position/displayRadius;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader: `
            varying vec3 point;
            uniform vec3 sun;
            uniform float sunSlope;
            uniform vec4 moons[4];
            float overlap(float d,float solarRadius,float satelliteRadius) {
                if (d >= solarRadius + satelliteRadius) return 0.;
                if (d <= abs(satelliteRadius-solarRadius))
                    return min(1., satelliteRadius*satelliteRadius/(solarRadius*solarRadius));
                float a=solarRadius*solarRadius, b=satelliteRadius*satelliteRadius;
                float s=acos(clamp((d*d+a-b)/(2.*d*solarRadius),-1.,1.));
                float m=acos(clamp((d*d+b-a)/(2.*d*satelliteRadius),-1.,1.));
                float c=sqrt(max(0.,(-d+solarRadius+satelliteRadius)*(d+solarRadius-satelliteRadius)
                    *(d-solarRadius+satelliteRadius)*(d+solarRadius+satelliteRadius)));
                return clamp((a*s+b*m-.5*c)/(3.14159265*a),0.,1.);
            }
            void main(){
                float transmitted=1.;
                for(int i=0; i<4; i++) {
                    vec3 ray=moons[i].xyz-point;
                    float range=dot(ray,sun);
                    if (range<=0.) continue;
                    float separation=length(ray-sun*range);
                    transmitted*=1.-overlap(separation,range*sunSlope,moons[i].w);
                }
                float alpha=(1.-transmitted)*.96;
                if (alpha<.002) discard;
                gl_FragColor=vec4(.002,.002,.002,alpha);
                #include <colorspace_fragment>
            }`,
    });
    const mesh = new THREE.Mesh(jupiter.mesh.geometry, material);
    mesh.name = 'Galilean shadow footprints';
    mesh.visible = false;
    jupiter.mesh.add(mesh);
    return { mesh, sun, moons, sunSlope };
}
