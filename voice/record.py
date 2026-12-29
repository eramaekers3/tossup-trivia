"""Records the car mode voice with Kokoro-82M, an open-source (Apache 2.0) voice model.

  python record.py am_michael OUT [part of]     records whatever is missing, so it can be stopped and restarted
Needs: pip install "misaki[en]" onnxruntime numpy, ffmpeg, plus kokoro-v1.0.onnx, vocab.json and the voice's .bin in $KOKORO."""
import hashlib, json, os, subprocess, sys, time
import numpy as np, onnxruntime as ort
from misaki import en, espeak
from script import *
voice, out = sys.argv[1], sys.argv[2]; part, of = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, 1)
K = os.environ['KOKORO']; os.makedirs(out, exist_ok=True)
V = json.load(open(f'{K}/vocab.json')); style = np.fromfile(f'{K}/{voice}.bin', dtype=np.float32).reshape(-1, 1, 256)
o = ort.SessionOptions(); o.intra_op_num_threads = os.cpu_count(); s = ort.InferenceSession(f'{K}/kokoro-v1.0.onnx', o)
british = voice[0] == 'b'; g2p = en.G2P(trf=False, british=british, fallback=espeak.EspeakFallback(british=british))
def speed(t): return 1.06 if t.rstrip()[-1] == '!' else 1.0
def record(t):
    ids = [V[c] for c in g2p(spoken(t))[0] if c in V]; assert 0 < len(ids) < 509, t
    a = s.run(None, {'tokens': [[0, *ids, 0]], 'style': style[len(ids)], 'speed': np.array([speed(t)], dtype=np.float32)})[0].squeeze()
    on = np.flatnonzero(abs(a) > .012); a = a[max(0, on[0] - 1200):on[-1] + 3600].copy()   # keep 50 ms before, 150 ms after
    f = np.linspace(0, 1, 240); a[:240] *= f; a[-240:] *= f[::-1]
    r = np.sqrt((a[abs(a) > .02] ** 2).mean()); return np.clip(a * min(.115 / r, .97 / abs(a).max()), -1, 1)   # even loudness
def path(t): return f'{out}/{hashlib.sha1(t.encode()).hexdigest()[:16]}.mp3'
lines = CORE + [t for q in BANK for t in question(q)] + SCORES + [t for n in NAMES for t in name(n)]
lines = list(dict.fromkeys(lines))
if __name__ == '__main__':
    todo = [t for i, t in enumerate(lines) if i % of == part and not os.path.exists(path(t))]; t0 = time.time(); sec = 0
    for i, t in enumerate(todo):
        a = record(t); sec += len(a) / 24000; p = path(t)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', '24000', '-ac', '1', '-i', '-', '-b:a', '32k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', p + '.tmp'], input=a.astype(np.float32).tobytes(), check=True); os.rename(p + '.tmp', p)
        if i % 50 == 0: print(i, len(todo), round(sec), 's audio', round(time.time() - t0), 's', flush=True)
    print('DONE', len(todo), round(sec), flush=True)
