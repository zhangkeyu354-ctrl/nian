"""Private reference-only one-shot read of minimal public behavior; never copies a third-party table into the repo or deliverable.
The temporary normalized numeric input is for loopback verification; only source digests and counts leave this machine.
"""
from pathlib import Path
import json,hashlib,collections,re,subprocess,os
import sys
if len(sys.argv)!=4 or sys.argv[1]!='--owner-local':raise SystemExit('用法：python scripts/prepare-pkm-fan-private.py --owner-local 本人有权使用的同人原目录 仓外私存目录')
repo=Path.cwd().resolve(); own=Path(sys.argv[2]).resolve();outdir=Path(sys.argv[3]).resolve()
if own==repo or outdir==repo or repo in own.parents or repo in outdir.parents:raise SystemExit('输入与输出都应在仓库之外')
expected={'data/megas.json': '78ab534833a0d27d8747a4014b06399f429dae0bf822eabc2745da5b2fd37e82', 'data/pokemart.json': 'd64f986239a444337ce2ffdce2beaa1dfbd7c7fae7679634291e34713e884115', 'data/cards.json': 'a2b353d8529b7f0e8a15f08a9fb74ff9a06fff115040b3615b367f7f189ba08f', 'test/mega_catalog.test.js': '69b201e2f1fa988b991ceaf75930a97ab3d6e89ab9177e39c95d99ca1d8ea1f1', 'test/pokemart.test.js': '4c45d8d0295032f4aa510e5679933ac0f3c584073363bcd91bf64559f6d28b22', 'js/engine.js': 'ed282c7bcd36ac12b1e0e95e8499ab9c791000ac3f78acffad353968d57cf3e7', 'js/pokemart.js': '19ad4dfb818013a93b0ec16799feb253ce7bcf6251ef069a2a011b494cbf0027'}
files=['data/megas.json','data/pokemart.json','data/cards.json','test/mega_catalog.test.js','test/pokemart.test.js','js/engine.js','js/pokemart.js'];src={k:(own/k).read_bytes() for k in files}
if any(hashlib.sha256(v).hexdigest()!=expected[k] for k,v in src.items()):raise SystemExit('输入不是已核过的作者提交 17670cb7，拒绝套用牌值')
rev='17670cb7d2fc04e8862f9e9930e9d7a3c297441f'
cols=['red','blue','black','pink','yellow'];effects={'free':'stone','copy':'tm','discard_buy':'spray','copy_free':'candy','double':'potion','colorless_master':'dex'}
raw={k:json.loads(src[k]) for k in files[:3]};mega=raw[files[0]];shop=raw[files[1]];ordinary=raw[files[2]]
assert [len(mega),len(shop),len(ordinary)]==[15,30,100]
current=json.loads(subprocess.check_output(['node','--import','tsx','--input-type=module','-e','import {PKM_KOREAN_CARDS} from "./packages/splendor-pokemon/src/index.ts";console.log(JSON.stringify(PKM_KOREAN_CARDS))'],cwd=repo))
def cc(a):return {c:int(a.get('cost',{}).get(c,0)) for c in cols}
def floor(a):return {1:'stage1',2:'stage2',3:'stage3','rare':'rare','legendary':'legend'}[a['stage']]
def match0(c,k):
 return c['name']==k['name'] and floor(k)==c['tier'] and k['points']==c['vp'] and k['cost']==cc(c) and k['bonus']==dict(color=c['bonus'],amount=c['bonusCount']) and int(k['requiresMaster'])==c['cost'].get('purple',0)
match={};dupes=[]
for c in ordinary:
 ks=[k for k in current if match0(c,k)]
 if len(ks)==1:match[c['id']]=ks[0]['id']
 elif len(ks)>1:dupes.append([c['id'],[k['id'] for k in ks]])
out=[];map0={r['id']:r for r in ordinary}; tests=src[files[3]].decode();cases={}
rx=r"^\s*(mg_\d+):\s*\[\s*'([^']+)'\s*,\s*(\d+)\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*(\d+)\s*,\s*'([a-z]+)'\s*,\s*(\d+)\s*,\s*\{([^}]+)\}\s*\]"
for m in re.finditer(rx,tests,re.M): 
 i,parent,dex,form,stone,pts,co,amt,cost=m.groups()
 cases[i]=(parent,int(dex),form.replace(' ',''),int(pts),co,int(amt),{z:int(v) for z,v in re.findall(r'(\w+)\s*:\s*(\d+)',cost)})
