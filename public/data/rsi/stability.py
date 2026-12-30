"""Descriptive consistency checks on the paired score profiles. No input identifiers."""
from collections import Counter
from pathlib import Path
import sys,json
import numpy as np
from paired import unpack,contrasts

def consistency(table):
    base,model_scores=unpack(table)
    x=contrasts(base,model_scores)
    out={}
    for key in ['step5','step2','frozen5','updated5']:
        events=x[key].reshape(len(table['seeds']),-1)
        n=len(events)
        ups=(events>0).sum(0)
        downs=(events<0).sum(0)
        hist=Counter((int(a),int(b))for a,b in zip(ups,downs))
        out[key]=dict(items=len(ups),no_change=int(np.sum((ups+downs)==0)),
            positive_only=int(np.sum((ups>0)&(downs==0))),
            negative_only=int(np.sum((downs>0)&(ups==0))),
            both_signs=int(np.sum((ups>0)&(downs>0))),
            all_positive=int(np.sum(ups==n)),all_negative=int(np.sum(downs==n)),
            single_fit=int(np.sum(ups+downs==1)),
            multi_fit=int(np.sum(ups+downs>1)),
            histogram=[[u,d,hist[u,d]]for u,d in sorted(hist)])
        assert sum(out[key][k]for k in ['no_change','positive_only','negative_only','both_signs'])==len(ups)
        assert sum(out[key][k]for k in ['no_change','single_fit','multi_fit'])==len(ups)
        assert int((events>0).sum())==sum(u*c for u,d,c in out[key]['histogram'])
        assert int((events<0).sum())==sum(d*c for u,d,c in out[key]['histogram'])
    prev=np.sign(x['step2'])
    end=np.sign(x['step5'])
    changes=[[int(((prev==i)&(end==j)).sum())for j in [-1,0,1]]for i in [-1,0,1]]
    assert sum(map(sum,changes))==end.size
    out['step2_to_step5']=dict(rows='step2',columns='step5',order=['lower','tie','higher'],counts=changes)
    a=x['updated5']
    b=x['frozen5']
    both=[[int(((np.sign(b)==i)&(np.sign(a)==j)).sum())for j in [-1,0,1]]for i in [-1,0,1]]
    assert sum(map(sum,both))==a.size
    out['against_base']=dict(rows='frozen5',columns='updated5',order=['lower','tie','higher'],counts=both)
    return out

if __name__=='__main__':
    path=Path(sys.argv[1]) if len(sys.argv)>1 else Path('matched-patterns.json')
    print(json.dumps(consistency(json.loads(path.read_text())),indent=2))
