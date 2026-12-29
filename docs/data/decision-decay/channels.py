"""Exact finite counterexample and constant conditional-survival example."""
import datetime as dt
from itertools import product
import json
import math
from pathlib import Path

NAMES = ('relation','proxy','execution')
BASE = (.8,.9,.95)


def law(means,dependent=False):
    """Means specify binary agreement signs. Dependence shares a U(0,1) for S and F."""
    a,b,c = means
    for x,m,s,f in product((-1,1), repeat=4):
        ps,pf = (1+b)/2,(1+c)/2
        if dependent:
            # Intersect the uniform intervals associated with S=s and F=f.
            low = max(0 if s==1 else ps,0 if f==1 else pf)
            high = min(ps if s==1 else 1,pf if f==1 else 1)
            weight = max(0,high-low)
        else:
            weight = (1+s*b)*(1+f*c)/4
        yield x,m,s,f,.5*(1+m*a)/2*weight


def observe(means,dependent=False):
    rows = list(law(means,dependent))
    def expectation(fn):
        return math.fsum(fn(x,m,s,f)*p for x,m,s,f,p in rows)
    assert math.isclose(expectation(lambda *args: 1),1)
    for i,mu in enumerate(means,1):
        assert math.isclose(expectation(lambda *args: args[i]),mu)
    # X is hidden, Y=XM, Z=XS and action A=ZF.
    edge = expectation(lambda x,m,s,f: (x*m)*(x*s)*f)
    proxy = expectation(lambda x,m,s,f: (x*m)*(x*s))
    fidelity = expectation(lambda x,m,s,f: x*(x*s))
    follow = expectation(lambda x,m,s,f: (x*s)*(x*s)*f)
    assert math.isclose(proxy,means[0]*means[1])
    if not dependent:
        assert math.isclose(edge,math.prod(means))
    return dict(edge=edge,beforeAction=proxy,proxyFidelity=fidelity,actionFidelity=follow)


def main():
    worlds = {}
    for k,name in enumerate(NAMES):
        series = []
        for t in range(17):
            means = list(BASE)
            means[k] *= 2**(-t/4)
            row = observe(means)
            resets = []
            for j in range(3):
                test = means.copy()
                test[j] = BASE[j]
                new = observe(test)['edge']
                resets.append(new)
                assert math.isclose(new,math.prod(BASE) if j==k else row['edge'])
            series.append(dict(age=t,means=means,reset=resets,**row))
        worlds[name] = series
    for t in range(17):
        assert all(math.isclose(series[t]['edge'],math.prod(BASE)*2**(-t/4))
                   for series in worlds.values())
    dependent = observe(BASE,True)
    assert math.isclose(dependent['edge'],.76)
    survival = [(.98**n) for n in range(101)]
    assert all(math.isclose(b/a,.98) for a,b in zip(survival,survival[1:]))
    result = dict(worlds=worlds,base=BASE,names=NAMES,dependent=dependent,
                  survival=survival,utc=dt.datetime.now(dt.timezone.utc).isoformat())
    Path('channels.json').write_text(json.dumps(result,allow_nan=False,indent=2)+'\n')
    print('All state and reset checks passed.')


if __name__=='__main__':
    main()
