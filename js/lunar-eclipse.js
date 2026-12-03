// Geometric terrestrial shadow for the Moon, with independently scaled display geometry.
// The atmosphere affects observed contact times, brightness and colour; the warm
// term in the material illustrates refracted light rather than predicting photometry.
const EARTH_KM = 6371;
const MOON_KM = 1737.4;
const SUN_KM = 695700;
const AU_KM = 149597870.7;

export function lunarShadowStage(earthToMoon, moonToSun, earthKm, solarAU) {
    const length = Math.hypot(earthToMoon.x, earthToMoon.y, earthToMoon.z);
    const x = -earthToMoon.x / length, y = -earthToMoon.y / length, z = -earthToMoon.z / length;
    const along = (x * moonToSun.x + y * moonToSun.y + z * moonToSun.z) * earthKm;
    if (along < 0) return '';
    const offset = earthKm * Math.hypot(
        y * moonToSun.z - z * moonToSun.y, z * moonToSun.x - x * moonToSun.z, x * moonToSun.y - y * moonToSun.x,
    );
    const projectedSun = along * Math.tan(Math.asin(SUN_KM / (solarAU * AU_KM)));
    const umbra = EARTH_KM - projectedSun;
    if (offset + MOON_KM <= umbra) return '月全食';
    if (offset - MOON_KM < umbra) return '月偏食';
    if (offset - MOON_KM < EARTH_KM + projectedSun) return '半影月食';
    return '';
}

export function updateLunarEclipse(surface, earthToMoon, earthKm, solarAU) {
    const stage = lunarShadowStage(earthToMoon, surface.sunDirection, earthKm, solarAU);
    const u = surface.uniforms;
    u.terrestrialShadow.value = stage ? 1 : 0;
    if (stage) {
        u.lunarEarthKm.value.copy(earthToMoon).normalize().multiplyScalar(-earthKm);
        u.lunarSunKm.value = solarAU * AU_KM;
    }
    return stage;
}

export const lunarEclipseFragment = `
uniform float terrestrialShadow, lunarSunKm;
uniform vec3 lunarEarthKm;

vec3 lunarShadowFilter(vec3 unitPoint, vec3 sunlight) {
    if (terrestrialShadow < 0.5) return vec3(1.);
    vec3 surfacePoint=normalize(unitPoint)*1737.4;
    vec3 earth=lunarEarthKm-surfacePoint, sun=sunlight*lunarSunKm-surfacePoint;
    float earthAngle=asin(6371./length(earth)), sunAngle=asin(695700./length(sun));
    vec3 e=normalize(earth), s=normalize(sun);
    // atan2 avoids precision loss near perfect alignment, unlike acos(dot).
    float separation=atan(length(cross(e,s)),dot(e,s));
    if(separation>=earthAngle+sunAngle) return vec3(1.);
    float directlyLit=0.;
    if (separation>earthAngle-sunAngle) {
        // Normalize by the solar angular radius before taking overlap areas.
        float d=separation/sunAngle, r=earthAngle/sunAngle;
        float solarSector=acos(clamp((d*d+1.-r*r)/(2.*d),-1.,1.));
        float earthSector=acos(clamp((d*d+r*r-1.)/(2.*d*r),-1.,1.));
        float chord=sqrt(max(0.,(-d+1.+r)*(d+1.-r)*(d-1.+r)*(d+1.+r)));
        directlyLit=1.-clamp((solarSector+r*r*earthSector-.5*chord)/3.14159265,0.,1.);
    }
    // Earth's limb refracts red sunlight into the umbra. A fixed display
    // exposure retains lunar relief while the inner umbra stays much darker.
    float depth=max(0.,(earthAngle-sunAngle-separation)/sunAngle);
    vec3 copper=vec3(.026,.0035,.0010)+vec3(.14,.034,.008)*exp(-1.37*depth);
    return mix(copper,vec3(1.),directlyLit);
}`;
