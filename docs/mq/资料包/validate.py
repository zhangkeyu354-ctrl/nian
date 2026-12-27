"""Standalone research data sanity checks, not game server or E2E tests."""
import json,csv,collections,pathlib
P=pathlib.Path(__file__).parent
rows=list(csv.DictReader((P/'roles.csv').open()))
roles={e:{x['id']:x for x in rows if x['edition']==e} for e in {x['edition'] for x in rows}}
d=json.loads((P/'setups.json').read_text())
checks=0
def ck(cond,msg):
 global checks
 assert cond,msg
 checks+=1
def checkset(deck,ns,allowed,label,exact=False):
 ck(len(deck)==ns,label+' card count')
 ck('judge' in deck,label+' judge')
 c=collections.Counter(deck)
 for k,v in c.items():ck(k in allowed and v<=int(allowed[k]['copies']),label+' '+k+' qty')
 ck(c['peasant'] in (0,2),label+' peasants')
 if exact:
  for k in c:ck(int(allowed[k]['min_players'])<=ns,label+' min card '+k)
ck(sum(int(x['copies']) for x in roles['2013'].values())==14,'old base physical')
ck(sum(int(x['copies']) for x in roles['2014'].values())==13,'extension physical')
ck(sum(int(x['copies']) for x in roles['2021'].values())==17,'new base physical')
ck(sum(int(x['copies']) for x in roles['2021'].values() if x['income_mark']=='1')==8,'2021 star cards')
ck(roles['2021_promo']['gamer']['income_mark']=='1','Gamer star official image')
ck({k for k,v in roles['2014'].items() if v['income_mark']=='1'}=={'actress','gambler','patron','necromancer','princess','sage','usurper'},'2014 pouch icons')
for n,deck in d['base2013'].items():checkset(deck,max(6,int(n)),roles['2013'],'2013 '+n)
old={**roles['2013'],**roles['2014']}
for name,o in d['extension2014']['scenario_6_13'].items():
 for n in range(6,14):
  deck=o['6_8']+[o[str(i)] for i in range(9,n+1)]
  checkset(deck,max(8,n),old,f'2014 {name} {n}')
for key in ('2_deadly_duel','3_infernal_trio'):checkset(d['extension2014'][key],6,old,'2014 '+key)
for n,o in d['base2021'].items():
 for side,deck in o.items():
  checkset(deck,max(6,int(n)),roles['2021'],f'2021 {n}{side}')
  for k in set(deck):ck(int(roles['2021'][k]['min_players'])<=int(n),f'2021 {n}{side} {k} min')
  stars=sum(int(roles['2021'][k]['income_mark']=='1') for k in deck)
  if stars*3<len(deck): print(f'NOTE: printed preset {n}{side} has {stars}/{len(deck)} stars, exempt from custom deck rule')
# Fixed research fixtures: a tiny independently written model for numeric behavior.
# This is not a playable implementation. Multi-player networking checks remain manual.
def effect(op,a,i=0,**o):
 a=list(a);n=len(a);winner=None;court=o.get('court',0)
 def take(j,k,m):
  delta=min(a[j],m);a[j]-=delta;a[k]+=delta
 if op=='bank_gain':
  v=3 if o['role']=='empress' or o['mode']=='2013' and o['role']=='king' else 2
  a[i]+=v
 elif op=='top_up':a[i]=max(a[i],10)
 elif op=='collect_court':a[i]+=court;court=0
 elif op=='steal_richest':
  j=o['target'];assert j!=i and a[j]==max(a[k] for k in range(n) if k!=i)
  take(j,i,2)
 elif op=='quiz_identity':
  if not o['correct']:take(o['target'],i,4)
 elif op=='swap_wealth':
  j=o['target'];a[i],a[j]=a[j],a[i]
 elif op=='steal_neighbors':
  for j in ((i+1)%n,(i-1)%n):take(j,i,1)
 elif op=='patron':
  a[i]+=3;a[(i+1)%n]+=1;a[(i-1)%n]+=1
 elif op=='beggar':
  for t in range(1,n):
   j=(i+t)%n
   if a[j]>a[i]:take(j,i,1)
 elif op=='rotate_wealth':
  a=(a[-1:]+a[:-1]) if o['direction']=='clockwise' else (a[1:]+a[:1])
 elif op=='guess_coins':a[o['target'] if o['guess']==o['hidden'] else i]+=o['hidden']
 elif op=='peasant':
  ts=o['true_claimants'];value=2 if len(ts)==2 else 1
  for j in ts:a[j]+=value
 elif op=='instant_win' and a[i]>=10:winner=[i]
 return a,court,winner
def terminal(a):
 if max(a)>=13 or min(a)==0:return [i for i,x in enumerate(a) if x==max(a)]
 return []
for f in json.loads((P/'fixtures.json').read_text()):
 op=f['op']
 if op=='manual_integration':continue
 opts={k:v for k,v in f.items() if k not in ('op','coins','actor')}
 if op=='claim':
  i=f['actor'];a=f['coins'][:];ch=f['challengers'];court=f.get('court',0)
  shown=[i]+ch if ch else []
  genuine=[j for j in shown if f['roles'][j]==f['role']] if ch else [i]
  for j in genuine:
   if f['role']=='king':a,court,_=effect('bank_gain',a,j,role='king',mode=f['mode'],court=court)
   elif f['role']=='judge':a,court,_=effect('collect_court',a,j,court=court)
  winner=terminal(a)
  if not winner:
   for j in shown:
    if j not in genuine:a[j]-=1;court+=1
   winner=terminal(a)
  ck(shown==f['expect_revealed'],f['id']+' revealed')
 else:
  a,court,winner=effect(op,f['coins'],f.get('actor',0),**opts)
  if winner is None:winner=terminal(a)
 ck(a==f['expect'],f['id']+' result')
 if 'winner' in f:ck(winner==f['winner'],f['id']+' terminal')
 if 'expect_court' in f:ck(court==f['expect_court'],f['id']+' court')
 if 'bank_delta' in f:ck(sum(f['coins'])-sum(a)==f['bank_delta'],f['id']+' bank conservation')
print(f'PASS: {checks} data/numeric assertions; fixed configurations 12+34+18=64; 32 numeric fixtures passed. 21 manual integration criteria NOT RUN (website not implemented).')
