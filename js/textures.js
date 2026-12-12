import * as THREE from 'three';
import { buildSurface, setLayers } from './surface-light.js';

const loader = new THREE.TextureLoader();
const surfaces = [];
let ready = false;
function status() {
    if (!ready) return;
    const previewsPending = surfaces.some((s) => s.previewPending);
    const detailsPending = surfaces.some((s) => (s.pending || s.layerPending) && s.near);
    const missingMap = surfaces.some((s) => s.previewFailed && !s.mesh.material.map);
    const detailFailed = surfaces.some((s) => s.near && s.retryAfter > 0);
    const layerFailed = surfaces.some(s => s.near && s.layerRetry > 0);
    const statusLine = document.getElementById('texture-status');
    if (previewsPending) statusLine.textContent = '场景可操作 · 正在加载预览';
    else if (detailsPending) statusLine.textContent = '场景可操作 · 正在加载高清纹理';
    else if (missingMap) statusLine.textContent = '部分天体没有载入贴图 · 已使用基础颜色';
    else if (detailFailed) statusLine.textContent = '高清纹理暂不可用 · 已保留预览';
    else if (layerFailed) statusLine.textContent = '地形或云层暂不可用 · 已保留基础表面';
    else statusLine.textContent = '场景就绪';
    document.getElementById('retry-textures').hidden =
        !surfaces.some((s) => s.previewFailed) && !detailFailed && !layerFailed;
}
export function sceneReady() {
    ready = true;
    document.getElementById('retry-textures').onclick = () => {
        for (const s of surfaces) {
            if (s.previewFailed && !s.previewPending) loadPreview(s);
            if (s.near && (s.retryAfter > 0 || s.layerRetry > 0)) {
                s.layerRetry = 0;
                s.retryAfter = 0;
                detailLevel(s, true);
            }
        }
    };
    status();
}

export function makeSurface(mesh, name) {
    const surface = {
        mesh,
        name,
        preview: null,
        detail: null,
        previewPending: false,
        previewFailed: false,
        pending: false,
        retryAfter: 0,
        near: false,
    };
    buildSurface(surface);
    surface.overviewGeometry = mesh.geometry;
    surfaces.push(surface);
    loadPreview(surface);
    return surface;
}
function loadPreview(s) {
    s.previewPending = true;
    s.previewFailed = false;
    status();
    loader.load(
        '/solar-system/textures/preview/' + s.name + '.webp?v=9',
        (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            s.preview = tex;
            s.previewPending = false;
            if (!s.near || !s.detail) setMap(s, tex);
            status();
        },
        undefined,
        () => {
            s.previewPending = false;
            s.previewFailed = true;
            status();
        }
    );
}
function setMap(surface, tex) {
    const mat = surface.mesh.material;
    if (mat.map === tex) return;
    mat.map = tex;
    mat.color.set(surface.tint);
    mat.needsUpdate = true;
}
export function detailLevel(s, near) {
    const changed = s.near !== near;
    s.near = near;
    if (changed) {
        const base = s.overviewGeometry;
        const previous = s.mesh.geometry;
        const geometry = near ? new THREE.SphereGeometry(base.parameters.radius, 128, 88) : base;
        s.mesh.geometry = geometry;
        // Jupiter's shadow overlay is attached after makeSurface. Always switch
        // it with the cloud tops, or the coarse shadow mesh sinks below them.
        for (const layer of s.mesh.children) {
            if (layer.geometry === previous) layer.geometry = geometry;
        }
        if (previous !== base) previous.dispose();
    }
    if (s.hasLayers) {
        if (near && !s.layerMap && !s.layerPending && performance.now() >= (s.layerRetry || 0)) {
            s.layerPending = true;
            status();
            loader.load('/solar-system/textures/relief/'+s.name+'.webp?v=9', (tex) => {
                s.layerPending = false;
                s.layerRetry = 0;
                if (s.near) {
                    tex.wrapS = THREE.RepeatWrapping;
                    tex.anisotropy = 2;
                    s.layerMap = tex;
                    setLayers(s, tex);
                } else tex.dispose();
                status();
            }, undefined, () => {
                s.layerPending = false;
                s.layerRetry = performance.now()+30000;
                status();
            });
        } else if (!near && s.layerMap) {
            setLayers(s, null);
            s.layerMap.dispose();
            s.layerMap = null;
        }
    }
    if (!near) {
        if (s.preview) setMap(s, s.preview);
        if (s.detail && s.preview) {
            s.detail.dispose();
            s.detail = null;
        }
        if (changed) status();
        return;
    }
    if (s.detail) {
        setMap(s, s.detail);
        if (changed) status();
        return;
    }
    if (s.pending || performance.now() < s.retryAfter) {
        if (changed) status();
        return;
    }
    s.pending = true;
    s.retryAfter = 0;
    status();
    loader.load(
        '/solar-system/textures/detail/' + s.name + '.webp?v=9',
        (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            tex.anisotropy = 4;
            s.pending = false;
            if (s.near || !s.preview) {
                s.detail = tex;
                setMap(s, tex);
            } else tex.dispose();
            status();
        },
        undefined,
        () => {
            s.pending = false;
            s.retryAfter = performance.now() + 30000;
            status();
        }
    );
}
