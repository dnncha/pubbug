import argparse
import collections
import hashlib
import json
import math
from pathlib import Path
import re
import statistics
import urllib.request

SOURCE = "https://v24.proteinatlas.org/ENSG00000172482-AGXT/cancer/liver+cancer"
MIRROR = "https://www.proteinatlas.org/ENSG00000172482-AGXT/cancer/liver+cancer"
PAPER = "https://pmc-oa-opendata.s3.amazonaws.com/PMC12939873.1/PMC12939873.1.pdf"
CODE = "https://raw.githubusercontent.com/TechnoKirb/GeorgetownResearch/f1f65912f027d3878c6f5d537473fb41904fc763/10_4_25_updated_coxmodelingwithfullpanelstage1version1withauc.py"
HASH = "84b847f93a9d2f522d50011fc16846641273dfb2a06bf2873ff2e50b35a009f0"
def digest(b):
    return hashlib.sha256(b).hexdigest()
def load(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"Research-replication/1.0"}),timeout=45) as response:
        return response.read()
def parse(text,order="fields"):
    rows=[]
    identifiers=set()
    keys=[]
    for tr in re.findall(r'<tr\b[^>]*>.*?</tr>',text,re.S):
        cells=re.findall(r'<td[^>]*>(.*?)</td>',tr,re.S)
        if len(cells)<2 or not cells[0].startswith('TCGA-'):continue
        ident=cells[0][:12]
        assert ident not in identifiers
        identifiers.add(ident)
        keys.append(ident)
        m=re.fullmatch(r'(\d+) years?, (female|male), .*?stage:(.*?), (alive|dead), (\d+) days?',cells[1].strip())
        assert m is not None
        age,sex,stage,status,t=m.groups()
        if not stage.startswith('Stage '):
            assert stage=="'--"
            stage="unknown"
        rows.append((stage,int(age),int(sex=='male'),int(t),int(status=='dead')))
    assert len(rows)==362
    if order=="id":return [item for _,item in sorted(zip(keys,rows))]
    if order=="source":return rows
    return sorted(rows)
def summary(rows):
    out=[]
    for year in [1,2,3,5]:
        at_risk=[r for r in rows if r[3]>365.25*year]
        events=sum(r[4] for r in rows if r[3]<=365.25*year)
        male=sum(r[2] for r in rows)
        out.append([year,len(rows),len(at_risk),events,len(rows)-len(at_risk)-events,statistics.median(r[1] for r in at_risk),male,len(rows)-male])
    assert out==[[1,169,132,17,20,59,119,50],[2,169,69,31,69,59,119,50],[3,169,52,32,85,58.5,119,50],[5,169,23,39,107,58,119,50]]
    return out
def cox(rows,horizon=None):
    obs=[(age-60,male,t if horizon is None else min(t,horizon),event if horizon is None or t<=horizon else 0) for stage,age,male,t,event in rows]
    event_times=sorted({t for a,m,t,e in obs if e})
    groups=[([i for i,(a,m,t,e) in enumerate(obs) if t>=u],[i for i,(a,m,t,e) in enumerate(obs) if t==u and e]) for u in event_times]
    beta=gamma=0.0
    for step in range(40):
        weights=[math.exp(beta*a+gamma*m) for a,m,t,e in obs]
        moments=[(w,w*a,w*m,w*a*a,w*a*m,w*m*m) for w,(a,m,t,e) in zip(weights,obs)]
        def totals(index):
            return tuple(map(math.fsum,zip(*(moments[i] for i in index))))
        s1=s2=i11=i12=i22=0.0
        for risk,fail in groups:
            allterms=totals(risk)
            tied=totals(fail)
            s1+=sum(obs[i][0] for i in fail)
            s2+=sum(obs[i][1] for i in fail)
            for k in range(len(fail)):
                z,a,m,aa,am,mm=(x-k/len(fail)*y for x,y in zip(allterms,tied))
                s1-=a/z
                s2-=m/z
                i11+=aa/z-(a/z)**2
                i12+=am/z-a*m/z**2
                i22+=mm/z-(m/z)**2
        det=i11*i22-i12**2
        assert det>0
        da,dm=(i22*s1-i12*s2)/det,(i11*s2-i12*s1)/det
        beta+=da
        gamma+=dm
        if max(abs(da),abs(dm))<1e-12:break
    else: raise ArithmeticError('No convergence')
    def term(b,se):
        return dict(HR=math.exp(b),lower=math.exp(b-1.95996398454*se),upper=math.exp(b+1.95996398454*se),p=math.erfc(abs(b/se)/math.sqrt(2)))
    return dict(n=len(obs),events=sum(r[3] for r in obs),age=term(beta,math.sqrt(i22/det)),male=term(gamma,math.sqrt(i11/det)))
