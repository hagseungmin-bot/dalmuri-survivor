# /// script
# dependencies = ["numpy", "pillow", "scipy"]
# ///
"""주인공 등 그림과 마법진 그림에서 게임에 쓰는 그림 세 장을 만든다.

사용: uv run scripts/portrait_assets.py [--preview 미리보기.png] [--export 폴더]

원본 두 장(src/assets/portrait/source/, 4000x6680, 도트 한 칸 = 10x10 픽셀)을 읽어서 src/assets/portrait/ 에 원본 도트 그대로(400x668) 만든다.
  portrait_alb.png  색(알베도). 원본의 한 칸을 그대로 한 픽셀로 줄인 것. 패시브 화면은 이 색을 그대로 보여 준다
  portrait_nrm.png  노멀맵. 도트 한 칸에 면 방향 하나(초록 = 위쪽). 10배로 키우면 원본과 한 칸도 안 어긋난다. 우주 가방의 입체 빛에만 쓴다
  portrait_rune.png 마법진 선 모양(흰색 + 투명도). 색과 빛 번짐은 게임이 실행할 때 입혀요
--export 를 주면 그 폴더에 노멀맵 두 가지(400x668, 4000x6680)와 불 비춘 미리보기도 저장한다.

노멀맵 만드는 법: 몸을 색으로 머리카락·피부·검은 옷으로 나누고, 덩어리마다 풍선처럼 부풀려
(Δh = -1, 가장자리 0 → 높이 = k·√(2h): 팔다리는 둥근 기둥, 몸통은 완만한 언덕) 가장자리가 둥글게 휘게 한 뒤,
그림의 명암 띠(어깨뼈·허리선·머리결·옷 주름)를 작은 굴곡으로 얹어서 높이를 만들고 기울기로 방향을 얻는다.
"""
import argparse
from pathlib import Path

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src/assets/portrait/source"
OUT = ROOT / "src/assets/portrait"
BLOCK = 10


def load_dots(path):
    """4000x6680 -> 400x668. 10x10 칸이 모두 한 색인지 확인하고 칸마다 한 픽셀로 줄인다."""
    a = np.array(Image.open(path).convert("RGBA"))
    h, w = a.shape[:2]
    assert h % BLOCK == 0 and w % BLOCK == 0, f"{path}: 크기가 10의 배수가 아니에요 {w}x{h}"
    b = a.reshape(h // BLOCK, BLOCK, w // BLOCK, BLOCK, 4).transpose(0, 2, 1, 3, 4)
    d = b[:, :, 0, 0, :]
    same = (b == d[:, :, None, None, :]).all()
    assert same, f"{path}: 한 칸 안에 다른 색이 섞여 있어요"
    return d


def inflate(mask):
    """Δh = -1 (안쪽), h = 0 (가장자리·바깥). 풍선처럼 부푼 높이를 푼다."""
    ys, xs = np.nonzero(mask)
    n = len(ys)
    if n == 0:
        return np.zeros(mask.shape)
    idx = -np.ones(mask.shape, dtype=np.int64)
    idx[ys, xs] = np.arange(n)
    pad = np.pad(idx, 1, constant_values=-1)
    rows, cols, vals = [np.arange(n)], [np.arange(n)], [np.full(n, 4.0)]
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        nb = pad[1 + ys + dy, 1 + xs + dx]
        ok = nb >= 0
        rows.append(np.arange(n)[ok])
        cols.append(nb[ok])
        vals.append(np.full(ok.sum(), -1.0))
    A = sp.csc_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n))
    sol = spla.spsolve(A, np.ones(n))
    h = np.zeros(mask.shape)
    h[ys, xs] = sol
    return h


def classes(rgb, alpha):
    """0 = 피부(윤곽선 포함), 1 = 머리카락, 2 = 검은 옷·허리띠. 바깥은 -1.
    피부는 빨간 기가 파란 기보다 훨씬 많고, 머리카락은 연보라(파란 기가 조금 많고 밝음)나 짙은 남색 윤곽선이에요.
    나머지(어두운 회색과 옷의 반짝임 띠)는 검은 옷이에요."""
    r, g, b = (rgb[..., i].astype(float) for i in range(3))
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    inside = alpha > 127
    skin = inside & (r - b >= 20)
    hair = inside & ~skin & (((b - r >= 30)) | ((lum > 0.6) & (b - r >= 5) & (b - r <= 22)))
    black = inside & ~skin & ~hair
    cls = np.full(alpha.shape, -1)
    cls[skin] = 0
    cls[hair] = 1
    cls[black] = 2
    # 한두 칸짜리 점은 이웃을 따라가게 (분류가 지글거리지 않도록)
    for k in range(3):
        m = ndi.binary_opening(cls == k, structure=np.ones((3, 3)))
        cls[(cls == k) & ~m] = -2
    holes = cls == -2
    if holes.any():
        near = ndi.distance_transform_edt(holes, return_distances=False, return_indices=True)
        cls = np.where(holes, cls[near[0], near[1]], cls)
    cls[~inside] = -1
    return cls


PAD = 90  # 그림 아래쪽은 잘린 것이지 몸 끝이 아니라서, 부풀릴 때는 아래로 더 이어진 것처럼 계산해요