assert len(cases)==15,(len(cases),'断言未解析')
alts={'蒂安希':('lg-dia',719,'pkm-146-1'),'捷拉奥拉':('lg-zer',807,'pkm-144-1')}
for e in mega:
 f=e['id'].replace('_','-');aid,b,dex,form,points,col,amt,fee=e['id'],e['baseId'],e['dex'],e['name'][2:].replace(' ',''),e['vp'],e['bonus'],e['bonusCount'],{c:v for c,v in cc(e).items() if v}
 if e['cost'].get('purple'):fee['purple']=e['cost']['purple']
 assert cases[aid]==(b,dex,form,points,col,amt,fee),(aid,cases[aid],(b,dex,form,points,col,amt,fee),'公开测试与数字表不相符')
 parent=map0[b];pid=match.get(b)
 if not pid:
  assert parent['name'] in alts,(b,parent['name']);pid='fan-'+alts[parent['name']][0]
 out.append(dict(id='fan-'+f,artId=f,kind='mega',name=e['name'],points=points,cost=cc(e),masterCost=e['cost'].get('purple',0),bonus=dict(color=col,amount=amt),dex=dex,plus=int(aid[-2:])>10,parent=pid))
for e in shop:
 i=e['id'].split('_')[-1];effect=effects[e['effect']];assert (e.get('cost',{}).get('purple',0)==0)
 x=dict(id='fan-sh-'+i,artId='shop-'+effect,kind='shop',name=e['name'],points=e['vp'],cost=cc(e),masterCost=e['cost'].get('purple',0),bonus=dict(color=e['bonus'] if e['bonus'] in cols else 'red',amount=0 if effect=='dex' else e['bonusCount']),dex=0,tier=int(e['tier'][-1]),effect=effect)
 if effect=='spray':x['sacrifice']=[e['effectParam']['discardColor']]*e['effectParam']['discardCount']
 out.append(x)
for n,(art,dex,old) in alts.items():
 e=next(c for c in ordinary if c['name']==n); assert e['tier']=='legend' and e['cost']['purple']==1
 out.append(dict(id='fan-'+art,artId=art,kind='alternate',name=n,points=e['vp'],cost=cc(e),masterCost=e['cost'].get('purple',0),bonus=dict(color=e['bonus'],amount=e['bonusCount']),dex=dex,replaces=old))
assert len({o['id'] for o in out})==47
f=src['js/pokemart.js'].decode()
web_match=False
if f:
 m=re.search(r'(?:^|=)\s*(\[\s*\{.*\}\s*\])\s*;?\s*$',f,re.S)
 if m:
  try:web_match=json.loads(m.group(1))==shop
  except ValueError:pass
audit={'version':rev,'author_numeric_source_digests':{k:hashlib.sha256(v).hexdigest() for k,v in src.items() if v},'mega_assertion_matches':len(cases),'digital_shop_entries':len(shop),'shop_effect_counts':dict(collections.Counter(e['effect'] for e in out if e['kind']=='shop')),'server_browser_shop_table_identical':web_match,'korean_card_fact_matches':len(match),'mega_plus_swaps_checked':len(alts),'scope':'数字作者锁定版本，非实体印刷/独立逐卡双证。未收录未用的8张特殊候选。','public_rights':'CHECK_REQUIRED'}
entries=json.dumps(out,ensure_ascii=False,separators=(',',':')).encode()
catalog=dict(revision=hashlib.sha256(entries).hexdigest(),basis='Ethan 数字规则 17670cb7，本机对照，不是实体官方或公开授权。',mode='private-checked',entries=out)
private=outdir;private.mkdir(exist_ok=True,parents=True,mode=0o700);dest=private/'catalog.json';dest.write_text(json.dumps(catalog,ensure_ascii=False));os.chmod(dest,0o600)
(outdir/'numeric-source-result.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2))
print(json.dumps(audit,ensure_ascii=False,indent=2));print('tmp runtime sha',catalog['revision'])

