import { SPEED_LEVELS } from './state.js';

export const regions = {
    inner: {
        title: '内太阳系',
        english: 'Inner Solar System',
        radius: 59,
        direction: [0.24, 0.78, 1],
        description: '从水星到火星，四颗岩质行星以不同速度绕日运行。将时间调到天或周，比较它们的公转。',
    },
    belt: {
        title: '小行星主带',
        english: 'Main Asteroid Belt',
        radius: 109,
        direction: [0.48, 0.62, 1],
        description:
            '点云取自 1,800 颗编号小行星，以密切轨道近似推进。谷神星和灶神星可单独追踪，位置来自 JPL 历表。',
    },
    earth: {
        title: '地月系统',
        english: 'Earth & Moon',
        parent: 'Earth',
        direction: [0.42, 0.61, 1],
        description:
            '月球沿倾斜轨道绕地球公转。选择月球，再切换到地球方向，就能将看到的亮面与月相读数相对照。',
    },
    neptune: {
        title: '海王星系统',
        english: 'Neptunian System',
        parent: 'Neptune',
        direction: [0.23, 0.53, 1],
        description: '海卫一沿与海王星自转相反的方向公转。将速率提高到小时或天，观察这条逆行轨道。',
    },
    jupiter: {
        title: '木星系统',
        english: 'Jovian System',
        parent: 'Jupiter',
        direction: [0.28, 0.42, 1],
        description:
            '从内向外依次是木卫一、二、三、四。前三者的公转周期接近 1∶2∶4，可加速比较它们回到同一方向的次数。',
    },
    saturn: {
        title: '土星系统',
        english: 'Saturnian System',
        parent: 'Saturn',
        direction: [0.38, 0.52, 1],
        description: '土卫六在主环之外运行。拖动视角，从环面上方和侧面分别观察它与土星的位置关系。',
    },
    outer: {
        title: '外太阳系',
        english: 'Outer Solar System',
        radius: 1500,
        direction: [-0.32, 0.85, 1],
        description: '越过巨行星轨道，冥王星、妊神星和鸟神星沿更为倾斜的轨道绕日运行。',
    },
    all: {
        title: '太阳系全景',
        english: 'Solar System',
        radius: 3050,
        direction: [0.22, 1.55, 1],
        description: '轨道按同一个日心坐标系绘制。选择区域可改变观察尺度，也可从目录直接飞往一颗天体。',
    },
};

export const category = { star: '恒星', planet: '行星', moon: '卫星', dwarf: '矮行星', asteroid: '小行星' };
export const solarViews = {
    disk: '沿日缘寻找拱起的日珥，放大观察成对的黑子和米粒组织。太阳活动为加速示意。',
    euv: '蓝绿色为极紫外模拟配色。亮弧勾勒出活动区上方的日冕环。',
    corona: '模拟日冕仪遮住明亮的日面，沿日缘向外看，银蓝色的冕流逐渐散入太空。',
};
export const observation = {
    Sun: solarViews.disk,
    Mercury: '转到昼夜交界处，斜射的阳光让水星密布的撞击坑更容易分辨。',
    Venus: '可见光下首先看到的是浓厚的云顶。云层下方的岩质表面被大气遮蔽。',
    Earth: '沿晨昏线寻找日照下的云顶、海面的反光，以及夜半球逐渐显现的城市灯光。',
    Moon: '地形在晨昏线附近最有立体感。月相读数表示从地球观察时被照亮的比例。',
    Mars: '比较北部低地和南部高地。改变视角，观察太阳斜照下的火山和峡谷地形。',
    Jupiter: '交替分布的云带横贯赤道。进入木星系统，可同时追踪四颗伽利略卫星。',
    Saturn: '从斜上方观察卡西尼环缝，沿日照方向寻找行星投在环面的阴影。',
    Uranus: '天王星的自转轴几乎躺在公转轨道面上。绕到侧面，可辨认随赤道倾斜的细环。',
    Neptune: '淡蓝色的大气中可见较低对比度的云带。海卫一的逆行轨道提供了另一种卫星运动样本。',
    Pluto: '明亮的心形区域横跨冥王星表面。拉回全景，可比较它与海王星轨道的倾角。',
};

