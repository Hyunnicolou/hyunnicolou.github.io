"""Recalculate paired effects and uncertainty from the published score counts.

Python 3.10+, NumPy 1.26+.
    python3 -B replay_generations.py generation-counts.json
    python3 -B replay_generations.py generation-counts.json --json
This tool does not train models or require network access.
"""
import argparse
import json
from pathlib import Path
import numpy as np

ROOTS=(11003,11213,12409,13001,14011,15013,16001,17011,18013,19001,20011,21013)
POLICIES=('reset','fixed','succession')
TRIALS=20000
RNG=913057
MARGIN=.5
DECISION=('g4_vs_fixed','g4_vs_reset','g4_vs_g1','trend_vs_fixed','trend_vs_reset','trend')
SUITES=('MathVista','ChartQA','DocVQA','AI2D','MMBench','TruthfulQA','MMStar','ScienceQA_IMG')
FAMILIES=('bar gaps','line changes','missing angle','object counts','set regions','scatter threshold','table sums','path weights')
def name(s,g,a):
    if g==1 and a=='succession':a='fixed'
    return f'{s}-g{g}-{a}'
def labels(gens):
    return list(dict.fromkeys(name(s,g,a)for s in ROOTS for g in gens for a in POLICIES))
def columns(gens):
    names=labels(gens)
    return np.asarray([[[names.index(name(s,g,a))for a in POLICIES]for g in gens]for s in ROOTS])
def require(ok,why):
    if not ok:raise ValueError(why)
def unpack(section,gens,suites,n,extras=()):
    """Only score frequencies survive. Ordering inside a stratum is irrelevant."""
    keys=labels(gens)+list(extras)
    require(section['columns']==keys,'Column order or shared G1 changed')
    require(list(section['profiles'])==list(suites),'Unexpected strata or order')
    blocks=[]
    for k in suites:
        b=section['profiles'][k]
        f=np.array([a[0]for a in b],dtype=float)
        v=np.asarray([a[1:]for a in b],dtype=np.float64)
        require(len(b)>0 and np.all(f>0) and np.all(f==np.floor(f)) and f.sum()==n,'Invalid item counts')
        require(v.shape==(len(b),len(keys)) and np.isfinite(v).all() and np.all((v>=0)&(v<=1)),'Invalid scores')
        require(k=='DocVQA' or np.all(v==np.rint(v)),'Unexpected partial credit')
        blocks.append(np.repeat(v,f.astype(int),axis=0))
    arr=np.stack(blocks).transpose(2,0,1)
    return arr[columns(gens)],{k:arr[keys.index(k)]for k in extras}
def sample(x,draws,seed):
    """x has dimensions root, generation, policy, stratum, item.

    Resample whole trajectories, then questions within each stratum. The same
    item multiplicities apply to every seed, teacher policy and checkpoint.
    """
    s,g,a,b,n=x.shape
    rng=np.random.default_rng(seed)
    y=np.empty((draws,g,a),dtype=np.float64)
    flat=np.ascontiguousarray(x.reshape(s*g*a,b*n).T)
    for start in range(0,draws,128):
        count=min(draws-start,128)
        roots=rng.multinomial(s,np.full(s,1/s),size=count)
        items=rng.multinomial(n,np.full(n,1/n),size=(count,b))
        means=(items.reshape(count,b*n)@flat).reshape(count,s,g,a)
        y[start:start+count]=np.einsum('is,isga->iga',roots,means)*(100./(s*b*n))
    return y
def measures(p):
    """p is in percentage points with arbitrary leading batch axes."""
    r,f,h=[p[...,i]for i in range(3)]
    out={'g4_vs_fixed':(h-f)[...,-1],'g4_vs_reset':(h-r)[...,-1],
         'g4_vs_g1':h[...,-1]-h[...,0],'fixed_vs_reset':(f-r)[...,-1],
         'reset_change':r[...,-1]-r[...,0],'fixed_change':f[...,-1]-f[...,0],
         'change_vs_reset':(h-r)[...,-1]-(h-r)[...,0],
         'change_vs_fixed':(h-f)[...,-1]-(h-f)[...,0]}
    if p.shape[-2]==4:
        w=np.array([-.3,-.1,.1,.3])
        for k,data in [('trend',h),('trend_vs_fixed',h-f),('trend_vs_reset',h-r),
                       ('fixed_trend',f),('reset_trend',r)]:
            out[k]=(data-data[...,:1])@w
        # After G2 the inherited teacher has already switched roles once.
        # These secondary contrasts cannot change the six primary decisions.
        for k,data in [('post_switch',h),('post_switch_vs_fixed',h-f),('post_switch_vs_reset',h-r)]:
            out[k]=data[...,3]-data[...,1]
        for i in range(1,4):
            out[f'gain_{i}_{i+1}']=h[...,i]-h[...,i-1]
        for i in range(4):
            out[f'g{i+1}_vs_reset']=(h-r)[...,i]
            out[f'g{i+1}_vs_fixed']=(h-f)[...,i]
    return out
