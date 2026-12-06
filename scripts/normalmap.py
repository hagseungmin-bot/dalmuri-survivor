# /// script
# dependencies = ["numpy", "pillow", "scipy"]
# ///
"""그림 한 장에서 노멀맵을 만들고, 불을 비춘 모습 미리보기도 만든다.

사용: uv run scripts/normalmap.py 입력.png 출력_n.png [--preview 미리보기.png]

노멀맵은 OpenGL 방식(초록 = 위쪽)이고 입력과 같은 크기·같은 투명도로 나온다.
도트 그림은 도트 한 칸이 한 픽셀인 크기(예: 170x256)로 넣는다.
"""
import argparse

import numpy as np
from PIL import Image
from scipy import ndimage as ndi


def height_field(rgb, mask, bevel, dome, detail):
    lum = rgb @ np.array([0.299, 0.587, 0.114])
    dist = ndi.distance_transform_edt(mask)
    t = np.clip(dist / bevel, 0, 1)
    h_edge = np.sqrt(1 - (1 - t) ** 2) * bevel
    h_dome = ndi.gaussian_filter(mask.astype(float), 9) * bevel * 2.0
    hp = lum - ndi.gaussian_filter(lum, 3.0)
    h_detail = ndi.gaussian_filter(hp, 0.7) * bevel * 3.0
    h = h_edge + dome * h_dome + detail * h_detail
    return np.where(mask, h, 0.0)


def normals(h, strength):
    d_row, d_col = np.gradient(h)
    n = np.dstack([-d_col * strength, d_row * strength, np.ones_like(h)])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def shade(albedo, n, light, ambient=0.40, gain=0.85):
    v = np.array(light, float)
    v /= np.linalg.norm(v)
    k = ambient + gain * np.clip(n @ v, 0, 1)
    return np.clip(albedo * k[..., None], 0, 1)


def over(rgb, alpha, bg):
    return rgb * alpha[..., None] + np.array(bg) * (1 - alpha[..., None])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--preview")
    ap.add_argument("--bevel", type=float, default=4.0)
    ap.add_argument("--dome", type=float, default=0.5)
    ap.add_argument("--detail", type=float, default=0.7)
    ap.add_argument("--strength", type=float, default=0.7)
    ap.add_argument("--zoom", type=int, default=2)
    a = ap.parse_args()

    im = np.array(Image.open(a.src).convert("RGBA"), dtype=float) / 255
    rgb, alpha = im[..., :3], im[..., 3]
    mask = alpha > 0.5
    n = normals(height_field(rgb, mask, a.bevel, a.dome, a.detail), a.strength)
    n[~mask] = (0, 0, 1)

    enc = np.dstack([(n * 0.5 + 0.5) * 255, alpha * 255]).round().astype(np.uint8)
    Image.fromarray(enc, "RGBA").save(a.dst)

    if a.preview:
        bg = (0.12, 0.13, 0.20)
        flat = np.zeros_like(n)
        flat[...] = (0, 0, 1)
        panels = [
            over(shade(rgb, flat, (-0.6, 0.5, 0.62)), alpha, bg),
            over(n * 0.5 + 0.5, alpha, bg),
            over(shade(rgb, n, (-0.7, 0.5, 0.5)), alpha, bg),
            over(shade(rgb, n, (0.7, -0.4, 0.5)), alpha, bg),
        ]
        strip = np.concatenate(panels, axis=1)
        out = Image.fromarray((strip * 255).round().astype(np.uint8), "RGB")
        out = out.resize((out.width * a.zoom, out.height * a.zoom), Image.NEAREST)
        out.save(a.preview)


main()
