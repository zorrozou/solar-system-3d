# 卫星底图、坐标和时态

| 天体 | 来源及制图方式 |
| --- | --- |
| 木卫一 | 旅行者号、伽利略号 SSI 和 USGS 彩色全球镶嵌。明亮的环形沉积和暗色火口取自图像。[USGS 镶嵌产品](https://astrogeology.usgs.gov/search/map/io_galileo_ssi_voyager_color_merged_global_mosaic_1km) |
| 木卫二 | USGS 旅行者号、伽利略号 SSI 全球镶嵌图，500 米/像素。底图给出亮度和裂带形态，暖白至棕色是本图的阅读配色。[USGS 木卫二镶嵌](https://astrogeology.usgs.gov/search/map/europa_voyager_galileo_ssi_global_mosaic_500m) |
| 木卫三 | 旅行者号、伽利略号 SSI 彩色镶嵌图，1.435 km/像素；重采样为 WebP。极区缺测使用斜纹。[USGS 木卫三镶嵌](https://astrogeology.usgs.gov/search/map/ganymede_voyager_galileo_ssi_color_global_mosaic_1_4km) |
| 木卫四 | 旅行者号、伽利略号 SSI 灰度镶嵌，1 km/像素；显示采用中性偏暖的色调。极区缺测使用斜纹。[USGS 木卫四镶嵌](https://astrogeology.usgs.gov/search/map/callisto_galileo_voyager_global_mosaic_1km) |
| 土卫六 | 可见光中的橙色霾与临边高层散射采用程序着色示意。地表雷达图层未叠加到可见光云层上。[NASA 土卫六](https://science.nasa.gov/saturn/moons/titan/) |
| 海卫一 | 旅行者二号的全球彩色镶嵌图 PIA18668，由 Paul Schenk 使用 Voyager 数据编制。比例缩小，缺测区域使用中性斜纹。图像署名 NASA / JPL-Caltech / Lunar & Planetary Institute。[NASA 原图与说明](https://science.nasa.gov/resource/map-of-triton/) |

半径来自 [JPL 卫星物理参数](https://ssd.jpl.nasa.gov/sats/phys_par/)。木星四大卫星的位置及速度采用仓库内 Astronomy Engine 2.1.19 的 L1.2 截断模型，从 J2000 地球赤道转换至 J2000 黄道。土卫六、海卫一采用 [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) 输出的母星中心几何密切轨道根数，参考平面为 J2000 黄道。土卫六每 5 个 TDB 日取样，海卫一每 20 个 TDB 日取样；平滑分量插值后解开普勒方程。参数文件可以用 `python3 ops/build-satellite-elements.py` 重新生成。卫星核分别为 SAT441L 和 NEP098_MERGED。

公共时间范围为公历 2000 至 2100 年。计算把 TT 近似为 TDB；两者之间毫秒量级的周期差异对这套模型可以忽略。轨道线是当前密切轨道的示意，卫星表面以同步自转近似定向。贴图观测年代独立于模拟日期。卫星所受日光按实际母星距离和视圆盘重叠计算，近似取卫星中心的日照比例。木星云顶的卫星影子逐像素按半影内太阳圆面的遮蔽面积计算。画面中公转距离相对各自母星均为线性缩放，卫星外观半径另行放大。

独立矢量检查使用每隔 37 天的半日历元，两端覆盖整个公历日期范围，共 998 个时点。相对 Horizons，土卫六的最大位置偏差约 60 km，海卫一约 20 km。这些数值描述抽样残差。精确掩食接触时刻可在 Horizons 或专业卫星历表中查询。
