import io
import logging
import re
from pathlib import Path

import music21 as m21
import verovio
from music21 import midi as m21midi
from reportlab.graphics import renderPDF
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from svglib.svglib import svg2rlg

from ..errors import ToolError
from ..media import ProgressCallback, report
from ..models import ScoreOptions, ScoreResult

logger = logging.getLogger(__name__)

MAX_MIDI_BYTES = 2 * 1024 * 1024
MAX_PAGES = 50
DEFAULT_TEMPO = 120.0
QUARTER_DIVISORS = (8, 3)
BASS_CLEF_BELOW = 50

VEROVIO_OPTIONS = {
    "pageWidth": 1500,
    "pageHeight": 2121,
    "pageMarginLeft": 100,
    "pageMarginRight": 100,
    "pageMarginTop": 200,
    "pageMarginBottom": 120,
    "scale": 100,
    "header": "none",
    "adjustPageHeight": False,
    "breaks": "auto",
    "footer": "none",
    "mnumInterval": 1,
    "svgViewBox": True,
    "svgRemoveXlink": True,
}


def midi_to_score(
    src: Path,
    out_dir: Path,
    options: ScoreOptions,
    progress: ProgressCallback | None = None,
) -> ScoreResult:
    out_dir.mkdir(parents=True, exist_ok=True)
    report(progress, 0.0, "Reading MIDI")
    score = build_score(src, options.title)

    report(progress, 0.4, "Writing MusicXML")
    musicxml_path = out_dir / "score.musicxml"
    try:
        score.write("musicxml", fp=str(musicxml_path))
    except Exception as exc:
        logger.warning("MusicXML export failed: %s", exc)
        raise ToolError("Could not build sheet music from this MIDI file.") from exc
    if not options.title:
        _drop_placeholder_title(musicxml_path)

    report(progress, 0.6, "Engraving")
    pdf_path = out_dir / "score.pdf"
    pages = render_pdf(musicxml_path, pdf_path, options.title, _tempo_of(score), progress)
    report(progress, 1.0, "Done")
    return ScoreResult(musicxml_path=musicxml_path, pdf_path=pdf_path, pages=pages)


def _read_midi_stream(src: Path) -> m21.stream.Stream:
    if not src.is_file():
        raise ToolError("Input file not found.")
    if src.stat().st_size > MAX_MIDI_BYTES:
        raise ToolError("MIDI file is too large (limit 2 MB).")
    try:
        midi_file = m21midi.MidiFile()
        midi_file.open(str(src.resolve()), attrib="rb")
        try:
            midi_file.read()
        finally:
            midi_file.close()
        return m21midi.translate.midiFileToStream(midi_file, quarterLengthDivisors=QUARTER_DIVISORS)
    except Exception as exc:
        logger.warning("MIDI parse failed: %s", exc)
        raise ToolError("Could not read this MIDI file.") from exc


def _drop_placeholder_title(path: Path) -> None:
    xml = path.read_text(encoding="utf-8")
    path.write_text(
        re.sub(r"\s*<movement-title>Music21 Fragment</movement-title>", "", xml), encoding="utf-8"
    )


def _tempo_of(score: m21.stream.Score) -> float | None:
    mark = _first(score.flatten(), m21.tempo.MetronomeMark)
    if isinstance(mark, m21.tempo.MetronomeMark) and mark.number:
        return float(mark.number)
    return None


def _first(flat: m21.stream.Stream, cls: type) -> m21.base.Music21Object | None:
    found = flat.getElementsByClass(cls)
    return found[0] if len(found) else None


