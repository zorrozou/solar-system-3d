# 小天体的轨道与外形

谷神星、灶神星、阋神星、妊神星和鸟神星的位置采用 JPL Horizons 的日心几何向量。目录内的系数覆盖本应用的 2000 至 2100 年，浏览器在本地求值。输入时间使用 UT，坐标使用固定 J2000 黄道，输出单位为 AU。每 16 天采样位置和速度，以 256 天为一段拟合切比雪夫多项式，并在相邻端点匹配位置。轨道线按每月的瞬时位置和速度绘制密切椭圆。模型所用的距离与天体尺寸分别缩放。[JPL Horizons API](https://ssd-api.jpl.nasa.gov/doc/horizons.html)

2026-12-03 取数使用的小天体解依次为谷神星 48、灶神星 36、阋神星 103、妊神星 132、鸟神星 130。测试夹具来自另一次 Horizons 查询，每颗天体取 18 个偏离拟合网格的时刻，与这批 JPL 位置的最大抽样差约 7 km。该数值描述模拟器对所选轨道解的复现精度。重新生成数据可运行 `python3 ops/build-minor-catalog.py`（依赖 NumPy）。验证命令为 `node tests/minor-worlds.mjs`。

主带点云从 JPL Small-Body Database 提取 1,800 颗按编号排列的主带小行星，谷神星与灶神星在场景中各自单独绘制。每颗保留半长轴、偏心率、轨道倾角、升交点、近日点幅角、平近点角、平均运动和历元。点云按密切根数作两体近似传播，通过点的大小和亮度让轨道分布可读。这批编号靠前的天体更偏向易观测的大目标。点的视直径、点间画面密度及跨世纪的相位用于呈现总体结构。[JPL SBDB 查询接口](https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html)

谷神星和灶神星沿用 NASA Visualization Technology Applications and Development 发布的模型。颜色与切线空间法线由原 glTF 纹理缩至 1536 × 768。灶神星的三维顶点依照原模型的圆柱 UV 坐标重采样，保留南极盆地所在一侧不规则的轮廓。影像保留部分拍摄时的阴影。两天体的自转依据 IAU 推荐的自转极和角速度，纹理经度仅供地貌演示。[NASA 谷神星模型](https://science.nasa.gov/resource/ceres-3d-model/) · [NASA 灶神星模型](https://science.nasa.gov/resource/vesta-3d-model/) · [IAU 自转推荐值](https://doi.org/10.1007/s10569-017-9805-5)

妊神星的三轴半径采用 1161、852、513 km，窄环位于赤道平面，中心半径约 2287 km、宽约 70 km。该解源自恒星掩星和光变曲线。阋神星的自转采用后续测光支持的约 15.79 天。三个遥远目标的颜色和细微明暗变化为观测约束下的示意，绝对自转相位与局部地貌尚无可用于本模型的全球影像。[妊神星掩星结果](https://doi.org/10.1038/nature24051) · [阋神星自转研究](https://doi.org/10.3847/PSJ/acdd5f) · [NASA 鸟神星资料](https://science.nasa.gov/dwarf-planets/makemake/)
