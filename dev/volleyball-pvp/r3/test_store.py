from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
import sqlite3
from store import Store, Denied, digest

def attempt(f):
    try: return f()
    except Denied as e: return str(e)

def main():
    n=0
    def check(condition):
        nonlocal n
        assert condition
        n+=1
    with TemporaryDirectory() as tmp:
        path=Path(tmp)/'test.sqlite'; clock=[1000]
        s=Store(path,lambda:clock[0]); a,b,c,d=[s.session() for _ in range(4)]
        r=s.request(a,'create'); rid=r['roomId']; inv=r['invite']
        reopened=Store(path,lambda:clock[0]); check(reopened.request(a,'resume')['roomId']==rid)
        with sqlite3.connect(path) as db:
            check(db.execute('SELECT digest FROM sessions WHERE digest=?',(digest(a),)).fetchone() is not None)
            check(db.execute('SELECT invite_digest FROM rooms').fetchone()[0]==digest(inv))
            check(a.encode() not in path.read_bytes() and inv.encode() not in path.read_bytes())
        check(attempt(lambda:s.request('0'*64,'resume'))=='invalid_session')
        with ThreadPoolExecutor(2) as pool:
            results=list(pool.map(lambda t:attempt(lambda:Store(path,lambda:clock[0]).request(t,'join',invite=inv)),[b,c]))
        check(sum(isinstance(x,dict) for x in results)==1); check('invite_unavailable' in results)
        winner=b if isinstance(results[0],dict) else c; loser=c if winner==b else b
        check(reopened.request(winner,'resume')['role']=='guest')
        check(reopened.request(winner,'join',invite=inv)['roomId']==rid)
        check(attempt(lambda:s.request(loser,'status',room=rid))=='room_unavailable')
        check(attempt(lambda:s.request(loser,'ready',room=rid,value=True))=='room_unavailable')
        r2=s.request(d,'create')
        check(attempt(lambda:s.request(winner,'join',invite=r2['invite']))=='already_in_room')
        check(s.request(loser,'join',invite=r2['invite'])['roomId']==r2['roomId'])
        with ThreadPoolExecutor(2) as pool:
            list(pool.map(lambda t:Store(path,lambda:clock[0]).request(t,'ready',room=rid,value=True),[a,winner]))
        ready=s.request(a,'status',room=rid); check(ready['status']=='ready' and ready['revision']==4)
        check(s.request(a,'ready',room=rid,value=True)['revision']==4)
        check(reopened.request(winner,'resume')['target']==25)
        check(s.request(a,'cancel',room=rid)['status']=='cancelled')
        check(s.request(winner,'resume') is None)
        check(s.request(a,'cancel',room=rid)['revision']==5)
        new=s.request(a,'create');clock[0]+=600
        check(s.request(a,'resume') is None)
        check(s.request(a,'status',room=new['roomId'])['status']=='expired')
        clock[0]+=1200
        check(attempt(lambda:s.request(a,'resume'))=='invalid_session')
    print(f'PASS {n} R3 persistence/session/concurrency assertions')

if __name__=='__main__': main()