def build_score(src: Path, title: str | None) -> m21.stream.Score:
    parsed = _read_midi_stream(src)
    flat = parsed.flatten()
    notes = list(flat.notes)
    if not notes:
        raise ToolError("The MIDI file contains no notes.")

    tempo = _first(flat, m21.tempo.MetronomeMark)
    bpm = (
        float(tempo.number)
        if isinstance(tempo, m21.tempo.MetronomeMark) and tempo.number
        else DEFAULT_TEMPO
    )
    meter = _first(flat, m21.meter.TimeSignature)
    key_sig = _first(flat, m21.key.KeySignature)

    flat_sharps = key_sig.sharps if isinstance(key_sig, m21.key.KeySignature) else 0
    median_pitch = sorted(p.midi for n in notes for p in n.pitches)[
        sum(len(n.pitches) for n in notes) // 2
    ]

    part = m21.stream.Part()
    part.insert(0, m21.clef.BassClef() if median_pitch < BASS_CLEF_BELOW else m21.clef.TrebleClef())
    part.insert(0, m21.tempo.MetronomeMark(number=round(bpm, 1)))
    part.insert(
        0,
        m21.meter.TimeSignature(meter.ratioString)
        if isinstance(meter, m21.meter.TimeSignature)
        else m21.meter.TimeSignature("4/4"),
    )
    if key_sig is not None:
        part.insert(0, m21.key.KeySignature(flat_sharps))
    for n in notes:
        copy = (
            m21.chord.Chord(n.pitches)
            if isinstance(n, m21.chord.Chord)
            else m21.note.Note(n.pitches[0])
        )
        copy.quarterLength = n.quarterLength
        if flat_sharps < 0:
            for p in copy.pitches:
                if p.accidental is not None and p.accidental.alter > 0:
                    p.getEnharmonic(inPlace=True)
        part.insert(n.offset, copy)

    score = m21.stream.Score()
    score.insert(0, part)
    score.metadata = m21.metadata.Metadata()
    if title:
        score.metadata.title = title
    score.makeNotation(inPlace=True)
    return score


def _strip_tempo(svg: str) -> str:
    """svglib cannot draw the SMuFL glyph in Verovio's tempo mark; the PDF prints BPM instead."""
    start = re.search(r'<g id="[^"]*" class="tempo">', svg)
    if start is None:
        return svg
    depth = 0
    for token in re.finditer(r"<g[\s>]|</g>", svg[start.start() :]):
        depth += 1 if token.group().startswith("<g") else -1
        if depth == 0:
            return svg[: start.start()] + svg[start.start() + token.end() :]
    return svg


def _flatten_nested_svg(svg: str) -> str:
    """svglib ignores the unsized nested <svg viewBox> Verovio emits; use a scaled <g> instead."""
    root = re.search(r'<svg viewBox="0 0 (\d+(?:\.\d+)?) ', svg)
    nested = re.search(r'<svg class="definition-scale"[^>]*viewBox="0 0 (\d+) \d+">', svg)
    if root is None or nested is None:
        return svg
    factor = float(root.group(1)) / float(nested.group(1))
    close = svg.rfind("</svg>", 0, svg.rfind("</svg>"))
    return (
        svg[: nested.start()]
        + f'<g transform="scale({factor})" color="black" font-family="Times, serif">'
        + svg[nested.end() : close]
        + "</g>"
        + svg[close + len("</svg>") :]
    )


def render_pdf(
    musicxml_path: Path,
    pdf_path: Path,
    title: str | None,
    tempo_bpm: float | None,
    progress: ProgressCallback | None,
) -> int:
    toolkit = verovio.toolkit()
    toolkit.setOptions(VEROVIO_OPTIONS)
    if not toolkit.loadFile(str(musicxml_path)):
        raise ToolError("Could not engrave the sheet music.")
    pages = toolkit.getPageCount()
    if pages < 1:
        raise ToolError("Could not engrave the sheet music.")
    if pages > MAX_PAGES:
        raise ToolError("The score is too long to export as PDF.")
    pdf = canvas.Canvas(str(pdf_path), pagesize=A4)
    page_w, page_h = A4
    for page in range(1, pages + 1):
        report(progress, 0.6 + 0.4 * (page - 1) / pages, f"Rendering page {page} of {pages}")
        drawing = svg2rlg(io.StringIO(_flatten_nested_svg(_strip_tempo(toolkit.renderToSVG(page)))))
        if drawing is None:
            raise ToolError("Could not engrave the sheet music.")
        factor = min(page_w / drawing.width, page_h / drawing.height)
        drawing.scale(factor, factor)
        drawing.width *= factor
        drawing.height *= factor
        renderPDF.draw(drawing, pdf, 0, page_h - drawing.height)
        if page == 1:
            _draw_header(pdf, page_w, page_h, title, tempo_bpm)
        pdf.showPage()
    pdf.save()
    return pages


def _draw_header(
    pdf: canvas.Canvas, page_w: float, page_h: float, title: str | None, tempo_bpm: float | None
) -> None:
    y = page_h - 48
    if title:
        pdf.setFont("Helvetica-Bold", 18)
        pdf.drawCentredString(page_w / 2, y, _latin1(title))
        y -= 20
    if tempo_bpm:
        pdf.setFont("Helvetica", 10)
        pdf.drawString(54, y, f"Tempo: {tempo_bpm:g} BPM")


def _latin1(text: str) -> str:
    return text.encode("latin-1", errors="replace").decode("latin-1")
