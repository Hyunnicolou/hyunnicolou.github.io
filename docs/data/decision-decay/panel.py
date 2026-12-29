"""Public industry timing diagnostic. Fetch French data at source. Store summaries only."""
import csv
import datetime as dt
import io
import itertools
import json
from pathlib import Path
import re
import urllib.request
import zipfile

import numpy as np
import scipy
from scipy.stats import rankdata

URL = 'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/30_Industry_Portfolios_CSV.zip'
SEED, DRAWS = 20261229, 4000
AGES = (0, 1, 3, 6, 12)
RATES = (0, 10, 50)


def fetch_panel():
    with urllib.request.urlopen(URL, timeout=80) as source:
        body = source.read()
    with zipfile.ZipFile(io.BytesIO(body)) as archive:
        files = [f for f in archive.namelist() if f.lower().endswith('.csv')]
        assert len(files) == 1
        lines = archive.read(files[0]).decode('latin-1').splitlines()
    vintage = re.search(r'(\d{6}) CRSP database', '\n'.join(lines[:8]))
    marker = 'Average Value Weighted Returns -- Monthly'
    start, = (i for i, s in enumerate(lines) if s.strip() == marker)
    reader = csv.reader(lines[start+1:])
    fields = [x.strip() for x in next(reader)[1:]]
    assert len(set(fields)) == len(fields) == 30
    months = {}
    for r in reader:
        if not r or not r[0].strip():
            break
        date = r[0].strip()
        assert re.fullmatch('[0-9]{6}', date)
        if not '196312' <= date <= '202512':
            continue
        assert date not in months and len(r) == 31
        ret = np.array(r[1:], dtype=float)
        assert np.isfinite(ret).all() and (ret > -100).all() and not (ret == -99.99).any()
        months[date] = ret/100
    dates = [f'{y}{m:02}' for y in range(1963,2026) for m in range(1,13)
             if (y,m) >= (1963,12)]
    assert list(months) == dates
    return np.array(list(months.values())), (vintage[1] if vintage else 'not stated'), dates


def signals(panel, indices, lag):
    # Target t is never used. Even age zero leaves t-1 out of formation.
    assert min(indices) >= 12+lag and max(indices) < len(panel)
    windows = indices[:,None] - np.arange(12,1,-1)[None,:] - lag
    return np.prod(1+panel[windows], axis=1)-1


def orders(score):
    i,j = np.triu_indices(score.shape[1],1)
    return np.sign(score[:,i] - score[:,j])


def credit(order, outcome):
    return (1+order*outcome)/2


def targets(scores):
    # Each of P unordered pairs invests in its winner. A tie gives half a win.
    n = scores.shape[1]
    return (rankdata(scores, axis=1, method='average')-1)/(n*(n-1)/2)


def row_sum(a,b):
    return (a*b).sum(1)


def invested(weights, previous_returns, returns):
    before = weights[:-1]*(1+previous_returns)
    before = before/before.sum(axis=1,keepdims=True)
    gross = row_sum(weights[1:],returns)
    no_trade = row_sum(before,returns)
    turnover = np.abs(weights[1:]-before).sum(1)
    assert (weights >= 0).all() and np.allclose(weights.sum(1),1)
    assert ((turnover >= 0) & (turnover <= 2+1e-10)).all()
    return dict(gross=gross,hold=no_trade,turn=turnover)


def costs(p, bp):
    return p['gross']-p['turn']*bp/10000


def rank_ic(x,y):
    def unit(t):
        u = rankdata(t, axis=1)
        u -= u.mean(1,keepdims=True)
        assert (np.linalg.norm(u,axis=1)>0).all()
        return u/np.linalg.norm(u,axis=1,keepdims=True)
    return row_sum(unit(x),unit(y))


