"""Make the one font for Chinese and Japanese text in PDFs from Noto Sans SC (variable, about 17 MB): regular weight,
only the everyday characters (GB 2312, Big5 level 1, JIS X 0208) and no layout tables.

    python build_pdf_cjk_font.py NotoSansSC[wght].ttf NotoSansCJK-Regular.ttf
"""
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont


def chars(codec, leads):
    for lead in leads:
        for trail in range(0x40, 0xFF):
            try:
                yield from bytes([lead, trail]).decode(codec)
            except UnicodeDecodeError:
                pass


wanted = {
    *chars('gb2312', range(0xA1, 0xF8)),
    *chars('big5', [*range(0xA1, 0xA4), *range(0xA4, 0xC7)]),
    *chars('euc_jp', range(0xA1, 0xF5)),
}
font = instantiateVariableFont(TTFont(sys.argv[1]), {'wght': 400})
options = subset.Options(layout_features=[], hinting=False, notdef_outline=True, name_IDs=[0, 1, 2, 13, 14])
s = subset.Subsetter(options)
s.populate(unicodes=[ord(c) for c in wanted] + [0x20])
s.subset(font)
font.save(sys.argv[2])
print(len(font.getBestCmap()), 'characters')
