"""Stitch verified CC-BY-SA-3.0 RVCE campus photographs into a seamless 2:1 equirectangular panorama."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
CAMPUS_DIR = ROOT / "public" / "campus"
SRC_NAMES = ["admin.jpg", "mechanical.jpg", "sir-m-v-hostel.jpg"]

WIDTH, HEIGHT = 2048, 1024
BAND_TOP = int(HEIGHT * 0.32)
BAND_BOT = int(HEIGHT * 0.78)
BAND_H = BAND_BOT - BAND_TOP


def load_and_normalize(path: Path, target_w: int, target_h: int) -> np.ndarray:
    img = Image.open(path).convert("RGB")
    # Crop slightly off outer borders to remove vignetting, keeping main architecture & grounds.
    w, h = img.size
    img = img.crop((int(w * 0.02), int(h * 0.04), int(w * 0.98), int(h * 0.96)))
    img = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
    arr = np.asarray(img, dtype=np.float32)
    # Match mid-tone exposure subtly across the three cameras without blowing highlights.
    mean_lum = float(arr.mean())
    if mean_lum > 1.0:
        arr = np.clip(arr * (132.0 / mean_lum) ** 0.45, 0, 255)
    return arr


def main() -> None:
    overlap = 180
    n = len(SRC_NAMES)
    tile_w = WIDTH // n + overlap

    tiles = [load_and_normalize(CAMPUS_DIR / name, tile_w, BAND_H) for name in SRC_NAMES]

    # Sample sky and ground tones directly from the real photographs for zenith/nadir fill.
    sky_sample = np.mean([t[:24, :, :].mean(axis=(0, 1)) for t in tiles], axis=0)
    ground_sample = np.mean([t[-24:, :, :].mean(axis=(0, 1)) for t in tiles], axis=0)

    # Assemble panoramic horizon belt with circular cosine feathering so u=0 wraps seamlessly to u=WIDTH.
    belt = np.zeros((BAND_H, WIDTH, 3), dtype=np.float32)
    weights = np.zeros((BAND_H, WIDTH, 1), dtype=np.float32)
    ramp = np.linspace(0.0, 1.0, overlap, dtype=np.float32)
    smooth_in = 0.5 - 0.5 * np.cos(np.pi * ramp)
    mask_1d = np.ones((tile_w,), dtype=np.float32)
    mask_1d[:overlap] = smooth_in
    mask_1d[-overlap:] = smooth_in[::-1]
    mask_2d = mask_1d[None, :, None]

    step = WIDTH // n
    for idx, tile in enumerate(tiles):
        start_x = idx * step - overlap // 2
        xs = (np.arange(tile_w) + start_x) % WIDTH
        belt[:, xs, :] += tile * mask_2d
        weights[:, xs, :] += mask_2d

    belt = np.clip(belt / np.maximum(weights, 1e-4), 0, 255)

    # Build full 2:1 equirectangular canvas with sky zenith & soft ground nadir gradients.
    pano = np.zeros((HEIGHT, WIDTH, 3), dtype=np.float32)
    ys = np.linspace(0.0, 1.0, HEIGHT, dtype=np.float32)[:, None, None]

    zenith_col = np.array([104.0, 154.0, 206.0], dtype=np.float32)
    horizon_sky = np.clip(sky_sample * 0.72 + np.array([62.0, 74.0, 82.0]), 0, 255)
    nadir_col = np.clip(ground_sample * 0.58 + np.array([28.0, 32.0, 28.0]), 0, 255)

    sky_t = np.clip(ys / 0.45, 0.0, 1.0) ** 0.75
    sky_grad = zenith_col * (1.0 - sky_t) + horizon_sky * sky_t
    ground_t = np.clip((ys - 0.65) / 0.35, 0.0, 1.0) ** 0.8
    ground_grad = horizon_sky * (1.0 - ground_t) + nadir_col * ground_t
    pano = np.where(ys < 0.65, sky_grad, ground_grad)
    pano = np.broadcast_to(pano, (HEIGHT, WIDTH, 3)).copy()

    # Alpha-feather the stitched photographic belt vertically into sky & ground bands.
    v_alpha = np.ones((BAND_H, 1, 1), dtype=np.float32)
    feather_top = int(BAND_H * 0.22)
    feather_bot = int(BAND_H * 0.22)
    v_alpha[:feather_top, 0, 0] = 0.5 - 0.5 * np.cos(np.pi * np.linspace(0.0, 1.0, feather_top))
    v_alpha[-feather_bot:, 0, 0] = 0.5 - 0.5 * np.cos(np.pi * np.linspace(1.0, 0.0, feather_bot))

    pano[BAND_TOP:BAND_BOT] = pano[BAND_TOP:BAND_BOT] * (1.0 - v_alpha) + belt * v_alpha

    # Soft wrap-around check & save high-quality 2:1 JPEG.
    out = Image.fromarray(np.clip(pano, 0, 255).astype(np.uint8))
    # Mild edge micro-smoothing solely along vertical band seam region for seamless look-up/down.
    blurred = out.filter(ImageFilter.GaussianBlur(radius=1.2))
    out_arr = np.asarray(out, dtype=np.float32)
    blur_arr = np.asarray(blurred, dtype=np.float32)
    keep = np.zeros((HEIGHT, 1, 1), dtype=np.float32)
    keep[BAND_TOP + feather_top // 2 : BAND_BOT - feather_bot // 2] = 1.0
    final_arr = out_arr * keep + blur_arr * (1.0 - keep)

    out_path = CAMPUS_DIR / "rvce-panorama-stitched.jpg"
    Image.fromarray(np.clip(final_arr, 0, 255).astype(np.uint8)).save(
        out_path, format="JPEG", quality=90, optimize=True
    )
    print(f"Stitched 360 panorama -> {out_path} ({WIDTH}x{HEIGHT})")
    print("Sampled sky RGB:", np.round(sky_sample, 1).tolist(), "ground RGB:", np.round(ground_sample, 1).tolist())


if __name__ == "__main__":
    main()
