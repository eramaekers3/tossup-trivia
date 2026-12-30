"""Writes src/ear/words.json: how every accepted answer sounds and is spelled, for the listener.
  python words.py SOUNDS_TOKENS.txt LETTERS_BPE.model"""
import json, re, sys, unicodedata
import sentencepiece as spm
from misaki import en, espeak
from num2words import num2words
from script import *
VOW = {'ə': 'AH', 'ɪ': 'IH', 'i': 'IY', 'ɛ': 'EH', 'æ': 'AE', 'ɑ': 'AA', 'ɔ': 'AO', 'ʊ': 'UH', 'u': 'UW', 'ʌ': 'AH', 'A': 'EY', 'I': 'AY', 'W': 'AW', 'Y': 'OY', 'O': 'OW', 'ɜ': 'ER', 'ᵊ': 'AH', 'ɐ': 'AH', 'o': 'OW', 'e': 'EH', 'a': 'AA', 'ɒ': 'AA', 'ᵻ': 'IH', 'ɚ': 'ER'}
CON = {'ʤ': 'JH', 'ʧ': 'CH', 'ʃ': 'SH', 'ʒ': 'ZH', 'θ': 'TH', 'ð': 'DH', 'ŋ': 'NG', 'ɹ': 'R', 'r': 'R', 'j': 'Y', 'T': 'T', 'ɡ': 'G', 'g': 'G', 'h': 'HH', 'b': 'B', 'd': 'D', 'f': 'F', 'k': 'K', 'l': 'L', 'm': 'M', 'n': 'N', 'p': 'P', 's': 'S', 't': 'T', 'v': 'V', 'w': 'W', 'z': 'Z', 'ʔ': 'T', 'x': 'K', 'ɾ': 'T'}
G = en.G2P(trf=False, british=False, fallback=espeak.EspeakFallback(british=False))
ids = {l.split()[0]: int(l.split()[1]) for l in open(sys.argv[1])}; sp = spm.SentencePieceProcessor(); sp.load(sys.argv[2])
def sounds(t):
    o, st = [], '0'
    for c in G(spoken(t))[0].replace('əɹ', 'ɚ').replace('ɜɹ', 'ɜ').replace('ː', ''):
        if c == 'ˈ': st = '1'
        elif c == 'ˌ': st = '2'
        elif c in VOW: o.append(VOW[c] + st); st = '0'
        elif c in CON: o.append(CON[c])
    return [ids[x] for x in o]
def letters(t):
    t = re.sub(r'\d+', lambda m: ' ' + num2words(int(m[0]), to='year' if len(m[0]) == 4 else 'cardinal') + ' ', re.sub(r'\[(.*?)\]\(.*?\)', r'\1', spoken(t)).replace('&', ' and '))
    t = re.sub(r"[^A-Z' ]", ' ', unicodedata.normalize('NFD', t).encode('ascii', 'ignore').decode().upper().replace('-', ' ')); t = ' '.join(t.split())
    return sp.encode(t) if t else []
def forms(q):
    m = re.search('_(.+?)_', q['a']); r = [m[1] if m else q['a']] + q['x']
    r = list(dict.fromkeys(re.sub(r'^(the|a|an) ', '', x, flags=re.I) for x in r))
    return [x for x in r if len(x) > 1] or r   # a lone letter would match almost anything
def apart(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (KIND.get(x, x) != KIND.get(y, y)))
    return d[-1] / max(len(a), len(b), 1)
KIND = {i: re.sub(r'\d', '', k) for k, i in ids.items()}  # stress doesn't matter
Q_CAT = [q['c'] for q in BANK]
def rivals(Q):
    """Other answers that sound close to each one, so that "Kansas" isn't taken for "Canada"."""
    main = {}
    for i, q in enumerate(Q): main.setdefault(json.dumps(q[0][0]), i)
    hold = lambda a, b: f",{','.join(map(str, a))}," in f",{','.join(map(str, b))},"
    out = []
    for q in Q:
        near = []
        for k, i in main.items():
            p = Q[i][0][0]
            if any(p == f[0] or hold(p, f[0]) or hold(f[0], p) for f in q): continue
            if any(abs(len(f[0]) - len(p)) <= 4 for f in q[:1]) and .25 <= (d := apart(q[0][0], p)) <= .67: near.append((d + .1 * (Q_CAT[i] != Q_CAT[len(out)]), i))
        out.append([i for d, i in sorted(near)[:8]])
    return out
if __name__ == '__main__':
    out = {'q': [[[sounds(f), letters(f)] for f in forms(q)] for q in BANK], 'cmd': {k: [[sounds(f), letters(f)] for f in v] for k, v in {'skip': ['skip', 'skip it', 'skip this one', 'next question'], 'repeat': ['repeat', 'repeat that', 'say that again', 'repeat the question'], 'pause': ['pause', 'pause the game', 'pause game'], 'resume': ['resume', 'keep going', 'resume the game']}.items()}}
    out['near'] = rivals(out['q'])
    json.dump(out, open(os.path.join(HERE, '../src/ear/words.json'), 'w'), separators=(',', ':')); print(len(out['q']), 'questions', os.path.getsize(os.path.join(HERE, '../src/ear/words.json')), 'bytes', 'empty', sum(not a for q in out['q'] for a, b in q), sum(not b for q in out['q'] for a, b in q))
