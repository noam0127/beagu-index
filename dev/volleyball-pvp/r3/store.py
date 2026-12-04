"""Local R3 reference only; not a deployed service."""
import hashlib
import secrets
import sqlite3
import time
from contextlib import contextmanager

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions(actor TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, invite_digest TEXT UNIQUE NOT NULL, status TEXT NOT NULL CHECK(status IN ('waiting','paired','ready','cancelled','expired')), expires INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS members(room TEXT NOT NULL REFERENCES rooms(id), actor TEXT NOT NULL REFERENCES sessions(actor), role TEXT NOT NULL CHECK(role IN ('host','guest')), ready INTEGER NOT NULL DEFAULT 0 CHECK(ready IN (0,1)), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), PRIMARY KEY(room,role), UNIQUE(room,actor));
CREATE UNIQUE INDEX IF NOT EXISTS one_active_room ON members(actor) WHERE active=1;
"""

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

class Denied(Exception):
    pass

class Store:
    def __init__(self,path,now=lambda:int(time.time())):
        self.path,self.now=path,now
        with self.tx() as db:
            for stmt in SCHEMA.strip().split(';'):
                if stmt.strip(): db.execute(stmt)

    @contextmanager
    def tx(self):
        db=sqlite3.connect(self.path,timeout=5,isolation_level=None)
        db.row_factory=sqlite3.Row
        try:
            db.execute('PRAGMA foreign_keys=ON')
            db.execute('BEGIN IMMEDIATE')
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()

    def session(self):
        token=secrets.token_hex(32)
        with self.tx() as db:
            db.execute('INSERT INTO sessions VALUES(?,?,?)',(secrets.token_hex(24),digest(token),self.now()+1800))
        return token

    def actor(self,db,token,now):
        if not isinstance(token,str) or len(token)!=64: raise Denied('invalid_session')
        row=db.execute('SELECT actor FROM sessions WHERE digest=? AND expires>?',(digest(token),now)).fetchone()
        if not row: raise Denied('invalid_session')
        return row[0]

    def expire(self,db,now):
        db.execute("UPDATE rooms SET status='expired',revision=revision+1 WHERE status IN ('waiting','paired','ready') AND expires<=?",(now,))
        db.execute("UPDATE members SET active=0 WHERE active=1 AND room IN (SELECT id FROM rooms WHERE status IN ('expired','cancelled'))")

    def view(self,db,room,actor):
        r=db.execute('SELECT * FROM rooms WHERE id=?',(room,)).fetchone()
        m=db.execute('SELECT role,ready,actor FROM members WHERE room=?',(room,)).fetchall()
        role=next((x['role'] for x in m if x['actor']==actor),None)
        if not r or not role: raise Denied('room_unavailable')
        flags={x['role']:bool(x['ready']) for x in m}
        return dict(roomId=room,role=role,status=r['status'],revision=r['revision'],target=25,mode='friend',expiresAt=r['expires']*1000,hostReady=flags.get('host',False),guestReady=flags.get('guest',False))

    def request(self,token,action,room=None,invite=None,value=None):
        with self.tx() as db:
            now=self.now(); actor=self.actor(db,token,now); self.expire(db,now)
            active=db.execute('SELECT room FROM members WHERE actor=? AND active=1',(actor,)).fetchone()
            if action=='resume': return self.view(db,active[0],actor) if active else None
            if action=='create':
                if active: raise Denied('already_in_room')
                room=secrets.token_hex(24); invite=secrets.token_hex(24)
                db.execute("INSERT INTO rooms(id,invite_digest,status,expires) VALUES(?,?,'waiting',?)",(room,digest(invite),now+600))
                db.execute("INSERT INTO members(room,actor,role) VALUES(?,?,'host')",(room,actor))
                return dict(self.view(db,room,actor),invite=invite)
            if action=='join':
                if not isinstance(invite,str) or len(invite)!=48: raise Denied('invite_unavailable')
                r=db.execute('SELECT id,status FROM rooms WHERE invite_digest=?',(digest(invite),)).fetchone()
                if not r: raise Denied('invite_unavailable')
                room=r['id']
                member=db.execute('SELECT role FROM members WHERE room=? AND actor=?',(room,actor)).fetchone()
                if member and member['role']=='host': raise Denied('self_invite')
                if member and member['role']=='guest' and r['status'] in ('paired','ready'): return self.view(db,room,actor)
                if r['status']!='waiting': raise Denied('invite_unavailable')
                if active: raise Denied('already_in_room')
                db.execute("INSERT INTO members(room,actor,role) VALUES(?,?,'guest')",(room,actor))
                db.execute("UPDATE rooms SET status='paired',revision=revision+1 WHERE id=?",(room,))
                return self.view(db,room,actor)
            v=self.view(db,room,actor)
            if action=='status': return v
            if action=='ready' and v['status'] in ('paired','ready') and type(value) is bool:
                if v['hostReady' if v['role']=='host' else 'guestReady']==value: return v
                db.execute('UPDATE members SET ready=? WHERE room=? AND actor=?',(int(value),room,actor))
                count=db.execute('SELECT count(*) FROM members WHERE room=? AND ready=1',(room,)).fetchone()[0]
                db.execute('UPDATE rooms SET status=?,revision=revision+1 WHERE id=?',('ready' if count==2 else 'paired',room))
            elif action=='cancel' and v['status'] in ('waiting','paired','ready'):
                db.execute("UPDATE rooms SET status='cancelled',revision=revision+1 WHERE id=?",(room,))
                db.execute('UPDATE members SET active=0 WHERE room=?',(room,))
            elif action=='cancel' and v['status']=='cancelled': return v
            else: raise Denied('invalid_transition')
            return self.view(db,room,actor)
