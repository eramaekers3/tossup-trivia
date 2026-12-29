import json,uuid,base64,time,re
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
U={};ROW={};CTL={'drop':False,'down':False,'hits':0}
b64=lambda d:base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
def tok(uid):return f"{b64({'alg':'HS256','typ':'JWT'})}.{b64({'sub':uid,'exp':int(time.time())+3600,'role':'authenticated'})}.{base64.urlsafe_b64encode(b'x'*32).decode().rstrip('=')}"
def who(r):
    t=r.headers.get('authorization','').split(' ')[-1].split('.')
    try:return json.loads(base64.urlsafe_b64decode(t[1]+'=='))['sub']
    except Exception:return None
def h(route):
    r=route.request;u=urlparse(r.url);q=parse_qs(u.query);cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}
    J=lambda b,s=200:route.fulfill(status=s,headers=cors,content_type='application/json',body=json.dumps(b))
    if r.method=='OPTIONS':return route.fulfill(status=200,headers=cors)
    if CTL['down']:return route.abort()
    CTL['hits']+=1;b=json.loads(r.post_data) if r.post_data else {}
    if u.path=='/functions/v1/account':
        if b['do']=='create':
            if b['username'] in U:return J({'error':'taken'},409)
            U[b['username']]={'id':str(uuid.uuid4()),'p':b['password']};return J({'ok':True})
        s=json.loads(base64.urlsafe_b64decode(b['token'].split('.')[1]+'=='))['sub'];n=[k for k in U if U[k]['id']==s][0];del U[n];ROW.pop(s,None);return J({'ok':True})
    if u.path=='/auth/v1/token':
        x=U.get(b.get('email','').split('@')[0])
        if not x or x['p']!=b['password']:return J({'code':'invalid_credentials','msg':'Invalid login credentials'},400)
        return J({'access_token':tok(x['id']),'refresh_token':'r'+x['id'],'expires_in':3600,'token_type':'bearer','user':{'id':x['id'],'email':b['email'],'user_metadata':{}}})
    if u.path=='/auth/v1/user':
        x=[v for v in U.values() if v['id']==who(r)][0]
        if r.method=='PUT':x['p']=b['password']
        return J({'id':x['id']})
    if u.path=='/auth/v1/logout':return route.fulfill(status=204,headers=cors)
    if u.path=='/rest/v1/player_stats':
        i=who(r);x=ROW.get(i)
        if r.method=='GET':return J([x] if x else [])
        if r.method=='POST':
            if x:return J({'code':'23505','message':'dup'},409)
            ROW[i]={'stats':b['stats'],'version':1};res=[{'version':1}]
        else:
            if not x or x['version']!=int(q['version'][0][3:]):return J([])
            ROW[i]={'stats':b['stats'],'version':b['version']};res=[{'version':b['version']}]
        if CTL['drop']:CTL['drop']=False;return route.abort()
        return J(res,201 if r.method=='POST' else 200)
    print('??',r.method,r.url);J({},404)
errs=[]
def phone(b):
    c=b.new_context(viewport={'width':393,'height':793});c.route('https://yhpizlaizykhecgrldez.supabase.co/**',h);p=c.new_page();p.on('pageerror',lambda e:errs.append(str(e)));p.goto('http://localhost:8124/index.html');p.wait_for_timeout(3800);return p
xp=lambda p:p.evaluate("(JSON.parse(localStorage.getItem('tossup.tot'))||{}).xp||0")
WIN="""([xp,cat])=>{const g=k=>JSON.parse(localStorage.getItem('tossup.'+k)),s=(k,v)=>localStorage.setItem('tossup.'+k,JSON.stringify(v));const t={...TP.blank(),...g('tot')};t.xp+=xp;t.right+=3;t.games++;s('tot',t);const r=g('rec')||{};r[cat]=r[cat]||[0,0];r[cat][0]+=3;r[cat][1]+=5;s('rec',r);TAcc.touch()}"""
def sheet(p,u,pw,new):
    (p.click('#prof'),p.click('#acct'))
    if ('Create' in p.inner_text('#acgo'))!=new:p.click('#acsw')
    p.fill('#acu',u);p.fill('#acp',pw);p.click('#acgo')