def build_height(rgb, alpha, k_body=1.0, k_detail=3.2, sigma_detail=1.6, sigma_hp=9.0):
    cls = classes(rgb, alpha)
    h = np.zeros(alpha.shape)
    for c, k in ((0, k_body), (1, k_body * 1.1), (2, k_body * 0.9)):
        m = np.pad(cls == c, ((0, PAD), (0, 0)), mode="edge")
        h[cls == c] = (k * np.sqrt(2 * np.maximum(inflate(m), 0)))[: alpha.shape[0]][cls == c]
    lum = (rgb.astype(float) @ np.array([0.299, 0.587, 0.114])) / 255
    lum = np.sqrt(lum)  # 어두운 옷의 주름도 보이게
    hp = lum - ndi.gaussian_filter(lum, sigma_hp)
    inside = alpha > 127
    detail = ndi.gaussian_filter(hp * inside, sigma_detail)
    h = h + k_detail * detail * inside * 3.0
    return np.where(inside, h, 0.0), cls


def build_normal(h, alpha, strength=0.9):
    gy, gx = np.gradient(ndi.gaussian_filter(h, 0.6))
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    n[alpha <= 127] = (0, 0, 1)
    return n


def pack_normal(n, alpha, opaque):
    a = np.full(alpha.shape, 255, np.uint8) if opaque else alpha.astype(np.uint8)
    return np.dstack([((n * 0.5 + 0.5) * 255).round().astype(np.uint8), a])


def build_rune(mask):
    """흰색 + 투명도(선은 255)."""
    out = np.zeros(mask.shape + (4,), np.uint8)
    out[mask] = (255, 255, 255, 255)
    return out


def shade(rgb, n, alpha, light, ambient=0.34, gain=0.95, spec=0.35):
    """게임의 빛 계산과 같은 모양(램버트 + 반짝임)으로 한 번 비춰 본다."""
    h, w = alpha.shape
    yy, xx = np.mgrid[0:h, 0:w]
    lx, ly, lz = light
    v = np.dstack([lx - xx, yy - ly, np.full(alpha.shape, lz)]).astype(float)
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    ndl = np.clip((n * v).sum(axis=2), 0, 1)
    hv = v + np.array([0, 0, 1.0])
    hv /= np.linalg.norm(hv, axis=2, keepdims=True)
    sp_ = np.clip((n * hv).sum(axis=2), 0, 1) ** 24 * spec
    alb = (rgb / 255.0) ** 2
    c = alb * (ambient + gain * ndl)[..., None] + sp_[..., None] * np.array([1.0, 0.93, 0.8])
    out = np.sqrt(1 - np.exp(-c * 1.1))
    bg = np.array([0.10, 0.07, 0.22])
    return out * (alpha[..., None] / 255) + bg * (1 - alpha[..., None] / 255)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview")
    ap.add_argument("--export")
    ap.add_argument("--k-body", type=float, default=1.0)
    ap.add_argument("--k-detail", type=float, default=3.2)
    ap.add_argument("--strength", type=float, default=1.2)
    ap.add_argument("--no-write", action="store_true")
    a = ap.parse_args()

    char = load_dots(SRC / "portrait_4000x6680.png")
    rune = load_dots(SRC / "rune_4000x6680.png")
    rgb, alpha = char[..., :3], char[..., 3]
    print("도트", char.shape[1], "x", char.shape[0], "· 색", len(np.unique(rgb.reshape(-1, 3), axis=0)), "· 마법진 칸", int((rune[..., 3] > 0).sum()))

    h, cls = build_height(rgb, alpha, a.k_body, a.k_detail)
    n = build_normal(h, alpha, a.strength)

    if not a.no_write:
        OUT.mkdir(parents=True, exist_ok=True)
        Image.fromarray(char, "RGBA").save(OUT / "portrait_alb.png", optimize=True)
        Image.fromarray(pack_normal(n, alpha, True), "RGBA").save(OUT / "portrait_nrm.png", optimize=True)
        Image.fromarray(build_rune(rune[..., 3] > 0), "RGBA").save(OUT / "portrait_rune.png", optimize=True)
        print("저장:", OUT, f"· {char.shape[1]}x{char.shape[0]} 세 장")

    if a.export:
        ex = Path(a.export)
        ex.mkdir(parents=True, exist_ok=True)
        nm = Image.fromarray(pack_normal(n, alpha, False), "RGBA")
        nm.save(ex / "주인공_등_노멀맵_도트400x668.png", optimize=True)
        nm.resize((nm.width * BLOCK, nm.height * BLOCK), Image.NEAREST).save(ex / "주인공_등_노멀맵_원본크기4000x6680.png", optimize=True)
        print("내보내기:", ex)

    if a.preview:
        lights = [(60, 200, 90), (330, 330, 90), (200, 560, 90)]
        panels = [rgb / 255.0 * (alpha[..., None] / 255) + np.array([0.10, 0.07, 0.22]) * (1 - alpha[..., None] / 255), n * 0.5 + 0.5]
        panels[1] = panels[1] * (alpha[..., None] > 127)
        panels += [shade(rgb, n, alpha, L) for L in lights]
        crop = [p[80:668, 0:400] for p in panels]
        strip = np.concatenate(crop, axis=1)
        Image.fromarray((np.clip(strip, 0, 1) * 255).round().astype(np.uint8), "RGB").save(a.preview)
        cm = np.zeros(alpha.shape + (3,), np.uint8)
        for c, col in ((0, (240, 190, 160)), (1, (170, 160, 235)), (2, (70, 70, 90))):
            cm[cls == c] = col
        Image.fromarray(cm, "RGB").save(str(Path(a.preview).with_name("분류.png")))


main()