def bootstrap(t,span,seed=SEED):
    assert 1 <= span <= t
    rng = np.random.default_rng(seed)
    starts = rng.integers(0,t,(DRAWS,(t+span-1)//span))
    return ((starts[:,:,None]+np.arange(span))%t).reshape(DRAWS,-1)[:,:t]


def estimate(x, idx):
    assert len(x)==idx.shape[1] and np.isfinite(x).all()
    lo,hi = np.percentile(x[idx].mean(1),[2.5,97.5])
    return [float(x.mean()),float(lo),float(hi)]


def counterexamples():
    a = np.array([[7,3,3],[1,1,1],[0,1,2]],float)
    assert np.allclose(targets(a),[[2/3,1/6,1/6],[1/3]*3,[0,1/3,2/3]])
    assert np.array_equal(credit(orders(a),orders(a))[:2],[[1,1,.5],[.5,.5,.5]])
    assert np.array_equal(credit(orders(a),orders(-a))[2],[0,0,0])
    # Both the target month and the skipped month are irrelevant to the signal.
    tape = np.zeros((18,3))
    tape[[15,16],0] = .8
    assert np.allclose(signals(tape,np.array([16]),0),0)
    tape[14,1] = .25
    tape[3,2] = -.20
    assert np.allclose(signals(tape,np.array([16]),0),[[0,.25,0]])
    assert np.allclose(signals(tape,np.array([16]),1),[[0,0,-.2]])
    w = np.array([[1.,0],[0,1.],[0,1.]])
    paid = invested(w,np.zeros((2,2)),np.array([[.1,.2],[.1,.1]]))
    assert np.allclose(paid['turn'],[2,0]) and np.allclose(costs(paid,10),[.198,.1])
    drift = invested(np.ones((2,2))*.5,np.array([[1.,0]]),np.array([[.3,0]]))
    assert np.allclose([drift['hold'][0],drift['turn'][0]],[.2,1/3])
    assert np.isclose(rank_ic(a[2:],-a[2:])[0],-1)
    assert bootstrap(720,24).shape==(DRAWS,720)


def audit(panel, ix, score, gain, damage, fresh, old):
    # A second calculation, no rank library. Reconstruct both books and payoffs.
    pairs = list(itertools.combinations(range(30),2))
    assert len(pairs) == 435
    books = {}
    for age in (0,6):
        for k,t in enumerate(np.arange(ix[0]-1,ix[-1]+1)):
            values = np.array([np.prod(1+panel[t-12-age:t-1-age,j])-1 for j in range(30)])
            np.testing.assert_allclose(values, score[age][k], atol=1e-13)
            book = np.zeros(30)
            for a,b in pairs:
                if values[a] == values[b]:
                    book[a]+=.5
                    book[b]+=.5
                else:
                    book[a if values[a]>values[b] else b]+=1
            book /= 435
            books[age,k] = book
            if k == 0:
                continue
            p = fresh if age == 0 else old
            w = books[age,k-1]*(1+panel[t-1])
            w /= sum(w)
            np.testing.assert_allclose([book@panel[t],sum(abs(book-w)),w@panel[t]],
                                       [p['gross'][k-1],p['turn'][k-1],p['hold'][k-1]], atol=1e-13)
    for k,t in enumerate(ix):
        repair = harm = weighted = 0.
        for i,j in pairs:
            def bet(age):
                a,b = score[age][k+1,[i,j]]
                return 1 if a>b else 0 if a<b else .5
            change = bet(0)-bet(6)
            margin = panel[t,i]-panel[t,j]
            d = change*(1 if margin>0 else -1 if margin<0 else 0)
            repair += max(d,0)
            harm += max(-d,0)
            weighted += change*margin
        np.testing.assert_allclose([repair/435,harm/435,weighted/435],
            [gain[k],damage[k],fresh['gross'][k]-old['gross'][k]],atol=1e-13)


def main():
    counterexamples()
    panel, vintage, dates = fetch_panel()
    ix = np.arange(dates.index('196601'),len(panel))
    assert len(ix)==720 and dates[ix[-1]]=='202512'
    r = panel[ix]
    real = orders(r)
    i,j = np.triu_indices(30,1)
    margin = abs(r[:,i]-r[:,j])
    score = {a:signals(panel, np.arange(ix[0]-1,len(panel)), a) for a in AGES}
    picks = {a:orders(s[1:]) for a,s in score.items()}
    good = {a:credit(p, real) for a,p in picks.items()}
    corr = {a:rank_ic(s[1:],r) for a,s in score.items()}
    books = {a:targets(s) for a,s in score.items()}
    books['equal'] = np.ones_like(books[0])/30
    pay = {a:invested(w,panel[ix-1],r) for a,w in books.items()}
    base,old = pay[0],pay[6]
    delta = good[0]-good[6]
    d = delta.mean(1)
    gain,loss = np.maximum(delta,0),np.maximum(-delta,0)
    audit(panel,ix,score,gain.mean(1),loss.mean(1),base,old)
    for a in AGES:
        np.testing.assert_allclose(((good[0]-good[a])*margin).mean(1),
                                   base['gross']-pay[a]['gross'],atol=1e-13)
    out = dict(vintage=vintage, source=URL, months=len(ix), pairs=len(i), draws=DRAWS,
               seed=SEED, numpy=np.__version__, scipy=scipy.__version__,
               outcomeTies=int((real==0).sum()), scoreTies={a:int((p==0).sum()) for a,p in picks.items()})
    periods = {}
    for name,sl in (('full',slice(None)),('early',slice(0,360)),('late',slice(360,720))):
        idx = bootstrap(len(d[sl]),24)
        def est(x):
            return estimate(x[sl],idx)
        def mean(x):
            return float(x[sl].mean())
        def economics(p):
            return dict(gross=mean(p['gross']),turn=mean(p['turn']),
                        net={b:mean(costs(p,b)) for b in RATES})
        rows = {}
        for age in AGES:
            diff = good[0]-good[age]
            up,down = np.maximum(diff,0),np.maximum(-diff,0)
            p = pay[age]
            rows[age] = dict(credit=est(good[age].mean(1)),ic=est(corr[age]),
                changes=mean(picks[age]!=picks[0]),repairs=mean(up),damage=mean(down),
                creditGap=est(diff.mean(1)),won=mean(up*margin),lost=mean(down*margin),
                netGap={b:est(costs(base,b)-costs(p,b)) for b in RATES},**economics(p))
            for b in RATES:
                row = rows[age]
                np.testing.assert_allclose(row['netGap'][b][0],row['won']-row['lost']
                    -(mean(base['turn'])-row['turn'])*b/10000,atol=1e-13)
        periods[name] = dict(months=len(d[sl]),ages=rows,equal=economics(pay['equal']),
            equalGap={b:est(costs(base,b)-costs(pay['equal'],b)) for b in RATES},
            driftReturn=mean(base['hold']),
            driftGap={b:est(costs(base,b)-base['hold']) for b in RATES})
    out['periods'] = periods
    out['blocks'] = {length:estimate(d,bootstrap(len(d),length)) for length in (12,24,36)}
    peak = int(np.argmax(abs(d)))
    out['withoutPeak'] = dict(removed=dates[ix[peak]],gap=float(np.delete(d,peak).mean()))
    out['dropLast60'] = estimate(d[:-60],bootstrap(660,24))
    # Fixed, nonoverlapping ten-year windows starting at the sample origin.
    out['leaveTenYearsOut'] = {f'{1966+k//12}-{1975+k//12}':
                 float(np.delete(d,slice(k,k+120)).mean()) for k in range(0,720,120)}
    # Also omit each calendar decade, including partial first and last decades.
    decades = np.array([int(dates[t][:3])*10 for t in ix])
    out['leaveDecadeOut'] = {str(y):float(d[decades!=y].mean()) for y in np.unique(decades)}
    rng = np.random.default_rng(SEED)
    placebo = []
    for _ in range(399):
        permuted = rng.permuted(r,axis=1)
        sham = orders(permuted)
        placebo.append((credit(picks[0],sham)-credit(picks[6],sham)).mean())
    out['shuffle'] = dict(draws=len(placebo),mean=float(np.mean(placebo)),
                          range95=np.percentile(placebo,[2.5,97.5]).tolist())
    out['checks'] = ['All formation windows and 720 paired books independently rebuilt at ages 0 and 6',
        'Pair-margin identity verified for each month and age', 'Tie, drift, full replacement and timing fixtures passed']
    out['utc'] = dt.datetime.now(dt.timezone.utc).isoformat()
    Path('panel.json').write_text(json.dumps(out,allow_nan=False,indent=2)+'\n')
    print('French vintage',vintage,'paired estimate, interval',out['blocks'][24])
    print('Independent checks passed. Wrote aggregate results to panel.json')


if __name__ == '__main__':
    main()
