# 纹理源文件 & 生成说明

## 源文件

| 星球 | 文件 | 分辨率 | 说明 |
|------|------|--------|------|
| 地球 | `earth_surface_equirectangular.png` | 8192×4096 | PNG无损，用于生成high/mid |
| 地球 | `earth_surface_equirectangular.jpg` | 8192×4096 | JPG版本 |
| 地球 | `earth_surface_preview.jpg` | 4096×2048 | 预览版，用于生成low |
| 冥王星 | `pluto_surface_equirectangular.png` | 8192×4096 | PNG无损，用于生成high/mid |
| 冥王星 | `pluto_surface_equirectangular.jpg` | 8192×4096 | JPG版本 |
| 冥王星 | `pluto_surface_preview.jpg` | 4096×2048 | 预览版，用于生成low |

## LOD 纹理生成方法

使用 Python Pillow 从源文件生成三级 LOD 纹理：

### 地球
```python
from PIL import Image

# high: PNG无损原尺寸
img = Image.open('source/earth_surface_equirectangular.png').convert('RGB')
img.save('../planets/Earth_high.jpg', 'JPEG', quality=95)

# mid: 缩放到2048x1024
img.resize((2048, 1024), Image.LANCZOS).save('../planets/Earth_mid.jpg', 'JPEG', quality=90)

# low: preview版缩放到512x256
img = Image.open('source/earth_surface_preview.jpg')
img.resize((512, 256), Image.LANCZOS).save('../planets/Earth_low.jpg', 'JPEG', quality=90)
```

### 冥王星
```python
from PIL import Image

# high: PNG无损原尺寸
img = Image.open('source/pluto_surface_equirectangular.png').convert('RGB')
img.save('../planets/Pluto_high.jpg', 'JPEG', quality=95)

# mid: 缩放到2048x1024
img.resize((2048, 1024), Image.LANCZOS).save('../planets/Pluto_mid.jpg', 'JPEG', quality=90)

# low: preview版缩放到512x256
img = Image.open('source/pluto_surface_preview.jpg')
img.resize((512, 256), Image.LANCZOS).save('../planets/Pluto_low.jpg', 'JPEG', quality=90)
```

## JS中的LOD切换逻辑

在 `solar-system.js` 动画循环中，根据摄像机距离自动切换：
- **远距离** (>80单位): `_low.jpg` (512×256)
- **中距离** (20-80): `_mid.jpg` (2048×1024)
- **近距离** (<20): `_high.jpg` (8192×4096)

## 在线观测材质

近景使用与经纬度对齐的日照、切线法线和位移。地形贴图采用线性 RGBA，RGB 表示局部坡度，A 表示相对参考半径的高程。极区法线差分按纬度修正，球面接缝沿经度环绕。近景贴图在离开天体后释放。天空、大气、太阳活动区和风带是为演示设计的图形，未接入实时气象或太阳活动数据。

- 月球的颜色来自 LRO/LROC 2025 全球镶嵌，起伏来自 LOLA 16 像素/度测高数据。数据及可视化由 NASA Scientific Visualization Studio、LROC 和 LOLA 团队提供。[NASA CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/)
- 水星采用 Becker 等人和 USGS Astrogeology Science Center 利用 MESSENGER MDIS 构建的 665 米全球 DEM，经降采样绘制陨坑坡度。[USGS MESSENGER 全球地形](https://astrogeology.usgs.gov/search/map/mercury_messenger_global_dem_665m)
- 火星采用 Mars Global Surveyor 的 MOLA MEGDR 地形，16 像素/度，来自 NASA PDS Geosciences Node。水星与火星的高程经度起点均从 0° 转到 −180° 以对齐球面纹理。[PDS MOLA MEGDR](https://pds-geosciences.wustl.edu/missions/mgs/megdr.html)
- 地球的独立云层由 Reto Stöckli / NASA GSFC 的 MODIS Blue Marble 云量镶嵌制成。夜间灯光来自本站四季演示使用的夜景，海面反射遮罩从本库日景计算。[NASA Blue Marble](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/)
- 金星用程序合成的厚云层表现可见光外观，海王星用库内云带地图调低增强图像的饱和度。太阳米粒、日珥、星环径向密度和高空风带按照演示时间重现，星环和行星的互相遮光按当前日照方向计算。