def selection_checks(rows):
    results={}
    for day in [None,365]:
        fits=[cox(rows[:i]+rows[i+1:],day)['age'] for i in range(len(rows))]
        results[str(day or "full")]={k:[min(j[k] for j in fits),max(j[k] for j in fits)] for k in ["p","HR"]}
    return results
def day365_rank_check(rows):
    known_dead=[a for s,a,m,t,e in rows if e and t<=365]
    known_alive=[a for s,a,m,t,e in rows if t>365]
    missing=sorted(a for s,a,m,t,e in rows if not e and t<=365)
    assert (len(known_dead),len(known_alive),len(missing))==(17,132,20)
    def score(cases,controls):
        return sum((x>y)+.5*(x==y) for x in cases for y in controls)/(len(cases)*len(controls))
    bounds=[]
    for k in range(len(missing)+1):
        for ordered in [missing,list(reversed(missing))]:
            bounds.append(score(known_dead+ordered[:k],known_alive+ordered[k:]))
    return dict(observed_only=score(known_dead,known_alive),unobserved=len(missing),all_completions=[min(bounds),max(bounds)])
def verify(rows):
    fingerprint=digest(json.dumps(rows,separators=(',',':')).encode())
    assert fingerprint==HASH,('Clinical fields differ from original snapshot',fingerprint)
    stage=[r for r in rows if r[0]=='Stage I']
    known=[r for r in rows if r[0]!='unknown']
    results={'clinical_sha256':fingerprint,'Table 1':summary(stage),'counts':dict(collections.Counter(r[0] for r in rows))}
    for label,group in [('known stage',known),('stage I',stage),('all stages including missing',rows)]:
        for period in (None,365,364):
            results[label+' / '+str(period or 'full')]=cox(group,period)
    base=results['known stage / full']
    actual=[round(base[term][key],3) for term in ('age','male') for key in ('HR','p')]
    assert actual==[1.010,.207,.837,.368],actual
    assert results['stage I / full']['age']['p']<.01 and results['stage I / 365']['age']['p']<.01
    assert results['stage I / full']['male']['p']>.05 and results['stage I / 365']['male']['p']>.05
    z=statistics.NormalDist().inv_cdf(1-.3685/2)
    minimum=4*(z/abs(math.log(.8365)))**2
    assert minimum>62
    results['binary_sex_bound']={'unrounded_minimum':minimum,'minimum_deaths':math.ceil(minimum),'maximum_stage_I_deaths_from_Table_1':39+23}
    results['unadjusted_age_rank_check']=day365_rank_check(stage)
    results['leave_one_patient_out']=selection_checks(stage)
    return results
if __name__=='__main__':
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    p=argparse.ArgumentParser()
    p.add_argument('--html',type=Path)
    p.add_argument('--check-primary',action='store_true')
    args=p.parse_args()
    if args.check_primary:
        assert digest(load(PAPER))=='f5de43351bebba9f437fe0446027d66de0941f76e3a7a9420d5ee7c0f22e7cbc'
        assert digest(load(CODE))=='0578e46f58bdabe49f1f784a8c5bde265eb5867829732de929a9d83326b73c57'
    if args.html:
        raw=args.html.read_bytes()
    else:
        try:raw=load(SOURCE)
        except OSError:raw=load(MIRROR)
    print(json.dumps(verify(parse(raw.decode())),indent=2))
