#!/usr/bin/env python3
"""Generate a 16:9 pitch PDF and matching video frames without dependencies."""
from pathlib import Path
from html import escape

OUT = Path(__file__).resolve().parent
W, H = 960, 540
slides = [
    ('FAIRMEASURE', 'Speed is a claim. Evidence is a system.', [
        'An evidence gate for AI agent benchmark claims',
        'Agent Stack 48  /  Tools & Toolkits',
    ], '01 / INTRO'),
    ('THE PROBLEM', 'A number can look convincing.', [
        'A faster raw rate can hide a failed output check.',
        'A small change can sit inside measurement noise.',
        'A fit-only case is capacity, never speedup.',
        'A missing sweep point can erase the bad news.',
    ], '02 / RISK'),
    ('THE TOOL', 'An evidence gate before publishing.', [
        'Raw repeats + check flags + fit + noise margin',
        'Median comparison and point-level verdicts',
        'Safe wording and a SHA-256 comparison receipt',
        'Available as MCP, CLI, and browser lab',
    ], '03 / ARCHITECTURE'),
    ('DEMO A', 'A gain that survives scrutiny.', [
        'Five repeats per side: median 1,000 -> 1,200 items/s',
        'Output checks pass; 20% clears the 3% noise margin',
        'Claim: 20% faster -> SUPPORTED',
        'Claim: 40% faster -> EXAGGERATED',
    ], '04 / VERIFIED FIXTURE'),
    ('DEMO B', 'A sweep that should be stopped.', [
        '4K: raw 1.275x, but correctness check failed',
        '8K: 0.95x, a slowdown outside noise',
        '16K: only candidate fits; capacity result',
        'Universal speedup claim -> REJECTED',
    ], '05 / REJECTED FIXTURE'),
    ('AGENT LOOP', 'Draft. Audit. Revise. Verify.', [
        'Mistral Small drafts a benchmark headline.',
        'FairMeasure rejects unsupported wording.',
        'The agent revises; safe wording is the fallback.',
        'Try the live lab and inspect the open-source MCP.',
    ], '06 / TAKE IT FOR A SPIN'),
]


def svg_slide(index, tag, title, lines, footer):
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
             '<rect width="960" height="540" fill="#071613"/>',
             '<circle cx="850" cy="80" r="180" fill="none" stroke="#25533d" stroke-width="2"/>',
             '<circle cx="850" cy="80" r="125" fill="none" stroke="#367850" stroke-width="2" stroke-dasharray="5 9"/>',
             '<rect x="42" y="40" width="190" height="30" fill="#193b2a" stroke="#62a263"/>',
             f'<text x="53" y="60" font-size="14" font-family="Arial" fill="#bdff5e" letter-spacing="2">{escape(tag)}</text>',
             f'<text x="42" y="148" font-size="48" font-weight="700" font-family="Arial" fill="#eff9ec">{escape(title)}</text>',
             '<line x1="42" y1="176" x2="918" y2="176" stroke="#4c765a"/>']
    for j, line in enumerate(lines):
        y = 228 + j * 58
        parts += [f'<circle cx="56" cy="{y - 7}" r="5" fill="#bdff5e"/>',
                  f'<text x="78" y="{y}" font-size="23" font-family="Arial" fill="#d9ebdc">{escape(line)}</text>']
    parts += [f'<text x="42" y="508" font-size="14" font-family="Arial" fill="#79aa84" letter-spacing="2">{escape(footer)}</text>',
              f'<text x="840" y="508" font-size="14" font-family="Arial" fill="#79aa84">{index:02d} / 06</text>', '</svg>']
    return ''.join(parts)


for i, slide in enumerate(slides, 1):
    (OUT / f'frame-{i:02d}.svg').write_text(svg_slide(i, *slide))


def pdf_escape(text):
    return text.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')


objects = [None]
def add(data):
    objects.append(data.encode('latin-1') if isinstance(data, str) else data)
    return len(objects) - 1


font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
pages = add(b'')
page_ids = []
for i, (tag, title, lines, footer) in enumerate(slides, 1):
    commands = ['0.027 0.086 0.075 rg 0 0 960 540 re f',
                '0.074 0.16 0.11 rg 42 470 210 34 re f',
                '0.3 0.53 0.34 RG 42 365 m 918 365 l S',
                '0.74 1 0.37 rg BT /F1 14 Tf 53 480 Td (' + pdf_escape(tag) + ') Tj ET',
                '0.94 0.98 0.93 rg BT /F1 44 Tf 42 393 Td (' + pdf_escape(title) + ') Tj ET']
    for j, line in enumerate(lines):
        y = 312 - j * 58
        commands += [f'0.74 1 0.37 rg 51 {y + 5} 8 8 re f',
                     '0.85 0.92 0.86 rg BT /F1 21 Tf 78 ' + str(y) + ' Td (' + pdf_escape(line) + ') Tj ET']
    commands += ['0.44 0.69 0.5 rg BT /F1 13 Tf 42 32 Td (' + pdf_escape(footer) + ') Tj ET',
                 f'BT /F1 13 Tf 840 32 Td ({i:02d} / 06) Tj ET']
    content = '\n'.join(commands).encode('latin-1')
    stream = add(f'<< /Length {len(content)} >>\nstream\n'.encode() + content + b'\nendstream')
    page_ids.append(add(f'<< /Type /Page /Parent {pages} 0 R /MediaBox [0 0 960 540] /Resources << /Font << /F1 {font} 0 R >> >> /Contents {stream} 0 R >>'))
objects[pages] = f'<< /Type /Pages /Count {len(page_ids)} /Kids [ ' + ' '.join(f'{page} 0 R' for page in page_ids) + ' ] >>'
objects[pages] = objects[pages].encode()
catalog = add(f'<< /Type /Catalog /Pages {pages} 0 R >>')
pdf = bytearray(b'%PDF-1.4\n')
offsets = [0]
for i, obj in enumerate(objects[1:], 1):
    offsets.append(len(pdf))
    pdf += f'{i} 0 obj\n'.encode() + obj + b'\nendobj\n'
xref = len(pdf)
pdf += f'xref\n0 {len(objects)}\n0000000000 65535 f \n'.encode()
for offset in offsets[1:]:
    pdf += f'{offset:010d} 00000 n \n'.encode()
pdf += f'trailer\n<< /Size {len(objects)} /Root {catalog} 0 R >>\nstartxref\n{xref}\n%%EOF'.encode()
(OUT / 'FairMeasure-pitch.pdf').write_bytes(pdf)
print('Wrote pitch PDF and SVG video frames')
