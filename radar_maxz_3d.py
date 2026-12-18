#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
radar_maxz_3d.py
================
IMD / IRIS style  "MAX_Z with panels"  PNG / GIF  ->  pseudo-3D reflectivity volume
-> isosurfaces (Matplotlib PNG + interactive Plotly HTML), CAPPI slices, storm statistics,
   NPZ / NetCDF export.

IMPORTANT (scientific honesty)
------------------------------
A MAX_Z-with-panels image contains only THREE orthogonal max-projections:
    plan  P(x,y)   = max_z  Z
    E-W   S1(x,z)  = max_y  Z
    N-S   S2(y,z)  = max_x  Z
The 3D field cannot be recovered uniquely from them. We compute the *visual hull*
        V(x,y,z) = min( P(x,y), S1(x,z), S2(y,z) )
which is the LARGEST volume consistent with all projections (an upper bound).
"Ghost" columns/pillars appear when two storms share an x or y coordinate. We therefore
report a consistency score and offer ghost suppression, but the result is a *visual aid*,
not a measurement. For real 3D use the raw volume (IRIS RAW / ODIM-HDF5 / NetCDF).

Usage
-----
  python radar_maxz_3d.py anim_maxz.gif  --radar paradeep --out out --png --html --debug
  python radar_maxz_3d.py maxz.png       --radar patna    --geojson bihar_districts.geojson --png
  python radar_maxz_3d.py frames/        --clutter-frac 0.9 --stats --npz

