import json, urllib.request, urllib.error
BASE="https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/"
ORIGIN="https://baeguindex.com"
n=0
def req(name, method, status, body=None, origin=ORIGIN, token=None, extra=None):
    global n
    h={}
    if origin is not None:h["Origin"]=origin
    if body is not None:h["Content-Type"]="application/json"
    if token is not None:h["Authorization"]="Bearer "+token
    if extra:h.update(extra)
    r=urllib.request.Request(BASE+name,method=method,headers=h,data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(r, timeout=12) as x:s=x.status;hdr=x.headers;raw=x.read(10000)
    except urllib.error.HTTPError as x:s=x.code;hdr=x.headers;raw=x.read(10000)
    assert s==status,(name,method,status,s,raw[:200])
    n+=1
    print("PASS",name,method,s)
    return hdr,json.loads(raw) if raw else None
routing="beagu-link-routing-v1";inflow="beagu-link-inflow-v1"
h,d=req(routing,"GET",200,origin=None)
assert set(d)=={"schema","mode","surveyUrl","routes"} and d["schema"]==1 and d["mode"]=="survey-open" and d["routes"]["home"]=="home" and d["routes"]["game"]=="game"
assert h.get("Cache-Control")=="no-store"
for name in (routing,inflow):
    h,_=req(name,"OPTIONS",204,extra={"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"authorization,apikey,content-type"})
    assert h.get("Access-Control-Allow-Origin")==ORIGIN
    h,_=req(name,"OPTIONS",403,origin="https://evil.invalid")
    assert h.get("Access-Control-Allow-Origin")!="https://evil.invalid"
    body={"action":"admin_read"} if name==routing else {"action":"admin_read","period":"90d"}
    req(name,"POST",403,body=body)
    req(name,"POST",403,body=body,token="invalid.jwt.signature")
    req(name,"POST",403,body=body,origin="https://evil.invalid")
    req(name,"PUT",405)
req(routing,"POST",403,body={"action":"admin_save","expectedRevision":1,"config":{}})
req(inflow,"POST",400,body={"action":"click","event":"not-a-uuid","source":"d001","route":"survey","destination":"survey"})
req(inflow,"POST",413,body={"action":"click","padding":"x"*600})
req(inflow,"GET",405)
req("beagu-release-manager-v1","POST",401,body={"action":"status"})
print("PASS",n,"hosted read-only HTTP checks; no accepted synthetic clicks, no writes")
print("LIMITATION: positive production AAL2 admin session not exercised; signed isolated fixture covers allow/deny")
