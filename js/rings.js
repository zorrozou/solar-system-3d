import * as THREE from 'three';

// Radii in equatorial planet radii. Optical density is stored as alpha;
// a single radial strip gives mip-filtered detail even at a grazing angle.
export function makeRings(name, radius, flattening, sunlight) {
    const saturn = name === 'Saturn';
    const inner = saturn ? 1.22 : 1.62;
    const outer = saturn ? 2.34 : 2.04;
    const size = 2048;
    const rgba = new Uint8Array(size * 4);
    const smooth = THREE.MathUtils.smoothstep;
    function belt(r, a, b, edge) {
        return smooth(r, a - edge, a + edge) * (1 - smooth(r, b - edge, b + edge));
    }
    for (let i = 0; i < size; i++) {
        const r = inner + ((outer - inner) * i) / (size - 1);
        const waves = 0.5 + 0.25 * Math.cos(310 * r + 3 * Math.sin(38 * r)) + 0.25 * Math.cos(780 * r);
        let density, brightness, warmth = 0;
        if (saturn) {
            const c = belt(r, 1.24, 1.52, 0.008),
                b = belt(r, 1.53, 1.945, 0.006);
            const a = belt(r, 2.025, 2.27, 0.004),
                f = belt(r, 2.323, 2.328, 0.001);
            // Fine density waves survive in close-up. The Cassini Division has
            // a faint floor, while the narrow Encke Gap cuts across the A ring.
            const fine = Math.cos(1710*r + 9*Math.sin(46*r));
            const cassini = belt(r, 1.944, 2.025, 0.002);
            const plateau = belt(r, 1.69, 1.84, 0.025);
            density = c*(0.10 + 0.18*waves) + b*(0.64 + 0.25*waves + 0.10*plateau)
                + a*(0.40 + 0.29*waves) + f*0.49 + cassini*(0.034 + 0.052*waves);
            density *= 1 - 0.94*belt(r, 2.214, 2.221, 0.001);
            brightness = 0.40 + b*0.39 + a*0.29 + f*0.46 + 0.14*waves + .045*fine;
            warmth = c*0.10 + b*0.047*(1-waves) - a*0.04;
        } else {
            density = 0;
            for (const [mid, width, alpha] of [
                [1.637, 0.002, 0.27],
                [1.675, 0.002, 0.22],
                [1.749, 0.003, 0.29],
                [1.8, 0.004, 0.32],
                [1.847, 0.003, 0.27],
                [1.88, 0.003, 0.34],
                [1.91, 0.004, 0.31],
                [2.0, 0.009, 0.62],
            ]) {
                density += alpha * belt(r, mid - width, mid + width, 0.0018);
            }
            brightness = 0.62 + 0.16 * waves;
        }
        const tint = saturn ? [242, 231-90*warmth, 213-200*warmth] : [164, 189, 197];
        for (let k = 0; k < 3; k++) rgba[i * 4 + k] = Math.min(255, brightness * tint[k]);
        rgba[i * 4 + 3] = 255 * density;
    }
    const profile = new THREE.DataTexture(rgba, size, 1, THREE.RGBAFormat);
    profile.colorSpace = THREE.SRGBColorSpace;
    profile.minFilter = THREE.LinearMipmapLinearFilter;
    profile.magFilter = THREE.LinearFilter;
    profile.generateMipmaps = true;
    profile.needsUpdate = true;
    const uniforms = {
        ringProfile: { value: profile },
        ringBounds: { value: new THREE.Vector2(inner, outer) },
        sunDirection: { value: sunlight },
        bodyRadius: { value: radius },
        polarRatio: { value: flattening },
    };
    const geometry = new THREE.RingGeometry(radius * inner, radius * outer, 192).rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
        uniforms,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        vertexShader: `
            uniform float bodyRadius;
            varying vec3 p, axis, eye;
            void main() {
                p = mat3(modelMatrix)*position/bodyRadius;
                axis = normalize(modelMatrix[1].xyz);
                eye = cameraPosition - (modelMatrix*vec4(position,1.)).xyz;
                gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader: `
            uniform sampler2D ringProfile;
            uniform vec2 ringBounds;
            uniform float polarRatio;
            uniform vec3 sunDirection;
            varying vec3 p,axis,eye;
            void main() {
                vec4 ice = texture2D(ringProfile, vec2((length(p)-ringBounds.x)/(ringBounds.y-ringBounds.x), .5));
                // Stretch the ray and its origin into unit-sphere coordinates before testing the shadow.
                float stretch = 1./polarRatio-1.;
                vec3 o = p + stretch*axis*dot(p,axis);
                vec3 ray = normalize(sunDirection + stretch*axis*dot(sunDirection,axis));
                float t = max(0.,-dot(o,ray));
                float distanceToAxis = length(o+t*ray);
                float edge = max(.002, .65*fwidth(distanceToAxis));
                float sunlit = smoothstep(1.-edge,1.+edge,distanceToAxis);
                if (ice.a < .006) discard;
                // Grazing views cross more material. On the unlit face the
                // transparent C ring transmits more sunlight than the dense B ring.
                float incidence=dot(axis,sunDirection), sight=dot(axis,normalize(eye));
                float opacity=1.-pow(1.-ice.a,1./max(.22,abs(sight)));
                float litFace=smoothstep(-.02,.02,incidence*sight);
                float scatter=mix(.70-.58*ice.a,1.,litFace);
                vec3 rgb=ice.rgb*(.035+sunlit*scatter*(.42+.78*sqrt(abs(incidence))));
                gl_FragColor = vec4(rgb, opacity);
                #include <colorspace_fragment>
            }`,
    });
    return { mesh: new THREE.Mesh(geometry, material), uniforms };
}
