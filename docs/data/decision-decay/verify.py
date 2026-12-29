"""Consistency checks for the eight public summaries. No packages or network needed."""
import argparse
import json
import math
from pathlib import Path

FILES = ['agent','channels','panel','paths','stress','exposure','margins','prior']


def close(x,y):
    if not math.isclose(x,y,rel_tol=1e-9,abs_tol=1e-12):
        raise AssertionError((x,y))


def validate(s):
    assert all(k in s for k in FILES)
    a,c,p,h,z,e,m,r = [s[k] for k in FILES]
    for law in c['worlds'].values():
        for t,row in enumerate(law):
            edge = .684*2**(-t/4)
            assert row['age']==t
            close(row['edge'],edge)
            close(row['edge'],math.prod(row['means']))
            close(sum(row['reset']),2*edge+.684)
            close(max(row['reset']),.684)
    close(c['dependent']['edge'],.76)
    close(c['survival'][50],.98**50)
    assert len(a['models'])==2 and len(z['models'])==4
    for model in a['models']:
        summary=z['models'][model['model']]
        assert summary['revision']==model['revision']
        for t in ['0','4']:
            g=model[t]
            assert g['all']['n']==768
            for part in ('all','stable','reversed'):
                x=g[part]
                n=x['n']
                before=x['scores']['recorded']['correct']
                after=x['scores']['mask']['correct']
                assert after-before==x['repaired']-x['harmed']
                assert x['repaired']+x['harmed']==x['changed']
                assert x['repaired']<=n-before and x['harmed']<=before
                close(x['gap'][0],(after-before)/n)
                for v in x['scores'].values():
                    close(v['correct']/n,v['accuracy'][0])
                    assert 0<=v['validTop']<=n
            for field in ('repaired','harmed','n','changed'):
                assert g['all'][field]==g['stable'][field]+g['reversed'][field]
            close(g['reversedMinusStable'][0],g['reversed']['gap'][0]-g['stable']['gap'][0])
        close(summary['original']['gap'][0],model['0']['all']['gap'][0])
    for model in z['models'].values():
        for v in [model['original'],*model.get('notation',{}).values(),
                  *[model[k] for k in ('tieToB','float32') if k in model]]:
            assert sum(v['maps'].values())==v['n']==768
            assert v['mask']-v['recorded']==v['repair']-v['damage']
            close(v['gap'][0],(v['mask']-v['recorded'])/v['n'])
            close(v['gap'][0],v['maskMinusFair'][0]-v['ownMinusFair'][0])
    assert h['paths']==h['sets']*16
    for policy in ('own','mask','fresh'):
        prior=h['paths']
        last=None
        for row in h[policy]['rounds']:
            close(row['current'][0],row['correct']/h['paths'])
            close(row['survival'][0],row['perfect']/h['paths'])
            assert row['atRisk']==prior and row['perfect']<=min(prior,row['correct'])
            if last is not None:
                assert last==row['prevRight']
                assert row['correct']==last+row['recovered']-row['regressed']
            prior,last=row['perfect'],row['correct']
    assert len(set(x['correct'] for x in h['fresh']['rounds']))==1
    assert p['vintage']==e['vintage'] and p['months']==720 and p['pairs']==435
    for period,block in p['periods'].items():
        u=m[period]
        n=block['months']*435
        assert u['repair']+u['damage']+u['unchangedCredit']==n
        new=block['ages']['0']
        six=block['ages']['6']
        close((u['repair']+u['damage']+u['changedButTied'])/n,six['changes'])
        close(u['repair']/n,six['repairs'])
        close(u['damage']/n,six['damage'])
        close(u['flat']+u['covariance'],u['weighted'])
        close(u['weighted'],six['netGap']['0'][0])
        for age,row in block['ages'].items():
            close(new['credit'][0]-row['credit'][0],row['creditGap'][0])
            close(row['repairs']-row['damage'],row['creditGap'][0])
            close(row['won']-row['lost'],new['gross']-row['gross'])
            for rate in ('0','10','50'):
                close(row['gross']-float(rate)*row['turn']/10000,row['net'][rate])
                close(row['netGap'][rate][0],new['net'][rate]-row['net'][rate])
                close(block['driftGap'][rate][0],new['net'][rate]-block['driftReturn'])
                close(block['equalGap'][rate][0],new['net'][rate]-block['equal']['net'][rate])
        for field in ('mean','five','six'):
            def pick(k):
                d=e['periods'][period][k][field]
                return d if field=='mean' else d['alpha'][0]
            close(pick('freshMinusSix'),pick('freshMinusEqual')-pick('sixMinusEqual'))
            if field=='mean':
                close(pick('freshMinusSix'),u['weighted'])
                close(pick('freshMinusDrift'),block['driftGap']['0'][0])
    close(r['firstDraw']['2']['feedback']['gain'],r['firstDraw']['2']['feedback']['repair']-
          r['firstDraw']['2']['feedback']['damage'])
    assert r['matchedPrograms']==72 and r['differentFirstReads']==17
    print('Eight summaries agree. These checks verify arithmetic, not independent replication.')
    print('Mask minus recorded, percentage points:',[round(x['0']['all']['gap'][0]*100,3) for x in a['models']])
    print('Fresh minus six-month ordering, percentage points:',round(p['blocks']['24'][0]*100,3))


if __name__=='__main__':
    if not __debug__:
        raise RuntimeError('Run Python with assertions enabled.')
    parser=argparse.ArgumentParser()
    parser.add_argument('source',nargs='?',default='.',help='Directory of summaries or the combined decay.json')
    where=Path(parser.parse_args().source)
    if where.is_file():
        validate(json.loads(where.read_text()))
    else:
        validate({k:json.loads((where/(k+'.json')).read_text()) for k in FILES})
