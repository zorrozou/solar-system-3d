import * as THREE from 'three';

// Fixed seeds reproduce the same illustrative features after a reload.
export function seededRandom(seed) {
    return () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}

// A thin shell scatters sunlight along the limb. The night limb fades with
// its solar zenith angle; rendering back faces leaves the ground unobscured.
export function addAtmosphere(mesh, thickness, color, sunlight) {
    const mat = new THREE.ShaderMaterial({
        uniforms: { tint: { value: new THREE.Color(color) }, sunlight: { value: sunlight } },
        vertexShader: `
            varying vec3 n, v;
            void main() {
                n=normalMatrix*normal;
                vec4 p=modelViewMatrix*vec4(position,1.);
                v=-p.xyz;
                gl_Position=projectionMatrix*p;
            }`,
        fragmentShader: `
            uniform vec3 tint,sunlight;
            varying vec3 n,v;
            void main() {
                vec3 N=normalize(n), V=normalize(v), L=normalize(mat3(viewMatrix)*sunlight);
                float mu=dot(N,V), sun=dot(N,L);
                // Back faces at the outer silhouette are tangent. At the solid
                // limb they are already oblique and have a longer optically dense path.
                float column=smoothstep(.005,.19,-mu);
                float day=smoothstep(-.19,.45,sun);
                gl_FragColor=vec4(tint,(.025+.70*day)*column);
                #include <colorspace_fragment>
            }`,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    const shell = new THREE.Mesh(mesh.geometry, mat);
    shell.scale.setScalar(1 + thickness);
    mesh.add(shell);
}
