# 太阳系观测台

从内太阳系开始，拖动环绕、缩放近观，或在天体目录中按中文名、英文名和类别查找目标。航行区域把日心全景、主带和母星系统连在同一个模拟时钟上。[进入正式站](https://zorrozou.online/solar-system/)

## 近观太阳

[光球](https://zorrozou.online/solar-system/?body=Sun)显示米粒组织、成对的黑子和日缘日珥。[极紫外](https://zorrozou.online/solar-system/?body=Sun&lens=euv)使用模拟配色突出活动区与日冕环。[日冕仪](https://zorrozou.online/solar-system/?body=Sun&lens=corona)遮住日面，便于看清向外延伸的冕流。

三种模式共用太阳的自转轴和观测时刻。太阳活动是程序生成的加速示意，不代表当天的太阳监测影像。暂停可冻结流动。近景暂时隐藏教学比例下的其他天体与轨道，拉远即可恢复。分享链接保留观测方式和图层开关。

## 观测实例

| 观测 | 在场景中看什么 |
| --- | --- |
| [上弦月](https://zorrozou.online/solar-system/?event=quarter) | 从地球方向看半个月盘。调整日期后观察晨昏线和几何亮面比例。[美国海军天文台月相表](https://aa.usno.navy.mil/api/moon/phases/year?year=2026) |
| [木星双重卫影](https://zorrozou.online/solar-system/?event=shadow) | 木卫一和木卫二同时在木星云顶投影。继续播放可观察两处暗点的移动。 |
| [月全食](https://zorrozou.online/solar-system/?event=eclipse) | 回到 2025 年 3 月 14 日的食甚附近，观察进入地球本影的满月。高倍率倒放可以看到偏食阶段。[NASA 食表](https://eclipse.gsfc.nasa.gov/OH/OH2025.html) |

## 画面与计算

- 八大行星、冥王星和月球使用 Astronomy Engine。天体方向统一到 J2000 黄道系。画面分别缩放天体尺寸、日心距离与母星系统的内部距离。资料卡中的公里、天文单位和日光飞行时间采用物理量。
- 木星四颗伽利略卫星使用 L1.2 模型。土卫六、海卫一和五颗小天体使用随站提供的 Horizons 数据。木星云带上的卫影与月面上的地影按真实坐标和角尺寸计算。云纹、太阳活动和月全食颜色为渲染近似。[JPL Horizons](https://ssd.jpl.nasa.gov/horizons/)
- 主带点云采用 1,800 颗编号小行星的密切轨道根数和两体推进，可用于观察轨道分布。谷神星与灶神星支持单独近观。表面有测绘资料时使用观测图像或测高数据，缺少全球影像的远方矮行星在资料卡中注明示意范围。[小天体方法与来源](docs/minor-worlds.md)
- 背景为 ESA Hipparcos 主星表中 3,189 颗带有效坐标、V 星等小于 5.6 的恒星。对有自行测量的条目从 J1991.25 修正到 J2000，显示固定方向；B−V 色指数用于近似着色。有观测底图的卫星在近景加载影像，土卫六使用独立的大气材质。[ESA Hipparcos 星表 I/239](https://vizier.cfa.harvard.edu/viz-bin/VizieR?-source=I/239) · [卫星纹理与模型](textures/satellites/SOURCES.md) · [行星地形来源](textures/source/README.md)

## 操作与验证

空格切换暂停，左右方向键调整倍率，R 回到当前日期，斜杠打开天体目录，Esc 先关闭当前面板。分享观察可重现时刻、天体或区域、取景和播放设置。时间编辑使用设备本地时区，支持 2000 至 2100 年。

正式站在 `/solar-system/` 下提供 PHP 目录接口、Three.js、计算模块与本地纹理。数据库安装和 Nginx 配置见[部署说明](ops/README.md)。可分别运行以下回归校核。

```sh
node tests/solar-views.mjs
node tests/ephemeris.mjs
node tests/minor-worlds.mjs
node tests/satellites.mjs
node tests/lunar-eclipse.mjs
python3 tests/browser.py https://zorrozou.online/solar-system/
python3 tests/recovery.py https://zorrozou.online/solar-system/
python3 tests/observing-modes.py https://zorrozou.online/solar-system/
```
