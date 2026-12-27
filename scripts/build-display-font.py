"""Rebuild the bundled Wallplay Wide display face with Python and fontTools."""
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen


# Seven scan rows per glyph. The doubled verticals give the letters their
# characteristic horizontal stretch. Lowercase maps to the same display forms.
LETTERS = {
    "A": "..#####.. .#######. ###...### ##.....## ######### ##.....## ##.....##",
    "B": "########. ##.....## ##.....## ########. ##.....## ##.....## ########.",
    "C": ".####### ##...... ##...... ##...... ##...... ##...... .#######",
    "D": "########. ##.....## ##.....## ##.....## ##.....## ##.....## ########.",
    "E": ".####### ##...... ##...... ######## ##...... ##...... .#######",
    "F": ".####### ##...... ##...... ######## ##...... ##...... ##......",
    "G": ".######## ##....... ##....... ##..##### ##.....## ##.....## .#######.",
    "H": "##.....## ##.....## ##.....## ######### ##.....## ##.....## ##.....##",
    "I": "## ## ## ## ## ## ##",
    "J": ".....## .....## .....## .....## .....## ##...## .#####.",
    "K": "##....## ##...##. ##..##.. #####... ##..##.. ##...##. ##....##",
    "L": "##..... ##..... ##..... ##..... ##..... ##..... #######",
    "M": "##......## ###....### ####..#### ##.####.## ##..##..## ##......## ##......##",
    "N": "##.....## ###....## ####...## ##.##..## ##..##.## ##...#### ##....###",
    "O": ".#######. ##.....## ##.....## ##.....## ##.....## ##.....## .#######.",
    "P": "########. ##.....## ##.....## ########. ##....... ##....... ##.......",
    "Q": ".#######. ##.....## ##.....## ##.....## ##..##.## ##...###. .#####.##",
    "R": "########. ##.....## ##.....## ########. ##..###.. ##....##. ##.....##",
    "S": ".#######. ##.....## ##....... .#######. .......## ##.....## .#######.",
    "T": ".########. ##..##..## ....##.... ....##.... ....##.... ....##.... ....##....",
    "U": "##.....## ##.....## ##.....## ##.....## ##.....## ##.....## .#######.",
    "V": "##......## ##......## ##......## .##....##. ..##..##.. ...####... ....##....",
    "W": "##......## ##..##..## ##..##..## ##..##..## ##..##..## .########. ..##..##..",
    "X": "##......## .##....##. ..##..##.. ...####... ..##..##.. .##....##. ##......##",
    "Y": "##......## .##....##. ..##..##.. ...####... ....##.... ....##.... ....##....",
    "Z": "######### ......### .....##.. ...###... ..##..... ###...... #########",
    "0": ".######. ##....## ##...### ##.##.## ###...## ##....## .######.",
    "1": "..##. .###. ####. ..##. ..##. ..##. #####",
    "2": ".######. ##....## ......## ..#####. .##..... ##...... ########",
    "3": "#######. ......## ......## ...####. ......## ......## #######.",
    "4": "....###. ...####. ..##.##. .##..##. ######## .....##. .....##.",
    "5": "######## ##...... ##...... #######. ......## ##....## .######.",
    "6": ".####### ##...... ##...... #######. ##....## ##....## .######.",
    "7": "######## ......## .....##. ....##.. ...##... ..##.... ..##....",
    "8": ".######. ##....## ##....## .######. ##....## ##....## .######.",
    "9": ".######. ##....## ##....## .####### ......## ......## #######.",
    "-": "...... ...... ...... ###### ...... ...... ......",
    ".": ".. .. .. .. .. ## ##",
    ",": "... ... ... ... .## .## ##.",
    ":": ".. ## ## .. ## ## ..",
    "!": "## ## ## ## ## .. ##",
    "?": ".######. ##....## ......## ...####. ...##... ........ ...##...",
    "'": "## ## .. .. .. .. ..",
    "/": "......## .....##. ....##.. ...##... ..##.... .##..... ##......",
    "+": "........ ...##... ...##... ######## ...##... ...##... ........",
    "_": "....... ....... ....... ....... ....... ....... #######",
    " ": "..... ..... ..... ..... ..... ..... .....",
}


def outline(rows):
    # Walk the boundary of the lit pixels. Sharing edges prevents visible
    # hairline seams at fractional display scales.
    edges = set()
    for j, row in enumerate(rows):
        for x, bit in enumerate(row):
            if bit == ".":
                continue
            y = 6 - j
            box = [(x, y), (x, y+1), (x+1, y+1), (x+1, y)]
            for a, b in zip(box, box[1:] + box[:1]):
                if (b, a) in edges:
                    edges.remove((b, a))
                else:
                    edges.add((a, b))

    pen = TTGlyphPen(None)
    while edges:
        start, _ = min(edges)
        current = start
        points = []
        while True:
            points.append(current)
            end = min(b for a, b in edges if a == current)
            edges.remove((current, end))
            current = end
            if current == start:
                break
        for i, (x, y) in enumerate(points):
            draw = pen.moveTo if i == 0 else pen.lineTo
            draw((100*x + 50, 100*y))
        pen.closePath()
    return pen.glyph()


def build():
    font = FontBuilder(1000, isTTF=True)
    shapes = {".notdef": TTGlyphPen(None).glyph()}
    metrics = {".notdef": (500, 0)}
    cmap = {}
    for char, pattern in LETTERS.items():
        rows = pattern.split()
        assert len(rows) == 7 and len(set(map(len, rows))) == 1, char
        name = "uni%04X" % ord(char)
        shapes[name] = outline(rows)
        metrics[name] = (100 * (len(rows[0]) + 1), 0 if char == " " else 50)
        cmap[ord(char)] = cmap[ord(char.lower())] = name
    font.setupGlyphOrder(list(shapes))
    font.setupCharacterMap(cmap)
    font.setupGlyf(shapes)
    font.setupHorizontalMetrics(metrics)
    font.setupHorizontalHeader(ascent=850, descent=-150)
    font.setupNameTable(dict(familyName="Wallplay Wide", styleName="Regular",
                             fullName="Wallplay Wide", psName="WallplayWide-Regular"))
    font.setupOS2(sTypoAscender=850, sTypoDescender=-150, sTypoLineGap=0,
                  usWinAscent=850, usWinDescent=150, sCapHeight=700, sxHeight=700)
    font.setupPost()
    font.setupMaxp()
    font.font.recalcTimestamp = False
    font.font["head"].created = font.font["head"].modified = 3900000000
    destination = Path(__file__).resolve().parents[1] / "apps/desktop/src/control/type/WallplayWide.ttf"
    destination.parent.mkdir(exist_ok=True)
    font.save(destination)


if __name__ == "__main__":
    build()
