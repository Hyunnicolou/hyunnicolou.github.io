"""Exploratory spanning regressions on paired differences. No source rows saved."""
from panel import (csv, io, re, urllib, zipfile, np, bootstrap, fetch_panel, invested,
                   targets, signals, DRAWS, SEED, dt, Path, json)

ROOT = 'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/'
FACTORS = 'F-F_Research_Data_5_Factors_2x3'
MOM = 'F-F_Momentum_Factor'


def load(code,fields,dates):
    with urllib.request.urlopen(ROOT+code+'_CSV.zip',timeout=80) as f:
        with zipfile.ZipFile(io.BytesIO(f.read())) as z:
            src, = [n for n in z.namelist() if n.lower().endswith('.csv')]
            lines = z.read(src).decode('latin-1').splitlines()
    vintage = re.search(r'(\d{6}) CRSP database','\n'.join(lines[:10]))
    start = next(i for i,line in enumerate(lines)
                 if [k.strip() for k in line.split(',')]==['']+fields)
    mapping = {}
    for row in csv.reader(lines[start+1:]):
        if not row or not row[0].strip():
            break
        month = row[0].strip()
        if not dates[0]<=month<=dates[-1]:
            continue
        assert month not in mapping and len(row)==1+len(fields)
        nums = np.array(row[1:],float)
        assert np.isfinite(nums).all() and not np.isin(nums,[-99.99,-999.]).any()
        mapping[month]=nums/100
    assert list(mapping)==dates
    return np.array(list(mapping.values())), (vintage[1] if vintage else 'not stated')


def fit(x,y,ix):
    # Recover all block estimates from the resampled monthly normal equations.
    assert np.linalg.matrix_rank(x)==x.shape[1]
    coef = np.linalg.lstsq(x,y,rcond=None)[0]
    w = np.stack([np.bincount(row,minlength=len(x)) for row in ix])
    def cross_prod(v):
        each = x[:,:,None]*v[:,None,:]
        return (w @ each.reshape(len(x),-1)).reshape(len(ix),x.shape[1],v.shape[1])
    runs = np.linalg.solve(cross_prod(x),cross_prod(y))
    for i in (0,len(ix)//2,-1):
        direct = np.linalg.lstsq(x[ix[i]],y[ix[i]],rcond=None)[0]
        np.testing.assert_allclose(direct,runs[i],atol=1e-10,rtol=1e-9)
    assert np.isfinite(runs).all()
    def interval(i,j):
        return [float(coef[i,j]),*np.percentile(runs[:,i,j],[2.5,97.5]).tolist()]
    return [dict(alpha=interval(0,j),loadings=coef[1:,j].tolist(),
                 mom=interval(-1,j) if x.shape[1]==7 else None,
                 r2=float(1-np.var(y[:,j]-x @ coef[:,j])/np.var(y[:,j]))) for j in range(y.shape[1])]


def main():
    p,vintage,dates = fetch_panel()
    ix = np.arange(dates.index('196601'),len(p))
    names = ['Mkt-RF','SMB','HML','RMW','CMA']
    ff,v1 = load(FACTORS,names+['RF'],dates[ix[0]:])
    mom,v2 = load(MOM,['Mom'],dates[ix[0]:])
    assert vintage==v1==v2 and len(ix)==720
    x = np.column_stack([np.ones(len(ix)),ff[:,:5],mom])
    where = np.arange(ix[0]-1,len(p))
    books = [targets(signals(p,where,a)) for a in (0,6)]+[np.full((721,30),1/30)]
    new,old,equal = [invested(w,p[ix-1],p[ix]) for w in books]
    a,b,c,h = new['gross'],old['gross'],equal['gross'],new['hold']
    # Both legs fully invested, so RF cancels. No expenses here.
    columns = ['freshMinusSix','freshMinusEqual','sixMinusEqual','freshMinusDrift']
    y = np.column_stack((a-b,a-c,b-c,a-h))
    out = dict(vintage=vintage,factors=names+['Mom'],seed=SEED,draws=DRAWS,periods={})
    for label,sl in (('full',slice(None)),('early',slice(0,360)),('late',slice(360,720))):
        idx = bootstrap(len(y[sl]),24)
        result = {key:dict(mean=float(y[sl,j].mean())) for j,key in enumerate(columns)}
        for k,model in ((6,'five'),(7,'six')):
            vals = fit(x[sl,:k],y[sl],idx)
            for key,item in zip(columns,vals):
                result[key][model] = item
            assert abs(vals[0]['alpha'][0]-vals[1]['alpha'][0]+vals[2]['alpha'][0])<1e-12
        out['periods'][label] = result
    out['utc'] = dt.datetime.now(dt.timezone.utc).isoformat()
    Path('exposure.json').write_text(json.dumps(out,allow_nan=False,indent=2)+'\n')
    print('Intercept checks against direct fits passed.')


if __name__=='__main__':
    main()