def saved(p,t=15000):p.wait_for_function("document.getElementById('acct').textContent.includes('Stats saved')",timeout=t)
def ok(n,c,*x):print('OK ' if c else 'BAD',n,*x)
with sync_playwright() as pw:
    b=pw.chromium.launch();A=phone(b);B=phone(b);P='test-'+uuid.uuid4().hex[:10]
    A.screenshot(path='/tmp/a0.png');A.click('#prof');A.wait_for_timeout(500);A.screenshot(path='/tmp/a6.png');A.click('#pfx');A.click('#host');A.wait_for_timeout(500);A.screenshot(path='/tmp/a7.png');A.mouse.click(10,780);A.wait_for_timeout(300);ok('backdrop cancels',A.is_visible('#friends') and not A.evaluate('pfd.open'));A.click('#snd');A.screenshot(path='/tmp/a8.png');A.click('#snd');ok('no calls as guest',CTL['hits']==0)
    A.evaluate(WIN,[100,'lit']);(A.click('#prof'),A.click('#acct'));A.wait_for_timeout(600);A.screenshot(path='/tmp/a1.png');A.click('#acx')
    sheet(A,'Quizzer','short',True);A.wait_for_timeout(300);ok('short pw',"8 characters" in A.inner_text('#ace'),U)
    A.fill('#acp',P);A.click('#acgo');saved(A);A.wait_for_timeout(600);A.screenshot(path='/tmp/a2.png');uid=U['quizzer']['id']
    ok('guest xp kept',ROW[uid]['stats']['tot']['xp']==100==xp(A));A.click('#acx');A.wait_for_timeout(300)
    sheet(B,'quizzer',P,True);B.wait_for_timeout(500);ok('taken','taken' in B.inner_text('#ace'))
    B.click('#acsw');B.fill('#acp','wrongwrong');B.click('#acgo');B.wait_for_timeout(500);ok('wrong pw','match' in B.inner_text('#ace'),B.inner_text('#ace'));B.screenshot(path='/tmp/a3.png')
    B.evaluate(WIN,[20,'geo']);B.fill('#acp',P);B.click('#acgo');saved(B);B.click('#acx');ok('B merged',xp(B)==120,xp(B),'name',B.input_value('#name'))
    A.evaluate(WIN,[30,'lit']);B.evaluate(WIN,[50,'sci']);A.wait_for_timeout(4500)
    for p in(A,B):p.evaluate("dispatchEvent(new Event('online'))");p.wait_for_timeout(700)
    A.evaluate("dispatchEvent(new Event('online'))");A.wait_for_timeout(700)
    ok('both phones add up',xp(A)==xp(B)==200,xp(A),xp(B),ROW[uid]['stats']['rec'])
    CTL['drop']=True;A.evaluate(WIN,[10,'lit']);A.wait_for_timeout(3500);ok('lost reply seen',"online" in A.text_content('#acct'),A.text_content('#acct'),ROW[uid]['stats']['tot']['xp'])
    A.evaluate(WIN,[5,'lit']);saved(A);ok('lost reply not doubled',xp(A)==215==ROW[uid]['stats']['tot']['xp'],xp(A))
    CTL['down']=True;A.evaluate(WIN,[7,'art']);A.wait_for_timeout(3500);(A.click('#prof'),A.click('#acct'));A.click('#acout');A.wait_for_timeout(5000);ok('offline logout blocked',xp(A)==222,A.inner_text('#ace'))
    CTL['down']=False;A.reload();A.wait_for_timeout(4000);saved(A);ok('reload keeps login, saves',ROW[uid]['stats']['tot']['xp']==222)
    (A.click('#prof'),A.click('#acct'));A.click('#acpw');P2=P+'x';A.fill('#acp',P2);A.click('#acgo');A.wait_for_timeout(600);ok('pw changed',U['quizzer']['p']==P2,A.inner_text('#acs'))
    A.click('#acout');A.wait_for_timeout(900);ok('logout clears',xp(A)==0,A.text_content('#acct'),A.evaluate("Object.keys(localStorage)"))
    sheet(A,'quizzer',P2,False);saved(A);ok('login restores',xp(A)==222,A.evaluate("JSON.parse(localStorage.getItem('tossup.tot')).games"));A.click('#acx')
    A.evaluate("app.scrollTo(0,1150)");A.wait_for_timeout(300);A.screenshot(path='/tmp/a4.png')
    (A.click('#prof'),A.click('#acct'));A.click('#acdel');A.wait_for_timeout(200);A.screenshot(path='/tmp/a5.png');ok('needs 2nd tap','quizzer' in U);A.click('#acdel');A.wait_for_timeout(900);ok('deleted',not U and not ROW and xp(A)==0)
    print('ERR',errs)
