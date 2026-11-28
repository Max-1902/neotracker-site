#!/usr/bin/env python3
"""Writes the two star-field tiles used as the page background (stars-*.svg).
Seeded, so re-running gives the same sky.  Run from the repo root."""
import random


def tile(path, size, n, seed, rmin, rmax, amin, amax):
    r = random.Random(seed)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">']
    for _ in range(n):
        x, y, rad, a = r.uniform(0, size), r.uniform(0, size), r.uniform(rmin, rmax), r.uniform(amin, amax)
        col = r.choice(["#fff", "#fff", "#fff", "#dfe6ff", "#fff1e0"])
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rad:.2f}" fill="{col}" fill-opacity="{a:.2f}"/>')
    out.append("</svg>")
    open(path, "w").write("".join(out))


# Tile sizes are unrelated primes so the two layers never line up into a visible pattern
tile("stars-small.svg", 509, 140, 7, 0.35, 0.7, 0.15, 0.5)
tile("stars-large.svg", 997, 26, 11, 0.8, 1.3, 0.35, 0.8)
