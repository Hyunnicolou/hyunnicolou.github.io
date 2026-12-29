"""Exploratory eight-turn test. Each question rotates through every position."""
from agent import (AutoTokenizer, AutoModelForCausalLM, forward, trials, MODELS,
                   SEED, DRAWS, LETTERS, dt, json, np, torch, Path, transformers)
from cases import request, SYSTEM
import random
from itertools import product, combinations

SETS, T, MIRRORS = 32,8,2
N = SETS*T*MIRRORS


def circles():
    rng = random.Random(290127)
    used = {tuple(sorted(r[k])) for r in trials() for k in ('prior','current')}
    pool = [v for v in combinations(range(10,100),2) if v not in used]
    numbers = rng.sample(pool,SETS*T)
    schedules = [v for v in product((0,1),repeat=T)
                 if v[0]==0 and sum(v[j]!=v[j-1] for j in range(T))==4]
    for g in range(SETS):
        goal = ('smaller','larger')[g%2]
        signs = rng.choice(schedules)
        for start,mirror in product(range(T),range(MIRRORS)):
            order = [(start+j)%T for j in range(T)]
            counts = [numbers[T*g+k][::(-1 if signs[k]^mirror else 1)] for k in order]
            answers = [int((a>b)==(goal=='smaller')) for a,b in counts]
            for (a,b),letter in zip(counts,answers):
                assert (a,b)[letter]==(min(a,b) if goal=='smaller' else max(a,b))
            yield [request(a,b,goal) for a,b in counts],answers


def paired(v,index):
    assert v.shape==(N,)
    means = v.reshape(SETS,-1).mean(1)
    return [float(means.mean()),*np.percentile(means[index].mean(1),[2.5,97.5]).tolist()]


def report(ok,top,truth,last):
    index = np.random.default_rng(SEED).integers(0,SETS,(DRAWS,SETS))
    out = dict()
    assert np.array_equal(ok['fresh'].sum(0),np.repeat(ok['fresh'][:,0].sum(),T))
    assert np.array_equal(ok['own'][:,0],ok['fresh'][:,0])
    assert np.array_equal(ok['mask'][:,0],ok['fresh'][:,0])
    for mode,correct in ok.items():
        alive = np.ones(N,bool)
        rows = []
        for j in range(T):
            hit = correct[:,j]
            row = dict(current=paired(hit,index),correct=int(hit.sum()),topAB=int(top[mode][:,j].sum()),
                       atRisk=int(alive.sum()))
            if j>0:
                old = correct[:,j-1]
                switched = truth[:,j]!=truth[:,j-1]
                assert switched.sum()==N//2
                row.update(prevWrong=int((~old).sum()),recovered=int((hit&~old).sum()),
                           prevRight=int(old.sum()),regressed=int((~hit&old).sum()),
                           reversedRight=int((hit&switched).sum()),stableRight=int((hit&~switched).sum()))
            alive &= hit
            row['perfect'] = int(alive.sum())
            row['survival'] = paired(alive,index)
            rows.append(row)
        out[mode] = dict(rounds=rows,finalMinusFirst=paired(correct[:,-1].astype(int)-correct[:,0],index))
    def diff(new,old):
        z = new.astype(int)-old.astype(int)
        return dict(gap=paired(z,index),repair=int((z==1).sum()),damage=int((z==-1).sum()))
    out['maskMinusOwn'] = [diff(ok['mask'][:,j],ok['own'][:,j]) for j in range(T)]
    out['freshMinusOwn'] = [diff(ok['fresh'][:,j],ok['own'][:,j]) for j in range(T)]
    out['lastOnlyMinusOwn'] = diff(last,ok['own'][:,-1])
    return out


def main():
    assert torch.cuda.is_available()
    torch.manual_seed(SEED)
    torch.use_deterministic_algorithms(True,warn_only=True)
    utc = dt.datetime.now(dt.timezone.utc).isoformat()
    name,rev = next(iter(MODELS.items()))
    tok = AutoTokenizer.from_pretrained(name,revision=rev,trust_remote_code=False)
    model = AutoModelForCausalLM.from_pretrained(name,revision=rev,trust_remote_code=False,
               use_safetensors=True,dtype=torch.float16,attn_implementation='sdpa').to('cuda').eval()
    items = list(circles())
    assert len(items)==N
    text,truth = zip(*items)
    truth = np.array(truth)
    def encode(s):
        return tuple(tok.encode(s,add_special_tokens=False))
    symbols = tuple(encode(c) for c in LETTERS)
    assert all(len(s)==1 for s in symbols)
    ids = tuple(s[0] for s in symbols)
    def chat(questions,picks):
        messages = [dict(role='system',content=SYSTEM)]
        for k,pick in enumerate(picks):
            messages.extend([dict(role='user',content=questions[k]),dict(role='assistant',content=pick)])
        messages.append(dict(role='user',content=questions[-1]))
        return encode(tok.apply_chat_template(messages,add_generation_prompt=True,tokenize=False))
    cache = {}
    def run(seqs):
        todo = list(dict.fromkeys(s for s in seqs if s not in cache))
        if todo:
            cache.update(forward(model,todo,ids,20))
        return [cache[s] for s in seqs]
    # Every slot has an identical multiset of requests, including the mapping.
    for j in range(T):
        assert sorted((q[j],y[j]) for q,y in items)==sorted((q[0],y[0]) for q,y in items)
    picks = [[] for _ in range(N)]
    modes = ('fresh','own','mask')
    correct = {m:np.zeros((N,T),bool) for m in modes}
    top = {m:np.zeros((N,T),bool) for m in modes}
    lengths = []
    for j in range(T):
        own = [chat(q[:j+1],p) for q,p in zip(text,picks)]
        neutral = [chat(q[:j+1],['X']*j) for q in text]
        fresh = [chat([q[j]],[]) for q in text]
        for a,b in zip(own,neutral):
            altered = [(u,v) for u,v in zip(a,b) if u!=v]
            assert len(a)==len(b)<model.config.max_position_embeddings
            assert len(altered)==j and all(u in ids[:2] and v==ids[2] for u,v in altered)
        lengths.append(sorted(set(map(len,own))))
        if j==T-1:
            last = [chat(q,p[:-1]+['X']) for q,p in zip(text,picks)]
            assert all(len(a)==len(b) and sum(i!=k for i,k in zip(a,b))==1 for a,b in zip(own,last))
            last_hit = np.array([v[0] for v in run(last)])==truth[:,j]
        for mode,seqs in zip(modes,(fresh,own,neutral)):
            vals = run(seqs)
            correct[mode][:,j] = np.array([v[0] for v in vals])==truth[:,j]
            top[mode][:,j] = [v[1] for v in vals]
            if mode=='own':
                for p,v in zip(picks,vals):
                    p.append(LETTERS[v[0]])
        print('Finished turn',j+1,flush=True)
    result = report(correct,top,truth,last_hit)
    result.update(model=name,revision=rev,sets=SETS,paths=N,steps=T,lengths=lengths,
                  torch=torch.__version__,transformers=transformers.__version__,gpu=torch.cuda.get_device_name(0),
                  batch=20,seed=SEED,draws=DRAWS,utcStart=utc,utcEnd=dt.datetime.now(dt.timezone.utc).isoformat())
    Path('paths.json').write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')
    print('Completed balanced rotations and paired resampling.')


if __name__=='__main__':
    main()
