// ESA Hipparcos I/239. Fixed J2000 sky directions, independent of the camera's position.
import * as THREE from 'three';

export async function addStarField(scene, pixelRatio) {
    const response = await fetch(new URL('../assets/hipparcos-v56.bin', import.meta.url));
    if (!response.ok) throw new Error('恒星星表暂未载入');
    const bytes = new DataView(await response.arrayBuffer());
    if (bytes.byteLength % 6) throw new Error('恒星星表不完整');
    const count = bytes.byteLength / 6;
    const directions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const magnitudes = new Float32Array(count);
    const obliquity = THREE.MathUtils.degToRad(23.4392911);
    const cosObl = Math.cos(obliquity),
        sinObl = Math.sin(obliquity);
    const blue = new THREE.Color('#a5c2ff'),
        white = new THREE.Color('#f6f4e9');
    const amber = new THREE.Color('#ffbe83'),
        tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
        const j = i * 6;
        const ra = (bytes.getUint16(j, true) * 2 * Math.PI) / 65535;
        const dec = (bytes.getInt16(j + 2, true) * Math.PI) / 65534;
        const y = Math.cos(dec) * Math.sin(ra),
            z = Math.sin(dec);
        directions.set(
            [Math.cos(dec) * Math.cos(ra), z * cosObl - y * sinObl, -y * cosObl - z * sinObl],
            i * 3,
        );
        magnitudes[i] = bytes.getInt8(j + 4) / 20;
        const bv = bytes.getInt8(j + 5) / 50;
        if (bv < 0.42) tint.lerpColors(blue, white, THREE.MathUtils.clamp((bv + 0.35) / 0.77, 0, 1));
        else tint.lerpColors(white, amber, THREE.MathUtils.clamp((bv - 0.42) / 1.28, 0, 1));
        tint.toArray(colors, i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(directions, 3));
    geometry.setAttribute('starTint', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('magnitude', new THREE.BufferAttribute(magnitudes, 1));
    const material = new THREE.ShaderMaterial({
        uniforms: { pixelRatio: { value: pixelRatio } },
        depthTest: true,
        depthWrite: false,
        transparent: true,
        vertexShader: `
            attribute vec3 starTint; attribute float magnitude; uniform float pixelRatio;
            varying vec3 tint; varying float shine;
            void main() {
                vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
                gl_Position = vec4(clip.xy, clip.w, clip.w);
                shine = clamp((6.0 - magnitude) / 6.2, .10, 1.);
                gl_PointSize = (1.35 + 3.7 * shine * shine) * pixelRatio;
                tint = starTint;
            }`,
        fragmentShader: `
            varying vec3 tint; varying float shine;
            void main() {
                float r = length(2. * gl_PointCoord - 1.);
                if (r > 1.) discard;
                float core = exp(-3.4 * r * r) * (.32 + .64 * shine);
                gl_FragColor = vec4(tint, core);
                #include <colorspace_fragment>
            }`,
    });
    const stars = new THREE.Points(geometry, material);
    // Solid geometry is drawn first; respect its depth in the subsequent transparent pass.
    stars.frustumCulled = false;
    stars.renderOrder = -100;
    scene.add(stars);
}