Dependencies:  numpy scipy scikit-image matplotlib pillow   (+ plotly for --html, xarray+netCDF4 for --netcdf)
"""
from __future__ import annotations

import argparse
import csv
import json
import logging
import math
import re
import sys
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Iterable, Optional

import numpy as np
from PIL import Image, ImageSequence
from scipy import ndimage as ndi
from skimage import color as skcolor
from skimage import measure

log = logging.getLogger("maxz3d")

# --------------------------------------------------------------------------------------
# 0. CONSTANTS / PRESETS
# --------------------------------------------------------------------------------------
R_EARTH_KM = 6371.0088
FLOOR_DBZ = 0.0           # value used for "no echo / below colour-table start"

# Radar sites (lat, lon). Comprehensive IMD operational DWR network.
RADARS = {
    "patna": (25.5941, 85.0877),
    "ptn": (25.5941, 85.0877),
    "delhi": (28.5651, 77.1033),
    "kolkata": (22.5726, 88.3639),
    "kol": (22.5726, 88.3639),
    "mumbai": (19.0760, 72.8777),
    "vrv": (19.0760, 72.8777),
    "lucknow": (26.7606, 80.8893),
    "lkn": (26.7606, 80.8893),
    "bhopal": (23.2599, 77.4126),
    "bhp": (23.2599, 77.4126),
    "hyderabad": (17.4065, 78.4772),
    "hyd": (17.4065, 78.4772),
    "chennai": (13.0827, 80.2707),
    "cni": (13.0827, 80.2707),
    "visakhapatnam": (17.6868, 83.2185),
    "vsk": (17.6868, 83.2185),
    "paradip": (20.3167, 86.6111),
    "paradeep": (20.3167, 86.6111),
    "pdp": (20.3167, 86.6111),
    "jaipur": (26.9124, 75.7873),
    "jpr": (26.9124, 75.7873),
    "kochi": (9.9312, 76.2673),
    "koc": (9.9312, 76.2673),
    "patiala": (30.3398, 76.3869),
    "ptl": (30.3398, 76.3869),
    "agartala": (23.8869, 91.2619),
    "agt": (23.8869, 91.2619),
    "mohanbari": (27.4836, 95.0176),
    "mbr": (27.4836, 95.0176),
    "sriharikota": (13.7205, 80.2298),
    "shr": (13.7205, 80.2298),
    "karaikal": (10.9254, 79.8381),
    "kkl": (10.9254, 79.8381),
    "machilipatnam": (16.1875, 81.1389),
    "mpt": (16.1875, 81.1389),
    "gopalpur": (19.2732, 84.9045),
    "gop": (19.2732, 84.9045),
    "goa": (15.4909, 73.8278),
    "srinagar": (34.0836, 74.7973),
    "srn": (34.0836, 74.7973),
    "mukteshwar": (29.4650, 79.6440),
    "mks": (29.4650, 79.6440),
    "bhuj": (23.2500, 69.6667),
    "bhj": (23.2500, 69.6667),
    "nagpur": (21.1458, 79.0882),
    "ngp": (21.1458, 79.0882),
    "sohra": (25.2600, 91.7300),
    "cpj": (25.2600, 91.7300),
    "thiruvananthapuram": (8.5241, 76.9366),
    "tvm": (8.5241, 76.9366),
}

# Legend of IMD IRIS MAX_Z product, extracted from your GIF (15 bins, 20..60 dBZ, step 2.667).
# Order: lowest dBZ -> highest dBZ.
DEFAULT_LEGEND_RGB = [
    (26, 0, 125), (28, 5, 191), (5, 48, 245), (0, 121, 255), (26, 163, 255),
    (83, 209, 255), (179, 241, 255), (255, 255, 255), (255, 248, 193), (255, 230, 0),
    (255, 187, 0), (255, 115, 0), (255, 63, 0), (240, 0, 0), (203, 0, 0),
]


# --------------------------------------------------------------------------------------
# 1. GEO HELPERS
# --------------------------------------------------------------------------------------
def aeqd_forward(lat, lon, lat0, lon0):
    """lat/lon (deg) -> x(east), y(north) in km, azimuthal-equidistant about the radar."""
    phi, lam = np.radians(lat), np.radians(lon)
    phi0, lam0 = math.radians(lat0), math.radians(lon0)
    dl = lam - lam0
    cosc = np.sin(phi0) * np.sin(phi) + np.cos(phi0) * np.cos(phi) * np.cos(dl)
    c = np.arccos(np.clip(cosc, -1, 1))
    k = np.where(c < 1e-9, 1.0, c / np.maximum(np.sin(c), 1e-12))
    x = R_EARTH_KM * k * np.cos(phi) * np.sin(dl)
    y = R_EARTH_KM * k * (np.cos(phi0) * np.sin(phi) - np.sin(phi0) * np.cos(phi) * np.cos(dl))
    return x, y


def aeqd_inverse(x, y, lat0, lon0):
    """x,y (km) -> lat, lon (deg)."""
    phi0, lam0 = math.radians(lat0), math.radians(lon0)
    rho = np.hypot(x, y)
    c = rho / R_EARTH_KM
    sc, cc = np.sin(c), np.cos(c)
    rho_safe = np.where(rho < 1e-9, 1.0, rho)
    phi = np.arcsin(np.clip(cc * math.sin(phi0) + np.where(rho < 1e-9, 0, y * sc * math.cos(phi0) / rho_safe), -1, 1))
    lam = lam0 + np.arctan2(x * sc, rho_safe * math.cos(phi0) * cc - y * math.sin(phi0) * sc)
    return np.degrees(phi), np.degrees(lam)


def beam_height_km(range_km, elev_deg=0.2, ke=4.0 / 3.0, antenna_km=0.0):
    """Beam-centre height above radar for standard refraction (4/3 Earth radius model)."""
    re = ke * R_EARTH_KM
    th = np.radians(elev_deg)
    return np.sqrt(range_km ** 2 + re ** 2 + 2 * range_km * re * np.sin(th)) - re + antenna_km


# --------------------------------------------------------------------------------------
# 2. PALETTE (colour -> dBZ)
# --------------------------------------------------------------------------------------
@dataclass
class Palette:
    rgb: np.ndarray                      # (N,3) uint8, lowest dBZ first
    edges: np.ndarray                    # (N+1,) dBZ

    @property
    def centers(self) -> np.ndarray:
        return 0.5 * (self.edges[:-1] + self.edges[1:])

    @property
    def white_index(self) -> Optional[int]:
        w = np.where((self.rgb == 255).all(1))[0]
        return int(w[0]) if len(w) else None

    @classmethod
    def default(cls) -> "Palette":
        rgb = np.array(DEFAULT_LEGEND_RGB, dtype=np.uint8)
        return cls(rgb, np.linspace(20.0, 60.0, len(rgb) + 1))

    @classmethod
    def from_legend(cls, img: np.ndarray, vmin=20.0, vmax=60.0, min_bins=8) -> "Palette":
        """Auto-detect the vertical colour legend (stack of equal-height swatches, top = highest)."""
        H, W, _ = img.shape
        best = []
        for x in range(int(W * 0.55), W):
            col = img[:, x]
            chg = np.any(col[1:] != col[:-1], axis=1)
            starts = np.r_[0, np.where(chg)[0] + 1]
            ends = np.r_[starts[1:], H]
            chain, cur = [], []
            for s, e in zip(starts, ends):
                L = e - s
                c = tuple(int(v) for v in col[s])
                if 8 <= L <= 40 and c != (0, 0, 0) and (not cur or abs(L - (cur[-1][1] - cur[-1][0])) <= 2):
                    cur.append((s, e, c))
                else:
                    if len(cur) > len(chain):
                        chain = cur
                    cur = [(s, e, c)] if 8 <= L <= 40 and c != (0, 0, 0) else []
            if len(cur) > len(chain):
                chain = cur
            if len(chain) > len(best):
                best = chain
        if len(best) < min_bins:
            log.warning("Legend auto-detect failed -> using built-in default palette")
            return cls.default()
        rgb = np.array([c for _, _, c in best][::-1], dtype=np.uint8)      # bottom(low) -> top(high)
        log.info("Legend detected: %d bins", len(rgb))
        return cls(rgb, np.linspace(vmin, vmax, len(rgb) + 1))

    def level_color(self, level_dbz: float):
        i = int(np.clip(np.searchsorted(self.edges, level_dbz, side="right") - 1, 0, len(self.rgb) - 1))
        return tuple(self.rgb[i] / 255.0)


# --------------------------------------------------------------------------------------
# 3. LAYOUT (where are the plan map and the two side panels?)
# --------------------------------------------------------------------------------------
@dataclass
class Layout:
    mx0: int            # left  border column of plan map
    my0: int            # top   border row    of plan map (= bottom border of top panel)
    mx1: int            # right border column of plan map (= left border of right panel)
    my1: int            # bottom border row   of plan map
    range_km: float = 250.0
    zmax_km: float = 15.0

    @property
    def px_per_km(self) -> float:                 # horizontal scale of the map
        return (self.mx1 - self.mx0) / (2 * self.range_km)

    @property
    def cx(self) -> float:
        return 0.5 * (self.mx0 + self.mx1)

    @property
    def cy(self) -> float:
        return 0.5 * (self.my0 + self.my1)

    @property
    def panel_px(self) -> int:                    # thickness of the side panels
        return self.my0

    @property
    def z_px_per_km(self) -> float:
        return self.panel_px / self.zmax_km

    @classmethod
    def detect(cls, img: np.ndarray, range_km=250.0, zmax_km=None) -> "Layout":
        H, W, _ = img.shape
        black = img.max(2) <= 20
        rows, cols = black.sum(1), black.sum(0)
        rq = np.where(rows >= 0.5 * W)[0]
        cq = np.where(cols >= 0.5 * H)[0]
        try:
            my0, my1 = int(rq[0]), int(rq[-1])
            mx0 = int(cq[0])
            mx1 = int(next(c for c in cq if c - mx0 > 0.4 * W))
            if my1 - my0 < 0.4 * H:
                raise ValueError
        except Exception:
            log.warning("Layout auto-detect failed -> assuming 880x720 IRIS layout")
            my0, my1, mx0, mx1 = 200, 719, 0, 519

        if zmax_km is None or zmax_km <= 0:
            if H == 770 and W == 1078:
                zmax_km = 20.0
            elif H == 720 and W == 880:
                zmax_km = 15.0
            elif W > 1000:
                zmax_km = 20.0
            else:
                zmax_km = 15.0

        lay = cls(mx0, my0, mx1, my1, range_km, zmax_km)
        log.info("Layout detected: map x[%d..%d] y[%d..%d], zmax=%.1f km", mx0, mx1, my0, my1, zmax_km)
        return lay


# --------------------------------------------------------------------------------------
# 4. FRAME LOADING
# --------------------------------------------------------------------------------------
@dataclass
class Frame:
    rgb: np.ndarray
    source: str
    index: int
    time_utc: Optional[datetime] = None

    @property
    def label(self) -> str:
        return self.time_utc.strftime("%Y-%m-%d %H:%M:%S UTC") if self.time_utc else f"{Path(self.source).stem}#{self.index}"


_FNAME_TS = re.compile(r"(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})")


def _parse_time(comment: Optional[str], fname: str, tz_offset_min: int) -> Optional[datetime]:
    if comment:
        try:
            t = datetime.fromisoformat(comment.strip().replace("Z", ""))
            return (t - timedelta(minutes=tz_offset_min)).replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    m = _FNAME_TS.search(Path(fname).stem)
    if m:
        try:
            yy, mo, dd, hh, mi, ss = map(int, m.groups())
            return datetime(2000 + yy, mo, dd, hh, mi, ss, tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


def load_frames(inputs: Iterable[str], tz_offset_min=330, dedupe=True) -> list[Frame]:
    """PNG/JPG/GIF (all GIF frames) or folders. GIF comments carry IST time -> converted to UTC."""
    paths: list[Path] = []
    for p in map(Path, inputs):
        if p.is_dir():
            paths += sorted(q for q in p.iterdir() if q.suffix.lower() in {".png", ".jpg", ".jpeg", ".gif"})
        else:
            paths.append(p)
    frames: list[Frame] = []
    for p in paths:
        im = Image.open(p)
        if getattr(im, "is_animated", False):
            for i, fr in enumerate(ImageSequence.Iterator(im)):
                c = fr.info.get("comment")
                c = c.decode(errors="ignore") if isinstance(c, bytes) else c
                frames.append(Frame(np.array(fr.convert("RGB")), str(p), i, _parse_time(c, p.name, tz_offset_min)))
        else:
            c = im.info.get("comment")
            c = c.decode(errors="ignore") if isinstance(c, bytes) else c
            frames.append(Frame(np.array(im.convert("RGB")), str(p), 0, _parse_time(c, p.name, 0)))
    if dedupe:                                    # animated GIFs often repeat a scan
        seen, out = set(), []
        for f in frames:
            key = f.time_utc or (f.source, f.index)
            if key not in seen:
                seen.add(key)
                out.append(f)
        if len(out) != len(frames):
            log.info("Removed %d duplicate-time frames", len(frames) - len(out))
        frames = out
    return frames


# --------------------------------------------------------------------------------------
# 5. DECODER  (RGB image -> dBZ arrays P, EW, NS)
# --------------------------------------------------------------------------------------
@dataclass
class DecodeConfig:
    max_delta_e: float = 6.0          # CIELAB tolerance (GIF/PNG: 4-8, JPEG: 12-18)
    min_component_px: int = 3         # remove speckle smaller than this (2D)
    line_fill_passes: int = 2         # repair thin black grid/ring lines crossing echoes
    clutter_frac: float = 0.0         # >0 enables temporal clutter map on the plan view (e.g. 0.9)


class MaxZDecoder:
    def __init__(self, layout: Layout, palette: Palette, cfg: DecodeConfig):
        self.L, self.pal, self.cfg = layout, palette, cfg
        self._lab_pal = skcolor.rgb2lab(palette.rgb[None].astype(np.float64) / 255.0)[0]

    # -- colour -> bin index (-1 = not an echo colour) -----------------------------
    def _bins(self, rgb: np.ndarray) -> np.ndarray:
        flat = rgb.reshape(-1, 3)
        uniq, inv = np.unique(flat, axis=0, return_inverse=True)
        lab = skcolor.rgb2lab(uniq[None].astype(np.float64) / 255.0)[0]
        d = np.linalg.norm(lab[:, None, :] - self._lab_pal[None], axis=2)
        j = d.argmin(1)
        ok = d[np.arange(len(uniq)), j] <= self.cfg.max_delta_e
        table = np.where(ok, j, -1).astype(np.int16)
        return table[inv.reshape(-1)].reshape(rgb.shape[:2])

    def _repair(self, bins: np.ndarray, rgb: np.ndarray) -> np.ndarray:
        b = bins.copy()
        # (a) pure white is also paper/label colour -> accept only if touching another echo colour
        w = self.pal.white_index
        if w is not None:
            other = ((b >= 0) & (b != w)).astype(np.uint8)
            near = ndi.maximum_filter(other, size=3) > 0
            b[(b == w) & ~near] = -1
        # (b) bridge thin black / dark-grey lines (frames, grid, range rings, borders)
        line = rgb.max(2) <= 60
        for _ in range(self.cfg.line_fill_passes):
            dil = ndi.maximum_filter(b, size=3)
            cnt = ndi.uniform_filter((b >= 0).astype(np.float32), size=3) * 9
            fill = line & (b < 0) & (dil >= 0) & (cnt >= 3)
            b[fill] = dil[fill]
        # (c) drop 2D speckle
        if self.cfg.min_component_px > 1:
            lab, n = ndi.label(b >= 0, structure=np.ones((3, 3)))
            if n:
                size = np.bincount(lab.ravel())
                small = size < self.cfg.min_component_px
                small[0] = False
                b[small[lab]] = -1
        return b

    def decode_bins(self, rgb: np.ndarray) -> np.ndarray:
        return self._repair(self._bins(rgb), rgb)

    def bins_to_dbz(self, bins: np.ndarray) -> np.ndarray:
        out = np.full(bins.shape, FLOOR_DBZ, dtype=np.float32)
        m = bins >= 0
        out[m] = self.pal.centers[bins[m]].astype(np.float32)
        return out

    # -- split into the three views ---------------------------------------------------
    def split(self, bins: np.ndarray) -> dict:
        L = self.L
        W = bins.shape[1]
        P = bins[L.my0 + 1:L.my1, L.mx0 + 1:L.mx1]                          # (ny_img, nx)   row0 = north
        EW = bins[0:L.my0, L.mx0 + 1:L.mx1]                                 # (z_rows, nx)   row0 = top
        x_end = min(W, L.mx1 + 1 + L.panel_px)
        NS = bins[L.my0 + 1:L.my1, L.mx1 + 1:x_end]                         # (ny_img, z_cols)
        return dict(P=P[::-1], EW=EW[::-1].T, NS=NS[::-1])                  # P[y(S->N), x], EW[x, z], NS[y, z]


# --------------------------------------------------------------------------------------
# 6. VOLUME
# --------------------------------------------------------------------------------------
@dataclass
class Volume:
    V: np.ndarray                      # (ny, nx, nz) dBZ  (FLOOR_DBZ = no echo)
    x: np.ndarray
    y: np.ndarray
    z: np.ndarray
    time_utc: Optional[datetime]
    radar: tuple
    consistency: dict = field(default_factory=dict)

    @property
    def d(self):
        return (float(self.y[1] - self.y[0]), float(self.x[1] - self.x[0]), float(self.z[1] - self.z[0]))


def _block_max(a: np.ndarray, fy: int, fx: int) -> np.ndarray:
    ny, nx = (a.shape[0] // fy) * fy, (a.shape[1] // fx) * fx
    a = a[:ny, :nx]
    return a.reshape(ny // fy, fy, nx // fx, fx).max(axis=(1, 3))


def _pool_1d(a: np.ndarray, factor: int, axis: int) -> np.ndarray:
    n = (a.shape[axis] // factor) * factor
    a = np.take(a, np.arange(n), axis=axis)
    shp = list(a.shape)
    shp[axis:axis + 1] = [n // factor, factor]
    return a.reshape(shp).max(axis=axis + 1)


def build_volume(dec: MaxZDecoder, bins: np.ndarray, time_utc, radar, fh=2, dz_km=0.5,
                 method="min", min_voxels=8) -> Volume:
    L = dec.L
    parts = dec.split(bins)
    P = dec.bins_to_dbz(parts["P"])
    EW = dec.bins_to_dbz(parts["EW"])
    NS = dec.bins_to_dbz(parts["NS"])

    # horizontal pooling (fh image-pixels -> one grid cell)
    P = _block_max(P, fh, fh)
    EW = _pool_1d(EW, fh, axis=0)
    NS = _pool_1d(NS, fh, axis=0)

    # vertical binning of both side panels (z rows -> dz_km layers)
    zpx = (np.arange(EW.shape[1]) + 0.5) / L.z_px_per_km
    nz = int(math.ceil(L.zmax_km / dz_km))
    zb = np.minimum((zpx // dz_km).astype(int), nz - 1)

    def zbin(a):                                    # a: (n, zpx) -> (n, nz)
        out = np.full((a.shape[0], nz), FLOOR_DBZ, np.float32)
        for k in range(nz):
            sel = zb == k
            if sel.any():
                out[:, k] = a[:, sel].max(axis=1)
        return out

    EWz = zbin(EW)
    zpx_ns = (np.arange(NS.shape[1]) + 0.5) / L.z_px_per_km
    zb_ns = np.minimum((zpx_ns // dz_km).astype(int), nz - 1)
    NSz = np.full((NS.shape[0], nz), FLOOR_DBZ, np.float32)
    for k in range(nz):
        sel = zb_ns == k
        if sel.any():
            NSz[:, k] = NS[:, sel].max(axis=1)

    ny, nx = P.shape
    n_ns = NSz.shape[0]
    ny = min(ny, n_ns)
    P, NSz = P[:ny], NSz[:ny]
    EWz = EWz[:nx]

    # ----- the reconstruction -----
    p3, e3, n3 = P[:, :, None], EWz[None, :, :], NSz[:, None, :]
    hull = np.minimum(p3, np.minimum(e3, n3))
    if method == "min":
        V = hull
    elif method == "mean":                          # smoother, NOT an upper bound -> cosmetic
        mean = (p3 + e3 + n3) / 3.0
        V = np.where(hull > FLOOR_DBZ + 1e-3, mean, FLOOR_DBZ)
    else:
        raise ValueError(method)
    V = V.astype(np.float32)

    # ghost suppression: remove tiny 3D blobs
    if min_voxels > 1:
        lab, n = ndi.label(V > 20.0, structure=np.ones((3, 3, 3)))
        if n:
            size = np.bincount(lab.ravel())
            small = size < min_voxels
            small[0] = False
            V[small[lab]] = FLOOR_DBZ

    # consistency: how much of each projection is reproduced by the volume
    def rec(proj, target):
        m = target > 20.0
        return float((proj[m] >= target[m] - 0.01).mean()) if m.any() else float("nan")

    cons = dict(plan=rec(V.max(2), P), ew=rec(V.max(0), EWz), ns=rec(V.max(1), NSz))

    s = L.px_per_km
    km_per_cell = fh / s
    x = (np.arange(nx) + 0.5) * km_per_cell - L.range_km
    y = (np.arange(ny) + 0.5) * km_per_cell - L.range_km
    z = (np.arange(nz) + 0.5) * dz_km

    # Mask out voxels strictly outside radar circular surveillance coverage
    X_grid, Y_grid = np.meshgrid(x, y)
    outside_range = (X_grid**2 + Y_grid**2) > (L.range_km * 1.01)**2
    V[outside_range, :] = 0.0

    return Volume(V, x, y, z, time_utc, radar, cons)


def apply_clutter_map(frames_bins: list[np.ndarray], layout: Layout, frac: float) -> list[np.ndarray]:
    """Plan-view only: pixels that carry an echo in >= frac of all frames are treated as permanent clutter."""
    if frac <= 0 or len(frames_bins) < 6:
        if frac > 0:
            log.warning("Clutter map needs >= 6 frames; skipped")
        return frames_bins
    L = layout
    st = np.stack([b[L.my0 + 1:L.my1, L.mx0 + 1:L.mx1] >= 0 for b in frames_bins])
    static = st.mean(0) >= frac
    log.info("Clutter map: %d px flagged (%.2f%% of plan)", static.sum(), 100 * static.mean())
    out = []
    for b in frames_bins:
        b = b.copy()
        sub = b[L.my0 + 1:L.my1, L.mx0 + 1:L.mx1]
        sub[static] = -1
        out.append(b)
    return out


# --------------------------------------------------------------------------------------
# 7. ANALYSIS
# --------------------------------------------------------------------------------------
def storm_stats(v: Volume) -> dict:
    dy, dx, dz = v.d
    V = v.V
    P = V.max(2)
    out = dict(time=v.time_utc.isoformat() if v.time_utc else "", max_dbz_plan=float(P.max()))
    for thr in (30, 40):
        out[f"area_ge{thr}_km2"] = float((P >= thr).sum() * dx * dy)
        m = V >= thr
        out[f"echo_top_ge{thr}_km"] = float(v.z[np.where(m.any((0, 1)))[0].max()] + dz / 2) if m.any() else 0.0
    out["echo_top_ge20_km"] = float(v.z[np.where((V >= 20).any((0, 1)))[0].max()] + dz / 2) if (V >= 20).any() else 0.0
    out["volume_ge30_km3_UPPER_BOUND"] = float((V >= 30).sum() * dx * dy * dz)
    out.update({f"consistency_{k}": c for k, c in v.consistency.items()})
    return out


def cappi(v: Volume, h_km: float) -> np.ndarray:
    k = int(np.clip(round((h_km - v.z[0]) / (v.z[1] - v.z[0])), 0, len(v.z) - 1))
    return v.V[:, :, k]


def to_latlon_grid(v: Volume):
    X, Y = np.meshgrid(v.x, v.y)
    return aeqd_inverse(X, Y, *v.radar)


# --------------------------------------------------------------------------------------
# 8. BOUNDARIES (GeoJSON, no geopandas needed)
# --------------------------------------------------------------------------------------
def load_geojson_lines(path: str, radar: tuple, range_km: float):
    gj = json.load(open(path, encoding="utf-8"))
    feats = gj["features"] if gj.get("type") == "FeatureCollection" else [gj]
    lines = []

    def add(ring):
        a = np.asarray(ring, dtype=float)
        x, y = aeqd_forward(a[:, 1], a[:, 0], *radar)
        keep = np.hypot(x, y) <= range_km * 1.05
        if keep.sum() > 1:
            x, y = np.where(keep, x, np.nan), np.where(keep, y, np.nan)
            lines.append((x, y))

    def walk(g):
        t = g["type"]
        if t == "Polygon":
            for r in g["coordinates"]:
                add(r)
        elif t == "MultiPolygon":
            for poly in g["coordinates"]:
                for r in poly:
                    add(r)
        elif t == "LineString":
            add(g["coordinates"])
        elif t == "MultiLineString":
            for r in g["coordinates"]:
                add(r)
        elif t == "GeometryCollection":
            for gg in g["geometries"]:
                walk(gg)

    for f in feats:
        walk(f["geometry"] if "geometry" in f else f)
    return lines


def classify_convective_dbz(dbz: float) -> str:
    """Classify reflectivity into standard meteorological convective storm categories."""
    if dbz < 15.0:
        return "clouds"      # < 10 dBZ (Clouds & Aerosols)
    elif dbz < 28.0:
        return "drizzle"     # 20 dBZ (Drizzle & Light Rain)
    elif dbz < 40.0:
        return "moderate"    # 35 dBZ (Moderate Rain)
    elif dbz < 50.0:
        return "heavy"       # 45 dBZ (Heavy Storm)
    elif dbz < 60.0:
        return "hail"        # 55 dBZ (Hail Core)
    else:
        return "severe"      # 65+ dBZ (Severe / Tornadic Storm)


def export_voxels_json(v: Volume, out_json: Path, min_dbz: float = 18.0, max_points: int = 40000):
    """Export georeferenced 3D voxel point cloud with convective category classification."""
    # Find all points >= min_dbz
    iy, ix, iz = np.where(v.V >= min_dbz)

    xs_km = v.x[ix]
    ys_km = v.y[iy]
    zs_km = v.z[iz]
    dbzs = v.V[iy, ix, iz]

    # Strictly filter points inside circular radar coverage (250 km)
    in_range = (xs_km**2 + ys_km**2) <= (250.0 * 1.01)**2
    ix = ix[in_range]
    iy = iy[in_range]
    iz = iz[in_range]
    xs_km = xs_km[in_range]
    ys_km = ys_km[in_range]
    zs_km = zs_km[in_range]
    dbzs = dbzs[in_range]

    total_found = len(ix)

    # Adaptive downsampling step to preserve performance in browser WebGL/Three.js
    step = 1
    if total_found > max_points:
        step = int(math.ceil(total_found / max_points))
        xs_km = xs_km[::step]
        ys_km = ys_km[::step]
        zs_km = zs_km[::step]
        dbzs = dbzs[::step]

    lats, lons = aeqd_inverse(xs_km, ys_km, *v.radar)

    voxels = []
    category_counts = {"clouds": 0, "drizzle": 0, "moderate": 0, "heavy": 0, "hail": 0, "severe": 0}

    def get_imd15_color(dbz_val):
        val = float(dbz_val)
        if val < 20.0: return "#00000000"
        if val < 22.7: return "#2a0082"
        if val < 25.3: return "#1700cb"
        if val < 28.0: return "#0024e4"
        if val < 30.7: return "#0063fc"
        if val < 33.3: return "#0096fc"
        if val < 36.0: return "#00c5fb"
        if val < 38.7: return "#63fbff"
        if val < 41.3: return "#ffffcd"
        if val < 44.0: return "#ffff99"
        if val < 46.7: return "#ffff00"
        if val < 49.3: return "#ffcb00"
        if val < 52.0: return "#ff8000"
        if val < 54.7: return "#ff4000"
        if val < 57.3: return "#cb0000"
        return "#930030"

    for lat, lon, z, dbz in zip(lats, lons, zs_km, dbzs):
        cat = classify_convective_dbz(float(dbz))
        category_counts[cat] += 1
        voxels.append([
            round(float(lat), 4),
            round(float(lon), 4),
            round(float(z), 2),
            round(float(dbz), 1),
            cat,
            get_imd15_color(dbz)
        ])

    lat0, lon0 = v.radar
    lat_min, lon_min = aeqd_inverse(-250.0, -250.0, lat0, lon0)
    lat_max, lon_max = aeqd_inverse(250.0, 250.0, lat0, lon0)
    geo_bounds = [[round(float(lat_min), 4), round(float(lon_min), 4)], [round(float(lat_max), 4), round(float(lon_max), 4)]]

    payload = {
        "status": "success",
        "station": {
            "lat": v.radar[0],
            "lon": v.radar[1],
            "time_utc": str(v.time_utc) if v.time_utc else None,
            "zmax_km": float(np.round(v.z[-1] + 0.5 * (v.z[1] - v.z[0]))) if len(v.z) > 1 else float(v.z[-1]),
            "bounds": geo_bounds,
            "overlay_image": "radar_echoes_geo.png",
            "total_voxels": len(voxels),
            "raw_voxel_count": total_found,
            "sample_step": step,
            "category_counts": category_counts
        },
        "fields": ["lat", "lon", "alt_km", "dbz", "cat", "color"],
        "voxels": voxels
    }

    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(payload, f)
    log.info("Exported %d georeferenced voxels to %s (step=%d)", len(voxels), out_json, step)


def export_geo_radar_overlay(dec: MaxZDecoder, bins: np.ndarray, radar: tuple, out_dir: Path, range_km: float = 250.0):
    """Export georeferenced 2D radar reflectivity raster overlay (PNG + metadata) for continuous map rendering."""
    parts = dec.split(bins)
    P = parts["P"]  # y(S->N), x(W->E)
    ny, nx = P.shape
    P_img = P[::-1]  # flip so row 0 is North (top)

    y_idx, x_idx = np.indices((ny, nx))
    cx, cy = (nx - 1) / 2.0, (ny - 1) / 2.0
    dist_km = np.hypot(x_idx - cx, y_idx - cy) * (range_km / cx)
    in_circle = dist_km <= range_km

    echo_mask = (P_img >= 0) & in_circle
    rgba = np.zeros((ny, nx, 4), dtype=np.uint8)

    for b_idx in range(len(dec.pal.rgb)):
        m = echo_mask & (P_img == b_idx)
        rgba[m, :3] = dec.pal.rgb[b_idx]
        rgba[m, 3] = 230  # 90% opacity for solid continuous patch

    png_path = out_dir / "radar_echoes_geo.png"
    Image.fromarray(rgba, "RGBA").save(png_path)

    lat0, lon0 = radar
    lat_min, lon_min = aeqd_inverse(-range_km, -range_km, lat0, lon0)
    lat_max, lon_max = aeqd_inverse(range_km, range_km, lat0, lon0)
    bounds = [[round(float(lat_min), 4), round(float(lon_min), 4)], [round(float(lat_max), 4), round(float(lon_max), 4)]]

    meta = {
        "status": "success",
        "radar_center": [lat0, lon0],
        "range_km": range_km,
        "bounds": bounds,
        "width": nx,
        "height": ny,
        "active_pixels": int(echo_mask.sum())
    }
    meta_path = out_dir / "overlay_meta.json"
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    log.info("Exported georeferenced radar overlay to %s (bounds: %s, active: %d px)", png_path, bounds, int(echo_mask.sum()))
    return bounds


# --------------------------------------------------------------------------------------
# 9. ISOSURFACES + RENDERING
# --------------------------------------------------------------------------------------

RING_CONFIG = [
    (50,  "#38bdf8", "50 km"),    # Sky Blue
    (100, "#22c55e", "100 km"),   # Emerald Green
    (150, "#eab308", "150 km"),   # Yellow
    (200, "#f97316", "200 km"),   # Orange
    (250, "#ef4444", "250 km"),   # Red Surveillance Outer Boundary
]


def view_bounds(v: Volume, margin_km: float = 15.0, z_exag="auto", fixed_bounds: bool = True, range_km: float = 250.0):
    """Return 3D bounding box. If fixed_bounds=True, enforce strictly symmetric [-R, +R] square with (0,0) dead center."""
    ztop = float(np.round(v.z[-1] + 0.5 * (v.z[1] - v.z[0]))) if len(v.z) > 1 else float(v.z[-1])
    R = float(range_km if range_km > 0 else max(abs(v.x[0]), abs(v.x[-1]), 250.0))
    if fixed_bounds:
        xlim = (-R, R)
        ylim = (-R, R)
        exag = 0.45 if z_exag in ("auto", None) else float(z_exag)
        return xlim, ylim, (0.0, ztop), exag

    P = v.V.max(2)
    iy, ix = np.where(P >= 20.0)
    if len(ix) == 0:
        return (-R, R), (-R, R), (0.0, ztop), 1.0
    xlim = (float(v.x[ix.min()] - margin_km), float(v.x[ix.max()] + margin_km))
    ylim = (float(v.y[iy.min()] - margin_km), float(v.y[iy.max()] + margin_km))
    span = max(xlim[1] - xlim[0], ylim[1] - ylim[0], 50.0)
    exag = (0.35 * span / ztop) if z_exag in ("auto", None) else float(z_exag)
    return xlim, ylim, (0.0, ztop), exag


def default_levels(v: Volume, pal: Palette, every=3) -> list[float]:
    mx = float(v.V.max())
    lv = [float(e) for e in pal.edges[:-1:every] if e < mx - 0.5]
    return lv or [20.0]


def make_isosurfaces(v: Volume, levels, smooth=(0.8, 0.8, 0.6), step=1):
    """Return [(level, verts_xyz_km, faces)] using marching cubes on a lightly smoothed volume."""
    Vs = ndi.gaussian_filter(v.V, sigma=smooth, mode="nearest") if smooth else v.V
    Vs = np.pad(Vs, 1, mode="constant", constant_values=FLOOR_DBZ)       # close the surfaces at the borders
    dy, dx, dz = v.d
    out = []
    for lev in levels:
        if not (Vs.min() < lev < Vs.max()):
            continue
        try:
            verts, faces, _, _ = measure.marching_cubes(Vs, lev, spacing=(dy, dx, dz), step_size=step)
        except (ValueError, RuntimeError):
            continue
        origin = np.array([v.y[0] - dy, v.x[0] - dx, v.z[0] - dz])         # because of padding
        verts = verts + origin
        xyz = np.c_[verts[:, 1], verts[:, 0], verts[:, 2]]
        out.append((lev, xyz, faces))
    return out


def _cmap(name: str):
    import matplotlib
    return matplotlib.colormaps[name]


def plot_matplotlib(v: Volume, pal: Palette, out_png: Path, levels=None, boundaries=None,
                    views=((22, -60, "SW"), (22, 45, "SE"), (22, 135, "NE"), (80, -90, "TOP")),
                    z_exag="auto", cmap="turbo", step=1, dpi=120, title="3D reflectivity (pseudo-3D from MAX_Z panels)",
                    station_name="", fixed_bounds=True, range_km=250.0):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from mpl_toolkits.mplot3d.art3d import Poly3DCollection
    from matplotlib.colors import Normalize

    levels = levels or default_levels(v, pal)
    iso = make_isosurfaces(v, levels, step=step)
    cm_, norm = _cmap(cmap), Normalize(20, 60)
    xlim, ylim, zlim, exag = view_bounds(v, z_exag=z_exag, fixed_bounds=fixed_bounds, range_km=range_km)
    zmax = zlim[1]

    # ground plane coloured with the plan-view max (what the radar "sees" from above)
    P = v.V.max(2)
    Pm = np.ma.masked_less(P, 20.0)
    # Ground plane: ONLY genuine radar echoes (P >= 20.0 dBZ) are rendered.
    # Non-echo background terrain/sea is 100% transparent (no false green screen/carpet)
    ground_rgba = cm_(norm(np.clip(P, 20, 60)))
    ground_rgba[P < 20.0] = (0.0, 0.0, 0.0, 0.0)
    gx = (v.x >= xlim[0]) & (v.x <= xlim[1]); gy = (v.y >= ylim[0]) & (v.y <= ylim[1])
    ground_rgba = ground_rgba[np.ix_(gy, gx)]
    X, Y = np.meshgrid(v.x[gx], v.y[gy])

    # Precalculate column echo base and top for true floating cloud layers [Z_base, Z_top]
    active_mask = (v.V >= 20.0)
    has_echo = active_mask.any(axis=2)
    k_top = np.zeros(has_echo.shape, dtype=int)
    k_base = np.zeros(has_echo.shape, dtype=int)
    if has_echo.any():
        k_top[has_echo] = (active_mask.shape[2] - 1) - np.argmax(active_mask[has_echo][:, ::-1], axis=1)
        k_base[has_echo] = np.argmax(active_mask[has_echo], axis=1)
    z_top_km = v.z[k_top]
    z_base_km = v.z[k_base]

    # Single focused view matching latest_3d.png
    if len(views) == 1:
        fig = plt.figure(figsize=(11.5, 9.0))
        ax = fig.add_subplot(1, 1, 1, projection="3d")
        el, az, name = views[0]
        ax.plot_surface(X, Y, np.zeros_like(X), facecolors=ground_rgba, rstride=2, cstride=2,
                        shade=False, linewidth=0, antialiased=False)

        # Volumetric vertical curtains / column shadows beneath storm cores (matching Patna reference)
        if has_echo.any():
            curtain_step = max(1, int(round(P.shape[0] / 90)))
            iy_c, ix_c = np.where((P >= 22.0) & has_echo)
            iy_c = iy_c[::curtain_step]
            ix_c = ix_c[::curtain_step]

            curtain_polys = []
            curtain_colors = []
            dx_km = float(v.x[1] - v.x[0]) if len(v.x) > 1 else 2.0

            for cy_idx, cx_idx in zip(iy_c, ix_c):
                p_val = float(P[cy_idx, cx_idx])
                zt = float(z_top_km[cy_idx, cx_idx])
                zb = float(z_base_km[cy_idx, cx_idx])
                if zt <= 1.0:
                    continue
                xc = float(v.x[cx_idx])
                yc = float(v.y[cy_idx])
                if (xc**2 + yc**2) > (range_km * 1.02)**2:
                    continue

                base_c = list(cm_(norm(p_val)))
                stem_alpha = 0.35 if p_val < 38.0 else 0.65
                stem_lw = 1.4 if p_val >= 38.0 else 0.85
                
                # Elevated wave cloud behavior: if cloud is elevated (e.g. anvil at 3-12 km),
                # only heavy storm cores (P >= 38 dBZ) drop rain shafts to 0; others float above zb!
                z_start = 0.0 if (p_val >= 38.0 or zb <= 2.0) else zb
                ax.plot([xc, xc], [yc, yc], [z_start, zt], color=base_c[:3] + [stem_alpha], lw=stem_lw)

                if p_val >= 35.0:
                    hw = dx_km * 0.75
                    wall = [
                        [xc - hw, yc, z_start],
                        [xc + hw, yc, z_start],
                        [xc + hw, yc, zt],
                        [xc - hw, yc, zt]
                    ]
                    curtain_polys.append(wall)
                    wc = base_c.copy()
                    wc[3] = 0.18
                    curtain_colors.append(wc)

            if curtain_polys:
                cp_coll = Poly3DCollection(curtain_polys, facecolors=curtain_colors, edgecolors="none")
                ax.add_collection3d(cp_coll)

        for lev, xyz, faces in iso:
            tri = xyz[faces]
            n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            n /= (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
            shade = 0.55 + 0.45 * np.abs(n[:, 2] * 0.6 + n[:, 0] * 0.3 + n[:, 1] * 0.3)
            base = np.array(cm_(norm(lev)))
            fc = np.tile(base, (len(tri), 1))
            fc[:, :3] *= shade[:, None]
            fc[:, 3] = 0.12 + 0.75 * (lev - 20) / 40
            pc = Poly3DCollection(tri, facecolors=fc, linewidths=0)
            ax.add_collection3d(pc)
        for bx, by in (boundaries or []):
            ax.plot(bx, by, np.zeros_like(bx), color="k", lw=0.6, alpha=0.85)

        ax.set_xlim(*xlim); ax.set_ylim(*ylim); ax.set_zlim(0.0, zmax)
        # Symmetrical square aspect ratio on ground plane
        ax.set_box_aspect((1.0, 1.0, (zmax / (xlim[1] - xlim[0])) * exag * 12.0))
        ax.view_init(el, az)
        ax.set_xlabel("East-West (km)", labelpad=8)
        ax.set_ylabel("North-South (km)", labelpad=8)
        ax.set_zlabel("Height (km)", labelpad=8)
        ax.set_xticks([-200, -100, 0, 100, 200])
        ax.set_xticklabels(["-200", "-100", "0 (Radar)", "100", "200 km"], fontsize=8)
        ax.set_yticks([-200, -100, 0, 100, 200])
        ax.set_yticklabels(["-200", "-100", "0 (Radar)", "100", "200 km"], fontsize=8)
        ax.set_zticks([0, 3, 6, 9, 12, 15] if zmax <= 15.5 else [0, 5, 10, 15, 20])
        ax.set_zticklabels(["0 km", "3 km", "6 km", "9 km", "12 km", "15 km"] if zmax <= 15.5 else ["0 km", "5 km", "10 km", "15 km", "20 km"], fontsize=8)

        # Explicit 3D Wireframe volume bounding box pillars and ceiling (0 to zmax km)
        for cx, cy in [(xlim[0], ylim[0]), (xlim[1], ylim[0]), (xlim[1], ylim[1]), (xlim[0], ylim[1])]:
            ax.plot([cx, cx], [cy, cy], [0.0, zmax], color="#94a3b8", lw=0.8, linestyle=":", alpha=0.7)
        bx_box = [xlim[0], xlim[1], xlim[1], xlim[0], xlim[0]]
        by_box = [ylim[0], ylim[0], ylim[1], ylim[1], ylim[0]]
        ax.plot(bx_box, by_box, [zmax] * 5, color="#94a3b8", lw=0.8, linestyle=":", alpha=0.6)

        # True North Arrow along +Y axis on ground plane
        arr_len = max(20.0, min((ylim[1] - ylim[0]) * 0.22, 60.0))
        ax.quiver(0, 0, 0, 0, arr_len, 0, color="#0284c7", lw=2.2, arrow_length_ratio=0.25)
        ax.text(0, arr_len * 1.15, 0.2, "▲ TRUE NORTH", color="#0284c7", fontweight="bold", fontsize=8.5, ha="center")

        # Center Radar Station Marker (0, 0, 0)
        ax.scatter([0], [0], [0.15], color="#ef4444", s=90, marker="^", edgecolors="#ffffff", linewidths=1.5, zorder=15)
        ax.text(0, -min((ylim[1] - ylim[0]) * 0.05, 12.0), 0.2, "▲ RADAR CENTER (0,0)", color="#ef4444", fontweight="bold", fontsize=8, ha="center", zorder=16)

        # Concentric 50 km Range Rings with Distinct Multi-Colors (matching Patna reference)
        th_rings = np.linspace(0, 2 * np.pi, 250)
        for r_km, col_r, lbl in RING_CONFIG:
            if r_km <= max(abs(xlim[0]), abs(xlim[1]), abs(ylim[0]), abs(ylim[1])):
                rx = r_km * np.cos(th_rings)
                ry = r_km * np.sin(th_rings)
                lw_r = 1.2 if r_km == 250 else 0.95
                ax.plot(rx, ry, np.zeros_like(rx), color=col_r, lw=lw_r, linestyle="--", alpha=0.85)
                lbl_x = r_km * 0.7071
                lbl_y = -r_km * 0.7071
                if xlim[0] <= lbl_x <= xlim[1] and ylim[0] <= lbl_y <= ylim[1]:
                    ax.text(lbl_x, lbl_y, 0.2, f" {lbl}", color=col_r, fontsize=7.5, fontweight="bold",
                            ha="left", va="center", zorder=20)

        sm = matplotlib.cm.ScalarMappable(norm=norm, cmap=cm_)
        cbar = fig.colorbar(sm, ax=ax, shrink=0.75, pad=0.06, label="Reflectivity (dBZ)")
        cbar.ax.tick_params(labelsize=9)
        time_str = f" • {v.time_utc:%Y-%m-%d %H:%M:%S UTC}" if v.time_utc else ""
        ax.text2D(0.02, 0.96, f"2 dBZ Isosurfaces (20–64 dBZ) • {name}{time_str}", transform=ax.transAxes, fontsize=11, fontweight="bold", color="#1e293b")
        cons = v.consistency
        st_label = station_name or f"Radar ({v.radar[0]:.4f}°N, {v.radar[1]:.4f}°E)"
        poly_count = len(boundaries) if boundaries else 0
        fig.text(0.08, 0.02,
                 f"Radar: {st_label} • Center: (0,0) • dBZ scale: [20–60] • Domain: [-{int(range_km)},+{int(range_km)}] km • Height: 0–20.0 km • Boundaries: {poly_count} lines",
                 fontsize=8, color="#555")
        fig.savefig(out_png, dpi=dpi, bbox_inches="tight")
        plt.close(fig)
        return

    fig = plt.figure(figsize=(16, 12 if len(views) > 2 else 6))
    cols = 2 if len(views) > 1 else 1
    rows = int(math.ceil(len(views) / cols))
    for i, (el, az, name) in enumerate(views):
        ax = fig.add_subplot(rows, cols, i + 1, projection="3d")
        ax.plot_surface(X, Y, np.zeros_like(X), facecolors=ground_rgba, rstride=2, cstride=2,
                        shade=False, linewidth=0, antialiased=False)
        for lev, xyz, faces in iso:
            tri = xyz[faces]
            n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            n /= (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
            shade = 0.55 + 0.45 * np.abs(n[:, 2] * 0.6 + n[:, 0] * 0.3 + n[:, 1] * 0.3)
            base = np.array(cm_(norm(lev)))
            fc = np.tile(base, (len(tri), 1))
            fc[:, :3] *= shade[:, None]
            fc[:, 3] = 0.12 + 0.75 * (lev - 20) / 40
            pc = Poly3DCollection(tri, facecolors=fc, linewidths=0)
            ax.add_collection3d(pc)
        for bx, by in (boundaries or []):
            ax.plot(bx, by, np.zeros_like(bx), color="k", lw=0.5, alpha=0.8)
        
        # Center Radar Beacon & Concentric Range Rings
        ax.scatter([0], [0], [0.15], color="#ef4444", s=50, marker="^", edgecolors="#ffffff", zorder=12)
        th_rings = np.linspace(0, 2 * np.pi, 120)
        for r_km in [50, 100, 150, 200, 250]:
            if r_km <= max(abs(xlim[0]), abs(xlim[1]), abs(ylim[0]), abs(ylim[1])):
                rx = r_km * np.cos(th_rings)
                ry = r_km * np.sin(th_rings)
                col_r = "#ef4444" if r_km == 250 else "#0284c7"
                ax.plot(rx, ry, np.zeros_like(rx), color=col_r, lw=0.6, linestyle="--", alpha=0.35)

        ax.set_xlim(*xlim); ax.set_ylim(*ylim); ax.set_zlim(0.0, zmax)
        ax.set_box_aspect((xlim[1] - xlim[0], ylim[1] - ylim[0], zmax * exag))
        ax.set_zticks([0, 3, 6, 9, 12, 15] if zmax <= 15.5 else [0, 5, 10, 15, 20])
        ax.set_zticklabels(["0 km", "3 km", "6 km", "9 km", "12 km", "15 km"] if zmax <= 15.5 else ["0 km", "5 km", "10 km", "15 km", "20 km"])
        ax.view_init(el, az)
        ax.set_xlabel("East-West (km)"); ax.set_ylabel("North-South (km)"); ax.set_zlabel("Height (km)")
        ax.set_title(name, fontsize=10)
    sm = matplotlib.cm.ScalarMappable(norm=norm, cmap=cm_)
    fig.colorbar(sm, ax=fig.axes, shrink=0.5, pad=0.02, label="Reflectivity (dBZ)")
    cons = v.consistency
    fig.suptitle(f"{title}\n{v.time_utc:%Y-%m-%d %H:%M:%S UTC}" if v.time_utc else title, fontsize=13, fontweight="bold")
    fig.text(0.01, 0.01,
             f"Hull reconstruction  |  projection recovery  plan {cons.get('plan', float('nan')):.0%}  "
             f"EW {cons.get('ew', float('nan')):.0%}  NS {cons.get('ns', float('nan')):.0%}  |  "
             f"z exaggeration x{exag:.1f}  |  VISUAL AID - not a true volume scan", fontsize=8, color="#444")
    fig.savefig(out_png, dpi=dpi, bbox_inches="tight")
    plt.close(fig)


def plot_plotly(v: Volume, pal: Palette, out_html: Path, levels=None, boundaries=None, z_exag="auto",
                cmap="turbo", step=2, include_plotlyjs="cdn", fixed_bounds=True, range_km=250.0):
    import plotly.graph_objects as go
    from matplotlib.colors import Normalize

    levels = levels or default_levels(v, pal)
    iso = make_isosurfaces(v, levels, step=step)
    cm_, norm = _cmap(cmap), Normalize(20, 60)
    fig = go.Figure()

    P = v.V.max(2)
    Pg = np.where(P >= 20, P, np.nan)
    fig.add_trace(go.Surface(x=v.x, y=v.y, z=np.zeros_like(P), surfacecolor=Pg, cmin=20, cmax=60,
                             colorscale="Turbo", showscale=True, opacity=0.95,
                             colorbar=dict(title="dBZ", len=0.6), name="Plan view (max)",
                             hovertemplate="x %{x:.0f} km<br>y %{y:.0f} km<br>%{surfacecolor:.1f} dBZ<extra>ground</extra>"))
    for lev, xyz, f in iso:
        r, g, b, _ = cm_(norm(lev))
        fig.add_trace(go.Mesh3d(x=xyz[:, 0], y=xyz[:, 1], z=xyz[:, 2], i=f[:, 0], j=f[:, 1], k=f[:, 2],
                                color=f"rgb({int(r*255)},{int(g*255)},{int(b*255)})",
                                opacity=0.18 + 0.5 * (lev - 20) / 40, flatshading=True,
                                lighting=dict(ambient=0.55, diffuse=0.8, specular=0.1),
                                name=f"{lev:.0f} dBZ", showlegend=True,
                                hovertemplate=f"{lev:.1f} dBZ surface<extra></extra>"))
    for bx, by in (boundaries or []):
        fig.add_trace(go.Scatter3d(x=bx, y=by, z=np.zeros_like(bx), mode="lines",
                                   line=dict(color="black", width=2), showlegend=False, hoverinfo="skip"))
    
    # Center Radar Station Marker (0, 0, 0)
    fig.add_trace(go.Scatter3d(
        x=[0], y=[0], z=[0.2],
        mode="markers+text",
        marker=dict(size=8, color="#ef4444", symbol="diamond"),
        text=["Radar Center (0,0)"],
        textposition="top center",
        name="Radar Center",
        showlegend=True
    ))

    # Volumetric Vertical Curtain Lines / Stems beneath storm cores
    active_mask = (v.V >= 20.0)
    has_echo = active_mask.any(axis=2)
    if has_echo.any():
        k_top = np.zeros(has_echo.shape, dtype=int)
        k_base = np.zeros(has_echo.shape, dtype=int)
        k_top[has_echo] = (active_mask.shape[2] - 1) - np.argmax(active_mask[has_echo][:, ::-1], axis=1)
        k_base[has_echo] = np.argmax(active_mask[has_echo], axis=1)
        z_top_km = v.z[k_top]
        z_base_km = v.z[k_base]
        curtain_step = max(1, int(round(P.shape[0] / 50)))
        iy_c, ix_c = np.where((P >= 28.0) & has_echo)
        iy_c = iy_c[::curtain_step]
        ix_c = ix_c[::curtain_step]

        line_x, line_y, line_z = [], [], []
        for cy_idx, cx_idx in zip(iy_c, ix_c):
            xc = float(v.x[cx_idx])
            yc = float(v.y[cy_idx])
            zt = float(z_top_km[cy_idx, cx_idx])
            zb = float(z_base_km[cy_idx, cx_idx])
            p_val = float(P[cy_idx, cx_idx])
            if (xc**2 + yc**2) <= (range_km * 1.02)**2 and zt > 1.0:
                z_start = 0.0 if (p_val >= 38.0 or zb <= 2.0) else zb
                line_x.extend([xc, xc, None])
                line_y.extend([yc, yc, None])
                line_z.extend([z_start, zt, None])

        if line_x:
            fig.add_trace(go.Scatter3d(
                x=line_x, y=line_y, z=line_z,
                mode="lines",
                line=dict(color="rgba(234, 179, 8, 0.45)", width=2),
                name="Storm Curtains (0-Ztop)",
                showlegend=True,
                hoverinfo="skip"
            ))

    # Concentric 50-50 km Range Rings on Ground Plane with distinct colors
    th_p = np.linspace(0, 2 * np.pi, 120)
    for r_km, col_r, lbl in RING_CONFIG:
        rx = r_km * np.cos(th_p)
        ry = r_km * np.sin(th_p)
        fig.add_trace(go.Scatter3d(
            x=rx, y=ry, z=np.zeros_like(rx),
            mode="lines",
            line=dict(color=col_r, width=3 if r_km == 250 else 2, dash="dash"),
            name=f"Range {lbl}",
            showlegend=False,
            hoverinfo="skip"
        ))
        lbl_x = r_km * 0.7071
        lbl_y = -r_km * 0.7071
        fig.add_trace(go.Scatter3d(
            x=[lbl_x], y=[lbl_y], z=[0.1],
            mode="text",
            text=[f"{lbl}"],
            textfont=dict(color=col_r, size=11),
            showlegend=False,
            hoverinfo="skip"
        ))

    xlim, ylim, zlim, exag = view_bounds(v, z_exag=z_exag, fixed_bounds=fixed_bounds, range_km=range_km)
    zmax = zlim[1]
    fig.update_layout(
        title=f"Pseudo-3D reflectivity  -  {v.time_utc:%Y-%m-%d %H:%M UTC}" if v.time_utc else "Pseudo-3D reflectivity",
        scene=dict(xaxis=dict(title="East-West (km)", range=list(xlim), tickvals=[-200, -100, 0, 100, 200]),
                   yaxis=dict(title="North-South (km)", range=list(ylim), tickvals=[-200, -100, 0, 100, 200]),
                   zaxis=dict(title="Height (km)", range=[0.0, zmax], tickvals=[0, 3, 6, 9, 12, 15] if zmax <= 15.5 else [0, 5, 10, 15, 20], ticktext=["0 km", "3 km", "6 km", "9 km", "12 km", "15 km"] if zmax <= 15.5 else ["0 km", "5 km", "10 km", "15 km", "20 km"]),
                   aspectmode="manual",
                   aspectratio=dict(x=1.0, y=1.0, z=0.45),
                   camera=dict(eye=dict(x=1.4, y=-1.4, z=0.8))),
        legend=dict(title="Isosurfaces"), margin=dict(l=0, r=0, t=60, b=0),
        annotations=[dict(text=f"Visual hull reconstruction | Domain: [-{int(range_km)}, +{int(range_km)}] km | Center: (0,0) | Height: 0-{int(zmax)} km",
                          xref="paper", yref="paper", x=0, y=-0.01, showarrow=False, font=dict(size=10))])
    fig.write_html(str(out_html), include_plotlyjs=include_plotlyjs)


def plot_cappi_panel(v: Volume, out_png: Path, heights=(1.5, 3, 5, 7, 9, 11), cmap="turbo"):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    R = float(max(abs(v.x[0]), abs(v.x[-1])))
    n = len(heights)
    fig, axs = plt.subplots(2, int(math.ceil(n / 2)), figsize=(5 * math.ceil(n / 2), 9), squeeze=False)
    for ax, h in zip(axs.ravel(), heights):
        c = np.ma.masked_less(cappi(v, h), 20.0)
        im = ax.pcolormesh(v.x, v.y, c, cmap=cmap, vmin=20, vmax=60, shading="auto")
        ax.set_aspect("equal"); ax.set_title(f"CAPPI-like {h:g} km"); ax.set_xlim(-R, R); ax.set_ylim(-R, R)
        ax.grid(alpha=.3)
    fig.colorbar(im, ax=axs, shrink=0.6, label="dBZ")
    fig.suptitle(f"Constant-altitude slices from hull volume  {v.time_utc:%Y-%m-%d %H:%M UTC}" if v.time_utc else "")
    fig.savefig(out_png, dpi=110, bbox_inches="tight")
    plt.close(fig)


def plot_debug(frame: Frame, dec: MaxZDecoder, bins: np.ndarray, out_png: Path):
    """QA image: original | decoded echo mask (palette colours) | rejected colours. ALWAYS inspect this first!"""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    dec_img = np.full(frame.rgb.shape, 255, np.uint8)
    m = bins >= 0
    dec_img[m] = dec.pal.rgb[bins[m]]
    L = dec.L
    fig, axs = plt.subplots(1, 2, figsize=(16, 7))
    axs[0].imshow(frame.rgb); axs[0].set_title("Input")
    axs[1].imshow(dec_img); axs[1].set_title(f"Decoded echoes ({m.sum()} px)  - check for terrain false-positives")
    for a in axs:
        a.axvline(L.mx1, c="m", lw=.5); a.axhline(L.my0, c="m", lw=.5); a.axis("off")
    fig.savefig(out_png, dpi=100, bbox_inches="tight")
    plt.close(fig)


# --------------------------------------------------------------------------------------
# 10. EXPORT
# --------------------------------------------------------------------------------------
def save_npz(v: Volume, path: Path):
    lat, lon = to_latlon_grid(v)
    np.savez_compressed(path, dbz=v.V, x_km=v.x, y_km=v.y, z_km=v.z, lat=lat, lon=lon,
                        time=str(v.time_utc), radar_lat=v.radar[0], radar_lon=v.radar[1],
                        note="visual-hull reconstruction from MAX_Z panels; upper bound; floor=%.1f" % FLOOR_DBZ)


def save_netcdf(v: Volume, path: Path):
    try:
        import xarray as xr
    except ImportError:
        log.warning("xarray not installed -> skipping NetCDF")
        return
    lat, lon = to_latlon_grid(v)
    ds = xr.Dataset(
        {"reflectivity": (("y", "x", "z"), np.where(v.V > FLOOR_DBZ, v.V, np.nan).astype("float32"),
                          {"units": "dBZ", "long_name": "Pseudo-3D reflectivity (visual hull of MAX_Z panels)"})},
        coords={"x": ("x", v.x, {"units": "km"}), "y": ("y", v.y, {"units": "km"}), "z": ("z", v.z, {"units": "km"}),
                "lat": (("y", "x"), lat), "lon": (("y", "x"), lon)},
        attrs={"radar_lat": v.radar[0], "radar_lon": v.radar[1], "time_utc": str(v.time_utc),
               "warning": "Reconstructed from 3 orthogonal max-projections; NOT a measured volume."})
    ds.to_netcdf(path)


# --------------------------------------------------------------------------------------
# 11. PIPELINE / CLI
# --------------------------------------------------------------------------------------
def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inputs", nargs="+", help="PNG/JPG/GIF files or folders")
    ap.add_argument("--out", default="out_3d")
    ap.add_argument("--radar", default="paradeep", help=f"preset {list(RADARS)} or 'lat,lon'")
    ap.add_argument("--range-km", type=float, default=250.0)
    ap.add_argument("--zmax-km", type=float, default=None, help="'Max Hgt' printed on the product (auto: 15.0 km for standard 880x720 IRIS, 20.0 km for Cherrapunji)")
    ap.add_argument("--dz-km", type=float, default=0.5)
    ap.add_argument("--fh", type=int, default=2, help="horizontal pooling in image pixels (1 = full res, slow)")
    ap.add_argument("--method", choices=["min", "mean"], default="min")
    ap.add_argument("--min-voxels", type=int, default=8)
    ap.add_argument("--max-delta-e", type=float, default=6.0, help="colour tolerance; raise to ~14 for JPEG")
    ap.add_argument("--clutter-frac", type=float, default=0.0)
    ap.add_argument("--tz-offset-min", type=int, default=330, help="GIF comment timezone vs UTC (IST=330)")
    ap.add_argument("--levels", default="", help="e.g. 20,30,40,50")
    ap.add_argument("--cmap", default="turbo")
    ap.add_argument("--z-exag", default="auto", help="vertical exaggeration or 'auto'")
    ap.add_argument("--geojson", default="", help="district/state boundary GeoJSON (lon/lat)")
    ap.add_argument("--frames", default="all", help="'all', 'last', or index list like 0,5,-1")
    ap.add_argument("--single-view", action="store_true", help="Plot single high-res SE perspective view matching latest_3d.png")
    ap.add_argument("--fixed-bounds", dest="fixed_bounds", action="store_true", default=True, help="Symmetric full surveillance square [-250, +250] km centered at (0,0)")
    ap.add_argument("--dynamic-bounds", dest="fixed_bounds", action="store_false", help="Crop axes to echo bounding box")
    ap.add_argument("--view-az", type=float, default=45.0, help="Azimuth angle for single view (default: 45 for SE)")
    ap.add_argument("--view-el", type=float, default=22.0, help="Elevation angle for single view (default: 22)")
    ap.add_argument("--station-name", default="", help="Radar station display name for footer/title")
    ap.add_argument("--out-name", default="", help="Output filename override (e.g. latest_3d.png)")
    ap.add_argument("--png", action="store_true"); ap.add_argument("--html", action="store_true")
    ap.add_argument("--export-voxels", action="store_true", help="Export georeferenced voxel point cloud to voxels.json")
    ap.add_argument("--voxels-out", default="", help="Custom path for voxels.json output")
    ap.add_argument("--cappi", action="store_true"); ap.add_argument("--debug", action="store_true")
    ap.add_argument("--stats", action="store_true"); ap.add_argument("--npz", action="store_true")
    ap.add_argument("--netcdf", action="store_true"); ap.add_argument("--offline-html", action="store_true")
    ap.add_argument("-v", "--verbose", action="store_true")
    return ap.parse_args(argv)


def resolve_radar(s: str):
    if s.lower() in RADARS:
        return RADARS[s.lower()]
    lat, lon = (float(t) for t in s.split(","))
    return lat, lon


def main(argv=None):
    a = parse_args(argv)
    logging.basicConfig(level=logging.DEBUG if a.verbose else logging.INFO, format="%(levelname)s: %(message)s")
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    radar = resolve_radar(a.radar)

    frames = load_frames(a.inputs, a.tz_offset_min)
    if not frames:
        sys.exit("no frames found")
    if a.frames == "last":
        frames = frames[-1:]
    elif a.frames != "all":
        frames = [frames[int(i)] for i in a.frames.split(",")]
    log.info("%d frame(s)", len(frames))

    layout = Layout.detect(frames[0].rgb, a.range_km, a.zmax_km)
    pal = Palette.from_legend(frames[0].rgb)
    dec = MaxZDecoder(layout, pal, DecodeConfig(max_delta_e=a.max_delta_e, clutter_frac=a.clutter_frac))

    bins = [dec.decode_bins(f.rgb) for f in frames]
    bins = apply_clutter_map(bins, layout, a.clutter_frac)

    boundaries = load_geojson_lines(a.geojson, radar, a.range_km) if a.geojson else None
    levels = [float(t) for t in a.levels.split(",")] if a.levels else None

    stats = []
    for f, b in zip(frames, bins):
        tag = f.time_utc.strftime("%Y%m%d_%H%M%S") if f.time_utc else f"{Path(f.source).stem}_{f.index:03d}"
        vol = build_volume(dec, b, f.time_utc, radar, a.fh, a.dz_km, a.method, a.min_voxels)
        log.info("[%s] max=%.1f dBZ  recovery plan/EW/NS = %.0f%% / %.0f%% / %.0f%%", tag, vol.V.max(),
                 100 * vol.consistency["plan"], 100 * vol.consistency["ew"], 100 * vol.consistency["ns"])
        stats.append(storm_stats(vol))
        if a.debug:
            plot_debug(f, dec, b, out / f"debug_{tag}.png")
        if a.png:
            views = ((a.view_el, a.view_az, "SE View"),) if a.single_view else ((22, -60, "SW"), (22, 45, "SE"), (22, 135, "NE"), (80, -90, "TOP"))
            png_name = a.out_name if a.out_name else f"3d_{tag}.png"
            plot_matplotlib(vol, pal, out / png_name, levels, boundaries, views=views, z_exag=a.z_exag, cmap=a.cmap, station_name=a.station_name, fixed_bounds=a.fixed_bounds, range_km=a.range_km)
        if a.html:
            html_name = a.out_name.replace(".png", ".html") if a.out_name else f"3d_{tag}.html"
            plot_plotly(vol, pal, out / html_name, levels, boundaries, z_exag=a.z_exag, cmap=a.cmap,
                        include_plotlyjs=True if a.offline_html else "cdn", fixed_bounds=a.fixed_bounds, range_km=a.range_km)
        if a.export_voxels:
            v_name = Path(a.voxels_out) if a.voxels_out else (out / "voxels.json")
            export_voxels_json(vol, v_name, min_dbz=18.0)
            export_geo_radar_overlay(dec, b, radar, out, a.range_km)
        if a.cappi:
            plot_cappi_panel(vol, out / f"cappi_{tag}.png", cmap=a.cmap)
        if a.npz:
            save_npz(vol, out / f"vol_{tag}.npz")
        if a.netcdf:
            save_netcdf(vol, out / f"vol_{tag}.nc")

    if a.stats or True:
        with open(out / "storm_stats.csv", "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(stats[0].keys()))
            w.writeheader(); w.writerows(stats)
        log.info("wrote %s", out / "storm_stats.csv")


if __name__ == "__main__":
    main()
