"""Build UNO art-only CC0 samples; requires imageio-ffmpeg. No game integration."""
import pathlib, subprocess, json, re, hashlib, tempfile
import imageio_ffmpeg

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'apps/web/public/assets/un/sfx'
OUT.mkdir(parents=True, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
SRC = ROOT / 'apps/web/public/assets'
# Preview cues, not recorded human speech. Kenney pack is already vendored by the project.
FILES = {
    'shuffle': ('black-a-510k/audio/shuffle.wav', ''),
    'deal': ('black-a-510k/audio/contact1.wav', ''),
    'play': ('black-a-510k/audio/contact2.wav', ''),
    'draw': ('black-a-510k/audio/cut.wav', ''),
    'draw-many': ('cc0/sfx/casino_cardShuffle.mp3', ''),
    'reverse': ('cc0/sfx/ui_switch7.mp3', ''),
    'skip': ('cc0/sfx/ui_switch2.mp3', ''),
    'wild': ('cc0/sfx/digital_phaseJump1.mp3', ''),
    'uno': ('cc0/sfx/digital_lowThreeTone.mp3', ''),
    'caught': ('cc0/sfx/digital_lowDown.mp3', ''),
    'penalty-big': ('cc0/sfx/metalPot2.mp3', ''),
    'win': ('cc0/sfx/digital_powerUp2.mp3', ''),
    'turn': ('cc0/sfx/ui_rollover2.mp3', ''),
}

def measure(path):
    r = subprocess.run([FF, '-hide_banner', '-i', str(path), '-af',
        'loudnorm=I=-18:TP=-3:LRA=7:print_format=json', '-f', 'null', '-'], capture_output=True, text=True)
    return json.loads(re.findall(r'\{[^{}]+\}', r.stderr)[-1])

report = []
for name, (source, _) in FILES.items():
    src = SRC / source
    target = -24 if name == 'turn' else -18
    # Short transients need a >=400ms measurement window. Preserve the tail; no amplification above -3dBTP.
    # Reduce the crest factor before normalization. One-pass loudnorm alone cannot
    # raise a 30ms impulse to -18 LUFS without an excessive peak.
    prep = tempfile.NamedTemporaryFile(suffix='.wav', delete=False); prep.close()
    subprocess.run([FF, '-y','-loglevel','error','-i',str(src),'-af',
        'acompressor=threshold=0.015:ratio=20:attack=0.01:release=25,alimiter=limit=0.0625:level=false,apad=pad_dur=0.4',
        '-ac','1','-ar','44100',prep.name],check=True)
    m = measure(prep.name)
    gain = min(target-float(m['input_i']), -5-float(m['input_tp']))
    filt = f'volume={gain}dB'
    dst = OUT / f'{name}.mp3'
    subprocess.run([FF, '-y', '-hide_banner', '-loglevel', 'error', '-i', prep.name,
        '-af', filt, '-ac', '1', '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '64k', str(dst)], check=True)
    actual = measure(dst)
    pathlib.Path(prep.name).unlink()
    assert float(actual['input_tp']) < -3, (name, actual)
    assert dst.stat().st_size < 30000, (name, dst.stat().st_size)
    report.append({'file': dst.name, 'source': source, 'bytes': dst.stat().st_size,
        'sha256_source': hashlib.sha256(src.read_bytes()).hexdigest(),
        'integrated_lufs': actual['input_i'], 'true_peak_dbtp': actual['input_tp'], 'target_lufs': target})

doc = ROOT / 'docs/uno'
doc.mkdir(parents=True, exist_ok=True)
(doc / 'audio-measurements.json').write_text(json.dumps(report, indent=2), encoding='utf8')
sources=[]
for r in report:
    source=r['source'];name=source.split('/')[-1].replace('.mp3','.ogg')
    for prefix in ['casino_','digital_','ui_']:name=name.removeprefix(prefix)
    category='Casino sounds (50 sounds)' if 'casino_' in source else 'Digital sounds (60 sounds)' if 'digital_' in source else 'UI sounds (50 sounds)' if 'ui_' in source else 'RPG sounds (50 sounds)'
    sources.append({**r,'license':'CC0-1.0','source_url':'https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips' if source.startswith('black') else 'https://github.com/iwenzhou/kenney',
        'original_mirror_path':None if source.startswith('black') else f'Audio (295 files)/{category}/{name}'})
(doc / 'audio-sources.json').write_text(json.dumps(sources,indent=2),encoding='utf8')
license = ['UNO preview sound effects — CC0 1.0 Universal',
    'https://creativecommons.org/publicdomain/zero/1.0/',
    'No voice recording: uno.mp3 is an electronic announcement cue.',
    'Edits: mono MP3 64kbps, padded tail, EBU loudness normalization (-18 LUFS; turn -24).',
    'Original CC0 notices: black-a-510k/audio/LICENSE-CC0.txt and cc0/README.md.',
    'Kenney source mirror: https://github.com/iwenzhou/kenney',
    'Kenney Casino Audio: https://kenney.nl/assets/casino-audio',
    'Kenney Interface Sounds: https://kenney.nl/assets/interface-sounds', '']
for r in report:
    license.append(f"{r['file']} <- apps/web/public/assets/{r['source']} | {r['integrated_lufs']} LUFS | {r['bytes']} bytes")
    if r['source'].startswith('black'):
        license.append('Source: https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips (CC0; existing repository license)')
    else:
        license.append('Source: Kenney Asset Pack 1 / Kenney Audio; https://github.com/iwenzhou/kenney (CC0; existing repository provenance)')
(OUT / 'LICENSE-CC0.txt').write_text('\n'.join(license)+'\n', encoding='utf8')
print(json.dumps(report, indent=2))
