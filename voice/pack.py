"""Joins the recorded clips into the files car mode plays.  python pack.py REC_DIR ../src/voice/michael"""
import hashlib, json, os, shutil, sys
from script import *
rec, out = sys.argv[1], sys.argv[2]; shutil.rmtree(out, ignore_errors=True); os.makedirs(out + '/q'); os.makedirs(out + '/n')
def clip(t):
    p = f'{rec}/{hashlib.sha1(t.encode()).hexdigest()[:16]}.mp3'
    return open(p, 'rb').read() if os.path.exists(p) else None
def join(path, lines):
    b = [clip(t) for t in lines]
    if None in b: return None
    at = [0]
    for x in b: at.append(at[-1] + len(x))
    open(path, 'wb').write(b''.join(b)); return at
def table(name, lines):
    at = join(f'{out}/{name}.mp3', lines); return {t: at[i:i + 2] for i, t in enumerate(lines)} if at else {}
idx = {'core': table('core', CORE), 'scores': table('scores', SCORES), 'lines': [t[1:] for t in name('X')], 'names': {}, 'q': {}}
for q in BANK:
    at = join(f"{out}/q/{q['id']}.mp3", question(q))
    if at: idx['q'][q['id']] = at
for n in NAMES:
    at = join(f'{out}/n/{n}.mp3', name(n))
    if at: idx['names'][n] = at
json.dump(idx, open(out + '/index.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('questions', len(idx['q']), 'of', len(BANK), '| names', len(idx['names']), '| core', len(idx['core']), '| scores', len(idx['scores']), '| MB', round(sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(out) for f in fs) / 1e6, 1))
