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
        uniforms: {
            tint: { value: new THREE.Color(color) },
            sunlight: { value: sunlight },
            limbDepth2: { value: 1 - 1 / (1 + thickness) ** 2 },
        },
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
            uniform float limbDepth2;
            varying vec3 n,v;
            void main() {
                vec3 N=normalize(n), V=normalize(v), L=normalize(mat3(viewMatrix)*sunlight);
                // At closest approach the ray has traversed half the shell chord.
                // Fade exponentially with tangent altitude, not with disk radius.
                float chord=max(0.,-dot(N,V));
                float depth=clamp(chord*chord/limbDepth2,0.,1.);
                float column=smoothstep(0.,.15,depth)*exp2(3.4*(depth-1.));
                float day=smoothstep(-.12,.28,dot(N+chord*V,L));
                float forward=pow(max(-dot(V,L),0.),4.);
                gl_FragColor=vec4(tint,(.012+day*(.56+.27*forward))*column);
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
