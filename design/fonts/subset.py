"""Regenerate the two OFL Stage Han faces from locally installed Noto Sans CJK SC.

Run with Python 3 with fontTools + brotli, from anywhere. Optional first
argument is the directory holding NotoSansCJK-Regular.ttc and -Bold.ttc.
"""
import json
from pathlib import Path
import re
import sys
from fontTools import subset
from fontTools.ttLib import TTFont

here = Path(__file__).resolve().parent
source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/usr/share/fonts/opentype/noto")
data = json.loads((here.parent / "stage-locales.json").read_text())
formal = json.loads((here.parent / "phase4" / "formal-locales.json").read_text())
data["zh-CN"].update(formal["zh-CN"])
literals = (here.parent / "build_retro.py").read_text()
literals += (here.parent / "phase4" / "excel.ts").read_text()
text = "".join(data["zh-CN"].values()) + "".join(re.findall(r"[\u3400-\u9fff]+", literals))
# Keep only CJK glyphs and punctuation; original Latin fonts are unchanged.
codepoints = sorted({ord(char) for char in text if ord(char) > 0x3000})
for style in ("Regular", "Bold"):
    font = TTFont(source / f"NotoSansCJK-{style}.ttc", fontNumber=2)
    assert font["name"].getDebugName(1) == "Noto Sans CJK SC"
    assert set(codepoints) <= font.getBestCmap().keys()
    opts = subset.Options()
    opts.hinting = False
    opts.name_IDs = ["*"]
    opts.name_languages = ["*"]
    sub = subset.Subsetter(options=opts)
    sub.populate(unicodes=codepoints)
    sub.subset(font)
    names = {1: "Stage Han", 2: style, 3: f"Stage Han {style} v1", 4: f"Stage Han {style}",
             6: f"StageHan-{style}", 16: "Stage Han", 17: style,
             21: "Stage Han", 22: style}
    for entry in font["name"].names:
        if entry.nameID in names:
            entry.string = names[entry.nameID]
    if "CFF " in font:
        cff = font["CFF "].cff
        cff.fontNames[0] = names[6]
        if hasattr(cff.topDictIndex[0], "FullName"):
            cff.topDictIndex[0].FullName = names[4]
            cff.topDictIndex[0].FamilyName = names[1]
    assert set(codepoints) <= font.getBestCmap().keys()
    font.flavor = "woff2"
    font.save(here / f"StageHan-{style}.woff2")
    print(f"{style}: {len(codepoints)} localized glyphs")
