"""Private-seat MJAI inference for the optional, separately installed Mikiri runtime."""
import argparse,json,sys,time,hashlib
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--bindings',required=True);p.add_argument('--library',required=True);p.add_argument('--model3',required=True);p.add_argument('--model4',required=True);args=p.parse_args()
sys.path.insert(0,args.bindings)
from mikiri import MikiriLibrary
lib=MikiriLibrary(args.library);models={};sessions={}
expected={3:'a5e36dd77e476705a3f0f54f508a3d48d8472cf13945b261e148e90afb12ac24',4:'00c647edef44bccef45b5df36ee5f2181fc6070bd26253968461dcb3892bae04'}
for players in [3,4]:
 path=Path(getattr(args,'model'+str(players)))
 if hashlib.sha256(path.read_bytes()).hexdigest()!=expected[players]:raise RuntimeError('model digest mismatch')
 models[players]=lib.load_file(str(path))
print(json.dumps({'ready':True,'models':expected}),flush=True)
for line in sys.stdin:
 req={}
 try:
  req=json.loads(line);key=req['key'];players=req['players'];seat=req['seat'];events=req['events'];start=time.monotonic()
  if req.get('reset') or key not in sessions:
   if key in sessions:sessions.pop(key)[0].close()
   sessions[key]=(models[players].new_mjai_session(seat=seat,bot='A',east_only=True,top_k=64),0)
  session,offset=sessions[key]
  if len(events)<offset:raise ValueError('event prefix moved backwards')
  result=session.feed(events[offset:]) if len(events)>offset else {'acted':False,'reply':{'type':'none'},'top_k':[]}
  sessions[key]=(session,len(events))
  print(json.dumps({'id':req['id'],'ok':True,'actualInference':bool(result.get('frames_consumed')),'elapsedMs':(time.monotonic()-start)*1000,**result},allow_nan=False),flush=True)
  if len(sessions)>16:
   old=next(iter(sessions))
   if old!=key:sessions.pop(old)[0].close()
 except Exception as e:
  print(json.dumps({'id':req.get('id'),'ok':False,'error':str(e)}),flush=True)
for session,_ in sessions.values():session.close()
for model in models.values():model.close()