export const observingExamples = {
    quarter: {
        body: 'Moon',
        time: Date.UTC(2026, 0, 26, 4, 47),
        speed: 4,
        fromParent: true,
        window: 3600000,
        description: '此时正值上弦。从地球方向观察，晨昏线穿过月盘中央，约一半月面被阳光照亮。',
    },
    shadow: {
        body: 'Jupiter',
        time: Date.UTC(2026, 11, 26, 1, 10),
        speed: 2,
        fromParent: false,
        window: 600000,
        description: '木卫一和木卫二的影子同时落在木星云顶。寻找赤道附近的两个暗点，继续播放可看它们移动。',
    },
    eclipse: {
        body: 'Moon',
        time: Date.UTC(2025, 2, 14, 6, 59),
        speed: 2,
        fromParent: true,
        window: 1500000,
        description: '月球已进入地球本影。满月的几何亮面接近 100%，但直射阳光被地球挡住，余光来自大气折射。',
    },
};

function linkVector(value) {
    if (!value) return null;
    const coordinates = value.split(',').map(Number);
    return coordinates.length === 3 &&
        coordinates.every(Number.isFinite) &&
        Math.hypot(...coordinates) <= 43000
        ? coordinates
        : null;
}

export function readObservation(search, now) {
    const query = new URLSearchParams(search);
    const exampleKey = query.get('event');
    const example = Object.hasOwn(observingExamples, exampleKey) ? observingExamples[exampleKey] : null;
    const raw = query.get('t');
    const stamp = raw && /^\d{12,13}$/.test(raw) ? Number(raw) : NaN;
    const year = new Date(stamp).getFullYear();
    const speed = Number(query.get('s') ?? example?.speed ?? 0);
    const region = query.get('region');
    return {
        layers: Object.fromEntries(['orbits', 'labels', 'belt'].map(k => [k, query.get(k) !== '0'])),
        solarLens: Object.hasOwn(solarViews, query.get('lens')) ? query.get('lens') : 'disk',
        time: year >= 2000 && year <= 2100 ? stamp : (example?.time ?? now),
        speed: Number.isInteger(speed) && speed >= 0 && speed < SPEED_LEVELS.length ? speed : 0,
        paused: query.has('paused') ? query.get('paused') === '1' : Boolean(example),
        direction: query.get('dir') === '-1' ? -1 : 1,
        body: query.get('body') || example?.body,
        fromParent: query.has('view') ? query.get('view') === 'parent' : Boolean(example?.fromParent),
        region: Object.hasOwn(regions, region) ? region : null,
        camera: linkVector(query.get('cam')),
        pan: linkVector(query.get('pan')),
    };
}

export function observationLink(state) {
    const url = new URL(location.href);
    url.search = '';
    url.hash = '';
    const body = state.trackTarget?.userData.name;
    if (body) url.searchParams.set('body', body);
    else url.searchParams.set('region', state.region);
    for (const key of ['orbits', 'labels', 'belt']) {
        if (state.layers?.[key] === false) url.searchParams.set(key, '0');
    }
    if (body === 'Sun' && state.solarLens && state.solarLens !== 'disk') url.searchParams.set('lens', state.solarLens);
    if (body && state.observeFromParent) url.searchParams.set('view', 'parent');
    const anchor = state.trackTarget || state.regionAnchor;
    const encode = (v) =>
        v
            .toArray()
            .map((n) => Number(n.toFixed(5)))
            .join(',');
    if (anchor) {
        const offset = state.isFlying
            ? state.trackOffset
            : state.camera.position.clone().sub(state.controls.target);
        url.searchParams.set('cam', encode(offset));
        if (!body && !state.isFlying) {
            const pan = state.controls.target.clone().sub(anchor.position);
            if (pan.lengthSq() > 1e-8) url.searchParams.set('pan', encode(pan));
        }
    }
    url.searchParams.set('t', String(Math.round(state.simTime)));
    url.searchParams.set('s', String(state.currentSpeedIndex));
    url.searchParams.set('paused', state.paused ? '1' : '0');
    if (state.timeDirection < 0) url.searchParams.set('dir', '-1');
    return url.href;
}
