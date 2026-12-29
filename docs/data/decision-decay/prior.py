"""Recheck already published RSI summaries. No model calls or additional trials."""
import json
import math
from pathlib import Path
import urllib.request

URL = 'https://hyunnicolou.github.io/data/rsi.json'


def main():
    with urllib.request.urlopen(URL,timeout=45) as f:
        public = json.load(f)
    handwritten = public['fixed-editor']['handwritten']
    total = sum(r['blocks'] for r in handwritten.values())
    match = sum(r['cue_matches'] for r in handwritten.values())
    different = sum(r['blocks']-r['cue_same_reads'] for r in
                    (handwritten['first_A'],handwritten['first_B']))
    assert total==match==72 and different==17
    pilot = public['when-to-edit']
    budget = pilot['by_budget']['first']
    rows = {}
    for b in ('0','1','2','4'):
        keep = pilot['fixed'][b]['keep']
        rows[b] = dict(keep=keep)
        for mode in ('feedback','masked'):
            c = budget[b][mode]
            assert math.isclose(c['acc']-keep,c['corrected']-c['broken'],abs_tol=1e-12)
            assert math.isclose(c['gain'],c['acc']-keep,abs_tol=1e-12)
            rows[b][mode] = dict(accuracy=c['acc'],repair=c['corrected'],damage=c['broken'],
                                 gain=c['gain'])
        rows[b]['feedbackOverMasked'] = rows[b]['feedback']['accuracy']-rows[b]['masked']['accuracy']
    result = dict(source=URL,equalProjectWeight=True,matchedPrograms=match,
                  differentFirstReads=different,firstDraw=rows)
    Path('prior.json').write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')
    print('Public summary identities hold.')


if __name__=='__main__':
    main()
