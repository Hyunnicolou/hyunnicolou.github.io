"""Descriptive sensitivity checks on the original synthetic blocks. See stress.md."""
from agent import (np, json, gc, Path, dt, torch, transformers, MODELS, trials,
                   AutoTokenizer, AutoModelForCausalLM, forward, messages, DRAWS, SEED)

EXTRA = {
    "HuggingFaceTB/SmolLM2-1.7B-Instruct":"31b70e2e869a7173562077fd711b654946d38674",
    "Qwen/Qwen3-4B-Instruct-2507":"cdbee75f17c01a7cc42f958dc650907174af0554",
}


def interval(x):
    index = np.random.default_rng(SEED).integers(0,96,(DRAWS,96))
    v = x.reshape(96,8).mean(1)
    return [float(v.mean()),*np.percentile(v[index].mean(1),[2.5,97.5]).tolist()]


def score(data,choices,valid):
    n = len(data)
    y = np.array([int(row['answer']=='B') for row in data])
    initial = np.array([int(row['initial']=='B') for row in data])
    d = np.array(choices)
    assert d.shape==(768,5) and np.isin(d,[0,1]).all()
    old,fresh,a,b,x = d.T
    own = np.where(old==0,a,b)
    u = np.array(valid)
    observed = np.where(old==0,u[:,2],u[:,3])
    gap = (x==y).astype(int)-(own==y).astype(int)
    fair = ((a==y).astype(float)+(b==y))/2
    mask_over_fair = (x==y)-fair
    own_over_fair = (own==y)-fair
    assert np.array_equal(mask_over_fair-own_over_fair,gap)
    # All four deterministic maps from stored A/B to the next A/B.
    maps = dict(copy=int(((a==0)&(b==1)).sum()),oppose=int(((a==1)&(b==0)).sum()),
                constantA=int(((a==0)&(b==0)).sum()),constantB=int(((a==1)&(b==1)).sum()))
    assert sum(maps.values())==n
    return dict(n=n,firstCorrect=int((old==initial).sum()),fresh=int((fresh==y).sum()),
        recorded=int((own==y).sum()),mask=int((x==y).sum()),repair=int((gap>0).sum()),
        damage=int((gap<0).sum()),maskA=int((x==0).sum()),recordedA=int((own==0).sum()),
        firstA=int((old==0).sum()),maps=maps,validTop=dict(first=int(u[:,0].sum()),
        fresh=int(u[:,1].sum()),mask=int(u[:,4].sum()),recorded=int(observed.sum())),
        gap=interval(gap),fairExpectedCorrect=float(sum(fair)),
        maskMinusFair=interval(mask_over_fair),ownMinusFair=interval(own_over_fair))


def from_trace(data,rows):
    margins = np.array([r['margins'][:5] for r in rows])
    calls = np.array([[int(s=='B') for s in r['choices'][:5]] for r in rows])
    valid = np.array([[int(s) for s in r['valid'][:5]] for r in rows])
    assert np.array_equal(margins<0,calls)
    a = score(data,calls,valid)
    b = score(data,(margins<=0).astype(int),valid)
    return dict(original=a,tieToB=b,marginTiesByColumn=(margins==0).sum(0).tolist())


def collect(model,tok,marker,data,batch):
    def encode(s):
        return tuple(tok.encode(s,add_special_tokens=False))
    symbols = [encode(c) for c in 'AB'+marker]
    assert len(set(symbols))==3 and all(len(s)==1 for s in symbols)
    ids = tuple(s[0] for s in symbols)
    def prompt(row,mode,c=None):
        chat = messages(row,mode,c,0)
        chat[0]['content'] = chat[0]['content'].replace('choice of X','choice of '+marker)
        if c=='X':
            assert chat[2]['content']=='X'
            chat[2]['content'] = marker
        return encode(tok.apply_chat_template(chat,tokenize=False,add_generation_prompt=True))
    table = []
    for r in data:
        histories = [prompt(r,'history',c) for c in 'ABX']
        assert len(set(map(len,histories)))==1
        assert [v for v in zip(*histories) if len(set(v))>1]==[ids]
        table.append([prompt(r,'first'),prompt(r,'fresh'),*histories])
    seqs = list(dict.fromkeys(s for row in table for s in row))
    raw = forward(model,seqs,ids,batch)
    decisions = [[raw[s][0] for s in row] for row in table]
    valid = [[raw[s][1] for s in row] for row in table]
    result = score(data,decisions,valid)
    result['lengths'] = [sorted(set(map(len,column))) for column in zip(*table)]
    result['ties'] = sum(v[2]==0 for v in raw.values())
    return result


def measure(name,rev,dtype,markers,data,batch):
    tok = AutoTokenizer.from_pretrained(name,revision=rev,trust_remote_code=False)
    net = AutoModelForCausalLM.from_pretrained(name,revision=rev,use_safetensors=True,
           dtype=dtype,attn_implementation='sdpa',trust_remote_code=False).to('cuda').eval()
    out = {}
    for mark in markers:
        out[mark] = collect(net,tok,mark,data,batch)
        print(name,dtype,mark,out[mark]['gap'],flush=True)
    del net,tok
    gc.collect()
    torch.cuda.empty_cache()
    return out


def main():
    assert torch.cuda.is_available()
    torch.manual_seed(SEED)
    torch.use_deterministic_algorithms(True,warn_only=True)
    torch.set_float32_matmul_precision('highest')
    data = trials()
    traces = json.loads(Path('trace.json').read_text())['models']
    primary = json.loads(Path('agent.json').read_text())['models']
    out = dict(utcStart=dt.datetime.now(dt.timezone.utc).isoformat(),
               torch=torch.__version__,transformers=transformers.__version__,
               gpu=torch.cuda.get_device_name(0),seed=SEED,draws=DRAWS,models={})
    def save():
        out['utcEnd'] = dt.datetime.now(dt.timezone.utc).isoformat()
        Path('stress.json').write_text(json.dumps(out,allow_nan=False,indent=2)+'\n')
    for k,(name,rev) in enumerate(MODELS.items()):
        item = from_trace(data,traces[name])
        item['revision'] = rev
        observed = primary[k]['0']['all']
        assert item['original']['gap']==observed['gap']
        assert item['original']['repair']==observed['repaired']
        assert item['original']['damage']==observed['harmed']
        out['models'][name] = item
        save()
        item['notation'] = measure(name,rev,torch.float16,'NZ',data,32)
        save()
        item['float32'] = measure(name,rev,torch.float32,'X',data,16)['X']
        save()
    for name,rev in EXTRA.items():
        out['models'][name] = dict(revision=rev,
            original=measure(name,rev,torch.float16,'X',data,20)['X'])
        save()


if __name__=='__main__':
    main()