def rounded(x):
    return round(float(x),9)+0.
def vector(xs):
    return [rounded(x)for x in xs]
def summary(mu,dist,seed_deltas):
    lo,hi=np.percentile(dist,[2.5,97.5],method='linear')
    pos=int((seed_deltas>1e-9).sum())
    neg=int((seed_deltas< -1e-9).sum())
    return dict(pp=rounded(mu),low=rounded(lo),high=rounded(hi),
                wins=pos,ties=int(len(seed_deltas)-pos-neg),losses=neg)
def decision(results):
    advantage=all(results[k]['low']>0 for k in DECISION)
    material=advantage and all(results[k]['low']>MARGIN for k in DECISION[:3])
    return dict(criteria=list(DECISION),threshold_pp=MARGIN,progressive=advantage,material=material)
def trajectories(x):
    out={}
    for i,k in enumerate(POLICIES):
        steps=np.diff(x[:,:,i].mean(axis=(-1,-2)),axis=1)
        out[k]=dict(strict_growth=int((steps>1e-12).all(1).sum()),
                    strict_decline=int((steps< -1e-12).all(1).sum()),
                    nondecreasing=int((steps>= -1e-12).all(1).sum()),
                    flat=int((np.abs(steps)<=1e-12).all(1).sum()),
                    step_gains=[int(k) for k in (steps>1e-12).sum(0)])
    return out
def summarize(x,seed=RNG,draws=TRIALS,reference=None):
    # The unit is the training root. Each stratum has identical weight.
    per_root=x.mean(axis=(-1,-2))*100
    agg=per_root.mean(axis=0)
    observed=measures(agg)
    each=measures(per_root)
    matrix=x
    if reference is not None:
        require(reference.shape==x.shape[-2:],'Invalid reference shape')
        matrix=np.concatenate([x,np.broadcast_to(reference,x[:,:,:1].shape)],axis=2)
    draws_pct=sample(matrix,draws,seed)
    dist=measures(draws_pct[:,:,:3])
    estimates={k:summary(v,dist[k],each[k])for k,v in observed.items()}
    result=dict(scores_pct=[vector(row)for row in agg],contrasts=estimates)
    if reference is not None:
        # A fixed reference averaged over two first passes, never two more seeds.
        diff=per_root-reference.mean()*100
        rel=draws_pct[:,:,:3]-draws_pct[:,:,3:]
        result['vs_base']=[[summary(diff[:,g,a].mean(),rel[:,g,a],diff[:,g,a])
                            for a in range(3)]for g in range(x.shape[1])]
    return result
def movement(x):
    """Counts are over distinct questions, plus a second count over paired cells."""
    def check(diff):
        up=diff>1e-12
        down=diff< -1e-12
        anyup=up.any(0)
        anydown=down.any(0)
        return dict(questions=int(anyup.size),unchanged=int((~anyup & ~anydown).sum()),
                    both_signs=int((anyup & anydown).sum()),better_only=int((anyup & ~anydown).sum()),
                    worse_only=int((~anyup & anydown).sum()),improved_cells=int(up.sum()),
                    hurt_cells=int(down.sum()),all_cells=int(diff.size))
    last=x[:,-1,2]
    return {k:check(last-v)for k,v in [('g4_vs_fixed',x[:,-1,1]),('g4_vs_reset',x[:,-1,0]),('g4_vs_g1',x[:,0,2])]}
def influence(x):
    y=x.mean(axis=(-1,-2))*100
    z=x.mean(axis=(0,4)).transpose(2,0,1)*100
    out={}
    for k in DECISION:
        def limits(mat):
            vals=measures((mat.sum(axis=0)-mat)/(len(mat)-1))[k]
            return vector([vals.min(),vals.max()])
        out[k]=dict(omit_one_root=limits(y),omit_one_suite=limits(z),
                    first_six=rounded(measures(y[:6].mean(axis=0))[k]),
                    last_six=rounded(measures(y[6:].mean(axis=0))[k]))
    return out
def repeat_names():
    return [k+'-repeat' for k in labels([4])]+['base-a','base-b','base-a-repeat','base-b-repeat']
def matched_histories(roots,x,y,draws,start=RNG+2):
    # Eligibility depends on all policies. This is a sensitivity analysis,
    # not an alternative rule for accepting or rejecting the original claim.
    require(roots==[s for s in ROOTS if s in roots],'Unknown, repeated or unsorted complete root')
    keep=[i for i,s in enumerate(ROOTS) if s in roots]
    out=dict(roots=roots,seed=start,pair_seed=start+1,anchor=None,paired=None)
    if len(keep)<2:return out
    for name,table,seed,keys in [('anchor',x,start,DECISION),('paired',y,start+1,DECISION[:3])]:
        vals=summarize(table[keep],seed=seed,draws=draws)
        out[name]={k:vals['contrasts'][k] for k in keys}
    return out
