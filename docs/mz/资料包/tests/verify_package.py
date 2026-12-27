"""Standalone data+reference-mechanics check. Not the production engine."""
from pathlib import Path
import json,csv,random,itertools
from collections import Counter
P=Path(__file__).resolve().parents[1]
editions={}
for edition in ('base','pop','incognito'):
 d=json.loads((P/'data'/f'{edition}.json').read_text());cards=d['cards']; editions[edition]=cards
 assert len(cards)==d['count']==110
 assert len({c['id'] for c in cards})==len({c['concept_zh'] for c in cards})==110
 assert len({c['art_path'] for c in cards})==110
 assert all(c['origin']=='original_replacement' and c['art_status']=='待绘制' for c in cards)
 assert all(c['direction'] in ['left','right','any'] and c['back_color'] in ['black','white'] for c in cards)
 counts=Counter((c['back_color'],c['direction']) for c in cards)
 assert {f'{k[0]}_{k[1]}':v for k,v in counts.items()}==d['proposed_back_counts']
 assert Counter(c['back_color'] for c in cards)=={'black':55,'white':55}
 assert sum(c['direction']=='any' for c in cards)==(0 if edition=='base' else 30)
 assert d['official_any_count']==(0 if edition=='base' else (30 if edition=='pop' else None))
 assert all(bool(c['accepted_zh'])==(edition!='incognito') for c in cards)
 a=[t for c in cards for t in c['accepted_zh']]
 assert len(a)==len(set(a))
 with (P/'data'/f'{edition}.csv').open(encoding='utf-8-sig',newline='') as f: rows=list(csv.DictReader(f))
 assert len(rows)==110 and [r['id'] for r in rows]==[c['id'] for c in cards]
 print(edition,'110 entries; back counts',sorted(counts.items()))
assert len({c['id'] for v in editions.values() for c in v})==330
assert len({c['concept_zh'] for e in ('base','pop') for c in editions[e]})==220
assert len({term for e in ('base','pop') for c in editions[e] for term in c['accepted_zh']})==sum(len(c['accepted_zh']) for e in ('base','pop') for c in editions[e])
print('Data: 330 unique IDs, 220 distinct physical-object concepts for mix, no alias collisions.')

def pool(edition,color,any_on):
 ids=('base','pop') if edition=='mixed' else (edition,)
 return [c for e in ids for c in editions[e] if (color=='all' or c['back_color']==color) and (any_on or c['direction']!='any')]
def targets(card,s,n):
 return [(s-1)%n] if card['direction']=='left' else ([(s+1)%n] if card['direction']=='right' else [i for i in range(n) if i!=s])
class Demo:
 def __init__(self,cards,n,h,seed):
  self.rng=random.Random(seed); self.n=n;self.h=h; self.shop=list(cards);self.rng.shuffle(self.shop);self.all_ids={c['id'] for c in cards}
  assert len(cards)>=n*h+2*n+1
  self.held=[[self.shop.pop() for _ in range(h)] for i in range(n)]
  self.pen=[[] for i in range(n)];self.done=False;self.gift=self.shop.pop(); self.sender=0
  self.rec=self.rng.choice(targets(self.gift,0,n));self.check()
 def check(self):
  zones=self.shop+[c for h in self.held for c in h]+[c for p in self.pen for c in p]+([self.gift] if self.gift else [])
  assert len(zones)==len({c['id'] for c in zones})==len(self.all_ids)
  assert {c['id'] for c in zones}==self.all_ids and all(len(h)==self.h for h in self.held)
  assert self.done==any(len(p)==3 for p in self.pen)
  if not self.done:assert self.rec in targets(self.gift,self.sender,self.n) and self.rec!=self.sender
 def accept(self):
  assert not self.done; before=len(self.shop);old=self.held[self.rec][0]
  self.held[self.rec].append(self.gift);self.gift=self.held[self.rec].pop(0);assert self.gift==old
  self.sender=self.rec;self.rec=self.rng.choice(targets(self.gift,self.sender,self.n));assert before==len(self.shop);self.check()
 def reject(self,claim_correct):
  assert not self.done;before=len(self.shop);bad=self.rec if claim_correct else self.sender
  self.pen[bad].append(self.gift)
  self.gift=None
  if len(self.pen[bad])==3:self.done=True;assert len(self.shop)==before
  else:
   self.sender=bad;self.gift=self.shop.pop();self.rec=self.rng.choice(targets(self.gift,bad,self.n));assert len(self.shop)==before-1
  self.check();return bad
# Fixed cases: direction, free target, FIFO, either side penalty, stop before drawing.
for n in range(2,9):
 for s in range(n):
  assert targets({'direction':'left'},s,n)==[(s-1)%n]
  assert targets({'direction':'right'},s,n)==[(s+1)%n]
  assert len(targets({'direction':'any'},s,n))==n-1 and s not in targets({'direction':'any'},s,n)
m=Demo(pool('base','all',False),4,2,1)
for _ in range(10):m.accept()
before=m.sender;assert m.reject(False)==before
m=Demo(pool('base','all',False),2,2,2);before=m.rec;assert m.reject(True)==before
# Enumerate configurations, skip impossible capacity per disclosed policy; simulate.
rounds=actions=term=excluded=configs=0
for ed,col,n,h in itertools.product(('base','pop','incognito','mixed'),('all','black','white'),range(2,9),(1,2,3)):
 if n==2 and h!=2:continue
 modes=(False,) if ed=='base' else ((True,) if ed=='incognito' else (False,True))
 for any_on in modes:
  p=pool(ed,col,any_on)
  if len(p)<n*h+2*n+1:excluded+=1;continue
  configs+=1
  for seed in range(20):
   m=Demo(p,n,h,seed);rng=random.Random(seed+983)
   while not m.done:
    actions+=1
    if rng.random()<.55:m.accept()
    else:m.reject(rng.random()<.5)
   rounds+=1;term+=int(m.done)
   assert len(m.shop)>=0 and len(m.pen)>0
print(f'Reference model: {configs} configurations, {excluded} capacity-excluded, {rounds} completed rounds, {actions} operations, {term} valid terminals.')
print('PASS: package data/counts, direction, FIFO accept, correct/incorrect challenge, replenishment, terminal and conservation invariants.')
print('NOT TESTED: website code, browser, assets, actual physical deck identity mapping, manual semantic dispute UX; see acceptance list.')
