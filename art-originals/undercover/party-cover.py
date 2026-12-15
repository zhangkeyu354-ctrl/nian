"""Original flat vector illustrations. Outlines use SIL OFL Noto Sans CJK SC Bold.
Regenerate SVGs with: python art-originals/undercover/party-cover.py
Optional font override: NOTO_SC_BOLD=/path/to/NotoSansCJK-Bold.ttc
"""
from pathlib import Path
import os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen

INK='#292044'
PURPLE='#52409e'
LILAC='#a99ae2'
WARM='#fff0cf'
PINK='#ffa4ad'
YELLOW='#ffcd69'
MINT='#a8e5c8'
PATH=Path(__file__).parent
font=TTFont(os.environ.get('NOTO_SC_BOLD','/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'),fontNumber=2)
assert any(n.toUnicode()=='Noto Sans CJK SC' for n in font['name'].names if n.nameID in (1,16))
glyphs=font.getGlyphSet()
def glyph(c,x,y,h,tilt):
    g=glyphs[font.getBestCmap()[ord(c)]]
    p=SVGPathPen(glyphs);g.draw(p)
    bounds=BoundsPen(glyphs);g.draw(bounds)
    a,b,d,e=bounds.bounds
    s=h/(e-b)
    return f'<g transform="translate({x} {y}) rotate({tilt})"><path transform="scale({s:.5f} {-s:.5f}) translate({-(a+d)/2} {-e})" d="{p.getCommands()}"/></g>'
def lettering(wide=False):
    if wide:
        chars=''.join(glyph(c,x,y,h,tilt) for c,x,y,h,tilt in [
            ('谁',146,122,127,-7),('是',291,131,110,5),('卧',145,269,147,-3),('底',311,266,152,5)])
    else:
        chars=''.join(glyph(c,x,y,h,tilt) for c,x,y,h,tilt in [
            ('谁',138,95,114,-8),('是',274,100,110,4),('卧',420,84,126,-3),('底',577,82,129,6)])
    return f'<g fill="{WARM}" aria-label="谁是卧底">{chars}</g>'
def card(dx,dy,rot,f,expression='back'):
    if expression=='caught':
        face=f'''<path d="M26 35q7-9 15-2m24 0q7-8 15 0"/>
        <path d="M47 58q9-11 16 0q-9 2-16 0Z" fill="{INK}"/>
        <path d="M86 22q13 13 5 17q-8 1-5-17Z" fill="#faf8fc" stroke-width="2.4"/>'''
    else:
        face='<path d="M40 40h30m-29 6h28"/><path d="M39 76q15-19 30 0q-15 19-30 0Z"/><path d="M54 72v8"/>'
    return f'''<g transform="translate({dx} {dy}) rotate({rot})" stroke="{INK}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round">
    <rect y="6" width="108" height="141" rx="11" fill="{INK}"/><rect width="108" height="141" rx="11" fill="{f}"/>
    <path d="M12 21v-8h8m76 107v8h-8" fill="none" stroke-width="3"/>
    <g transform="translate(0 10)" fill="none">{face}</g></g>'''
# Three off-frame hands: finger points, a palm on the table, and a card being offered.
def point():
    return f'''<g transform="translate(-15 339) rotate(-18)" stroke="{INK}" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-9 24h80q14 0 25-14l17-22q5-8 17-4l24 7l55-3q11 0 11 9q0 8-10 9l-51 4l4 6q5 9-3 14q10 10-3 18q2 9-8 13l-27 11q-16 6-35-5l-95 1Z" fill="#f7b18f"/>
    <path d="M139 10l18-2m-16 22h17m-16 17h12" stroke-width="3.7" fill="none"/>
    <path d="M-30 15l102 2q-9 34 6 67l-107-2Z" fill="{MINT}"/>
    <path d="M55 26l3 43" stroke-width="3.6"/><path d="M48 56l3 13" stroke-width="2.5"/>
    </g>'''
def offer():
    return f'''<g transform="translate(680 419) rotate(20)" stroke="{INK}" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M65 33L-13 20q-19-1-34-10l-18-13q-9-6-18-3q-11 4-5 14l21 24q-20 1-32-8l-27-17q-9-5-15 1q-6 8 4 15l23 20q23 18 53 20l126 24Z" fill="#a75c53"/>
    <path d="M90 33L-10 22q-7 30-21 53l107 20Z" fill="{YELLOW}"/>
    <path d="M4 29L-6 72" fill="none" stroke-width="3.5"/></g>'''
def tap():
    return f'''<g transform="translate(276 549) rotate(14)" stroke="{INK}" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M9 29L6-24q-1-15-14-23l-34-24q-11-9-5-18q7-8 17-1l24 17l-13-32q-4-10 4-14q9-4 14 6l12 29l-3-30q-1-12 8-12q9-1 10 11l5 31l7-23q3-10 12-7q9 2 6 13l-8 31q9 10 6 32l-4 68Z" fill="#ffd0ab"/>
    <path d="M-4-70q4 9 17 10m19-25q1 7 6 10" fill="none" stroke-width="3.5"/>
    <path d="M0 27l-1-48q31 6 64-2l-4 57Z" fill="{PINK}"/>
    <path d="M8-8q25 5 44-1" fill="none" stroke-width="3.5"/></g>'''
def pile():
    return (card(328,367,-42,MINT)+card(414,300,25,PINK)+card(327,289,-10,YELLOW,'caught'))
def scene():
    return f'''<path d="M-53 499C31 281 151 225 350 219c165-6 293 63 410 185l-1 196H-56Z" fill="#6652b4"/>
    <path d="M-11 486C75 295 212 242 350 240c149-2 293 63 377 170" fill="none" stroke="{LILAC}" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M223 327l22-11m-28-9l28-5m274-25l9-29m0 40l20-19m-71 193l18 17m-5-27l24 10" fill="none" stroke="{WARM}" stroke-width="4.5" stroke-linecap="round"/>
    {f'<g transform="translate(5 -6) scale(1.15 1)">{point()}</g>'}{pile()}{offer()}{tap()}'''
def render(wide):
    if wide:
        w,h=1120,630
        # Landscape has its own type block and a top-to-bottom flow of hands on the right.
        art=f'''<path d="M412 630C426 413 540 230 778 218c165-8 285 37 373 141v275Z" fill="#6652b4"/>
        <path d="M432 630C463 410 603 242 783 240c146-4 277 44 329 121" fill="none" stroke="{LILAC}" stroke-width="4"/>
        <g transform="translate(424 43) scale(.99)">
          <path d="M276 283l19-19m193-14l-2-28m17 37l19-11m-85 199l20 15" fill="none" stroke="{WARM}" stroke-width="5" stroke-linecap="round"/>
          <g transform="translate(643 -190) rotate(72) scale(1.45)">{point()}</g>
          <g transform="translate(-14 0) scale(1.03)">{pile()}</g>
          <g transform="translate(48 -37) rotate(3 600 400)">{offer()}</g>
          <g transform="translate(28 44)">{tap()}</g>
        </g>
        <path d="M89 452q151 16 280-14" fill="none" stroke="{PINK}" stroke-width="7" stroke-linecap="round"/>
        {lettering(True)}'''
    else:
        w,h=720,540
        art=scene()+f'<g transform="translate(140 13) scale(.81)">{lettering()}</g>'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" aria-label="谁是卧底">
<title>谁是卧底</title>
<rect width="{w}" height="{h}" fill="{PURPLE}"/>{art}</svg>\n'''
for wide in (False,True):
    (PATH/('party-wide.svg' if wide else 'party-card.svg')).write_text(render(wide),encoding='utf-8')