def evaluate_table(data,draws=TRIALS):
    require(data['schema']=='rsi-succession-counts-v1' and tuple(data['roots'])==ROOTS,'Unexpected study')
    x,extra=unpack(data['anchor'],[1,2,3,4],SUITES,128,repeat_names())
    require(np.array_equal(x[:,0,1],x[:,0,2]),'G1 must be shared')
    r=summarize(x,draws=draws,reference=(extra['base-a']+extra['base-b'])/2)
    r['paths']=trajectories(x)
    r['decision']=decision(r['contrasts'])
    r['movement']=movement(x)
    r['influence']=influence(x)
    r['per_suite']={suite:[vector(row)for row in x[:,:,:,j,:].mean(axis=(0,3))*100]for j,suite in enumerate(SUITES)}
    r['per_root']={str(s):[vector(row)for row in a.mean(axis=(-1,-2))*100]for s,a in zip(ROOTS,x)}
    repeat=np.stack([extra[k+'-repeat']for k in labels([4])]).reshape(len(ROOTS),3,8,128)
    paired=repeat-x[:,-1]
    rerun=x.copy()
    rerun[:,-1]=repeat
    replicated=measures(rerun.mean(axis=(0,3,4))*100)
    r['stability']=dict(repeat_scores_pct=vector(100*repeat.mean(axis=(0,2,3))),
        repeat_endpoint={k:rounded(replicated[k])for k in DECISION[:3]},
        base_scores_pct={k:rounded(v.mean()*100)for k,v in extra.items()if k.startswith('base-')},
        base_disagreement=int(np.count_nonzero(extra['base-a']!=extra['base-b'])),
        base_changed=[int(np.count_nonzero(extra[k]!=extra[k+'-repeat']))for k in ['base-a','base-b']],
        changed=int(np.count_nonzero(paired)),comparisons=int(paired.size),
        changed_questions=int(np.any(paired!=0,axis=(0,1)).sum()),
        max_abs_rescore_pp=rounded(np.max(np.abs(paired.mean(axis=(2,3))))*100))
    forms=[]
    same_round=[]
    for g in range(1,5):
        gens=sorted({1,g,4})
        raw=data['forms'][str(g)]
        p,_=unpack(raw,gens,FAMILIES,16)
        forms.append(p[:,[0,-1]])
        now=p[:,gens.index(g)]
        same_round.append(dict(scores_pct=vector(now.mean(axis=(0,2,3))*100),
            gaps_pp=vector((now[:,2,None]-now[:,:2]).mean(axis=(0,2,3))*100),
            per_root=[vector(row)for row in now.mean(axis=(2,3))*100]))
    y=np.concatenate(forms,axis=3)
    near=summarize(y,seed=RNG+1,draws=draws)
    near['movement']=movement(y)
    near['same_round']=same_round
    near['per_family']={label:[vector(row)for row in y[:,:,:,j::8,:].mean(axis=(0,3,4))*100]
                        for j,label in enumerate(FAMILIES)}
    near['per_root']={str(s):[vector(row)for row in a.mean(axis=(-1,-2))*100]for s,a in zip(ROOTS,y)}
    results=dict(roots=list(ROOTS),policies=list(POLICIES),bootstrap=dict(draws=draws,seed=RNG,pair_seed=RNG+1),
                 anchor=r,paired=near)
    if 'complete_roots' in data:
        results['complete']=matched_histories(data['complete_roots'],x,y,draws)
    if 'screened_roots' in data:
        selected=data['screened_roots']
        require('complete' in results and set(selected)<=set(data['complete_roots']),
                'Screen-matched histories must also have complete fits')
        results['screened']=matched_histories(selected,x,y,draws,RNG+4)
    return results
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('counts',type=Path)
    p.add_argument('--json',action='store_true')
    a=p.parse_args()
    result=evaluate_table(json.loads(a.counts.read_text(encoding='utf-8')))
    if a.json:
        print(json.dumps(result,allow_nan=False,indent=2))
    else:
        for label in ['anchor','paired']:
            table=result[label]
            print(label)
            print('Generation   Reset   Fixed   Succession')
            for g,vals in zip(([1,2,3,4]if label=='anchor'else [1,4]),table['scores_pct']):
                print(f'{g:>5}     '+''.join(f'{v:>8.3f}'for v in vals))
            for key,v in table['contrasts'].items():
                print(f"{key:22} {v['pp']:+.4f} [{v['low']:+.4f},{v['high']:+.4f}]  W/T/L {v['wins']}/{v['ties']}/{v['losses']}")
        print('Meets progression criterion:',result['anchor']['decision']['progressive'])
        print('Meets practical criterion:',result['anchor']['decision']['material'])
        for part,label in [('complete','Five updates'),('screened','Five updates and 96 puzzles screened')]:
            check=result.get(part)
            if not check:continue
            print(label+' in all rounds. Descriptive only. Seeds:', *check['roots'])
            for target in ['anchor','paired']:
                print(target)
                for key,entry in (check[target] or {}).items():
                    print(f"{key:22} {entry['pp']:+.4f} [{entry['low']:+.4f},{entry['high']:+.4f}]")
if __name__=='__main__':main()
