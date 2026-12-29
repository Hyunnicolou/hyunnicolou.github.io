"""Post hoc accounting checks. Exact weighting and calendar interaction contrasts."""
from panel import (np, AGES, SEED, bootstrap, fetch_panel, invested, targets, credit,
                   orders, signals, estimate, Path, json, dt)


def main():
    series,vintage,dates = fetch_panel()
    ix = np.arange(dates.index('196601'),len(series))
    panel = json.loads(Path('panel.json').read_text())
    expo = json.loads(Path('exposure.json').read_text())
    assert vintage==panel['vintage']==expo['vintage']
    real = series[ix]
    i,j = np.triu_indices(30,1)
    margin = np.abs(real[:,i]-real[:,j])
    target = orders(real)
    history = np.arange(ix[0]-1,ix[-1]+1)
    s = {a:signals(series,history,a) for a in AGES}
    ok = {a:credit(orders(scores[1:]),target) for a,scores in s.items()}
    d = ok[0]-ok[6]
    gross = (d*margin).mean(1)
    p = invested(targets(s[0]),series[ix-1],real)
    q = invested(targets(s[6]),series[ix-1],real)
    np.testing.assert_allclose(p['gross']-q['gross'],gross,atol=1e-14)
    result = {}
    for key,sl in (('full',slice(None)),('early',slice(0,360)),('late',slice(360,720))):
        dm,m = d[sl],margin[sl]
        counts = [int((dm==z).sum()) for z in (-1,0,1)]
        assert sum(counts)==dm.size
        assert np.isin(dm,[-1,0,1]).all() # Score ties would require fractional accounting.
        weighted = float((dm*m).mean())
        flat = float(dm.mean()*m.mean())
        cov = float(((dm-dm.mean())*(m-m.mean())).mean())
        np.testing.assert_allclose([weighted]*3,[flat+cov,
            panel['periods'][key]['ages']['6']['netGap']['0'][0],
            expo['periods'][key]['freshMinusSix']['mean']],atol=1e-13)
        result[key] = dict(damage=counts[0],unchangedCredit=counts[1],repair=counts[2],
            changedButTied=int(((orders(s[0][1:])[sl]!=orders(s[6][1:])[sl])&(target[sl]==0)).sum()),
            meanMargin=float(m.mean()),meanWonSpread=float(m[dm==1].mean()),
            meanLostSpread=float(m[dm==-1].mean()),flat=flat,covariance=cov,weighted=weighted)
    first,last = bootstrap(360,24),bootstrap(360,24,SEED+1)
    def difference(v):
        a,b = v[:360],v[360:]
        diffs = b[last].mean(1)-a[first].mean(1)
        return [float(b.mean()-a.mean()),*np.percentile(diffs,[2.5,97.5]).tolist()]
    result['lateMinusEarly'] = dict(fresh=difference(ok[0].mean(1)),six=difference(ok[6].mean(1)),
            gap=difference(d.mean(1)),gross=difference(gross),drift=difference(p['gross']-p['hold']))
    result['adjacent'] = {f'{a}-{b}':estimate((ok[a]-ok[b]).mean(1),bootstrap(720,24))
                           for a,b in zip(AGES,AGES[1:])}
    result['utc'] = dt.datetime.now(dt.timezone.utc).isoformat()
    Path('margins.json').write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')
    print('All three measurements of paired gross differences agree.')


if __name__=='__main__':
    main()
