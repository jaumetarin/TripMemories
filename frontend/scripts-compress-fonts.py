"""Genera copias WOFF2 sin alterar las fuentes originales ni sus licencias.
Requiere: python -m pip install fonttools brotli
Ejecutar desde frontend: python scripts-compress-fonts.py
"""
from pathlib import Path
from fontTools.ttLib import TTFont

for original in (Path(__file__).parent / "public" / "fonts").glob("*.ttf"):
    with TTFont(original, recalcTimestamp=False) as font:
        font.flavor = "woff2"
        font.save(original.with_suffix(".woff2"))
