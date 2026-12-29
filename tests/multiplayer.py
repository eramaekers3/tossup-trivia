import json,re
from playwright.sync_api import sync_playwright
MOCK=r"""
(()=>{const peer=Math.random().toString(36).slice(2,10);
const mk=(name)=>{const bc=new BroadcastChannel('r-'+name);let mine={},ps={};const put=()=>bc.postMessage({peer,p:mine});
bc.onmessage=e=>{const m=e.data;if(m.hi){put();return}if(m.bye){delete ps[m.bye];return}ps[m.peer]={p:JSON.parse(JSON.stringify(m.p)),t:Date.now()}};bc.postMessage({hi:1});
return{name,presence:async x=>{for(const k in x)x[k]===null?delete mine[k]:mine[k]=x[k];if(JSON.stringify(mine).length>4096)console.error('OVER 4K');put()},
peers:()=>[{peer,sameTab:true,isMe:true,kind:'viewer',presence:mine},...Object.entries(ps).map(([k,v])=>({peer:k,sameTab:false,kind:'viewer',presence:v.p}))],
leave:async()=>{bc.postMessage({bye:peer});bc.close()},_bye:()=>bc.postMessage({bye:peer})}};
const lobby=mk('lobby');const all=[lobby];lobby.join=async n=>{const r=mk(n);all.push(r);return r};
addEventListener('pagehide',()=>all.forEach(r=>{try{r._bye()}catch{}}));
window.claude={use:async n=>n==='room'?lobby:null}})();
"""
qs=json.load(open('../src/questions.json'))
def ans(p):
    t=' '.join(p.evaluate("[...document.querySelectorAll('#qt .on')].map(e=>e.textContent).join(' ')").split())
    c=[q for q in qs if q['q'].replace(' * ',' ').startswith(t)]
    return c[0]['a'].replace('_','')
with sync_playwright() as pw:
    b=pw.chromium.launch();cx=b.new_context(viewport={'width':390,'height':780},has_touch=True);0
    errs=[]
    def pg(n):
        p=cx.new_page();p.on('pageerror',lambda e:errs.append(n+str(e)));p.on('console',lambda m:m.type=='error' and 'ERR_' not in m.text and errs.append(n+m.text))
        p.goto('http://localhost:8124/index.html');p.wait_for_timeout(3600);p.click('#prof');p.fill('#name',n);p.click('#pfx');p.wait_for_timeout(200);return p
    A,B,C=pg('Ana'),pg('Ben'),pg('Cy')
    A.screenshot(path='n_home.png',full_page=True)
    A.click('#host');A.wait_for_selector('#lobby:not([hidden])');code=A.inner_text('#rc')
    B.fill('#code',code.lower());B.click('#join');B.wait_for_selector('#lobby:not([hidden])')
    C.goto('http://localhost:8124/index.html#game-'+code);C.reload();C.wait_for_timeout(400);print('invite:',C.inner_text('#note'));C.screenshot(path='n_inv.png');C.click('#join');C.wait_for_selector('#lobby:not([hidden])')
    A.wait_for_timeout(500);print('sent',A.evaluate('__sent'));print('players:',A.inner_text('#pls').split('\n'))
    A.click('#o-ms button >> nth=2');A.screenshot(path='n_lobby.png',full_page=True)
    A.click('#start');B.wait_for_selector('#game:not([hidden])')
    # q1: B wrong early, then C right
    B.wait_for_timeout(5000);B.tap('#bz');B.wait_for_timeout(500);print('focus',B.evaluate('document.activeElement.id'));B.fill('#ai','bananas');A.wait_for_timeout(200);print('A sees:',A.inner_text('#st'));B.screenshot(path='n_buzz.png');C.screenshot(path='n_play.png')
    B.click('#as');A.wait_for_timeout(500);print('A sees:',A.inner_text('#st'))
    C.wait_for_timeout(2500);C.tap('#bz');C.wait_for_timeout(400);w=ans(C);C.fill('#ai',w);C.click('#as');A.wait_for_timeout(500)
    print('reveal',[x.inner_text('#an') for x in(A,B,C)],A.inner_text('#lg'));A.screenshot(path='n_rev1.png')
    print('score',A.inner_text('#sb').split('\n'))
    A.click('#lg button >> nth=0');A.wait_for_timeout(300);print('flip',B.inner_text('#sb').split('\n'),B.inner_text('#st'))
    A.click('#lg button >> nth=0');A.click('#nx');A.wait_for_timeout(3000)
    # simultaneous buzz
    A.evaluate("document.getElementById('bz').click()");B.evaluate("document.getElementById('bz').click()");A.wait_for_timeout(700)
    print('tie',A.inner_text('#st'),'|',B.inner_text('#st'),'| forms',A.is_visible('#af'),B.is_visible('#af'))
    # host leaves -> takeover
    print('sent in game',A.evaluate('__sent'));A.close(run_before_unload=False);B.wait_for_timeout(8500);print('after host left',B.inner_text('#st'),'|',C.inner_text('#st'),'B host',B.evaluate("sessionStorage.getItem('tossup.g')!==null"),'C host',C.evaluate("sessionStorage.getItem('tossup.g')!==null"),B.inner_text('#sb').split('\n'))
    # reload of non-host player keeps score
    p=B if C.evaluate("sessionStorage.getItem('tossup.g')!==null") else C; h=C if p is B else B
    p.reload();p.wait_for_selector('#game:not([hidden])',timeout=9000);p.wait_for_timeout(600);print('reloaded',p.inner_text('#sb').split('\n'))
    # late joiner
    D=pg('Dee');D.fill('#code',code);D.click('#join');D.wait_for_selector('#game:not([hidden])');D.wait_for_timeout(500);print('late',D.inner_text('#sb').split('\n'),D.inner_text('#qn'))
    # finish
    for _ in range(400):
        if h.is_visible('#end'):break
        if h.is_visible('#nx'):h.click('#nx')
        h.wait_for_timeout(250)
        if h.is_enabled('#bz') and h.is_visible('#bz') and h.locator('#qt .on').count()>8:
            h.tap('#bz');h.wait_for_timeout(350)
            if h.is_visible('#as') and h.is_enabled('#as'):h.fill('#ai',ans(h));h.click('#as');h.wait_for_timeout(300)
    print('end',h.inner_text('#et'),D.inner_text('#et'));h.wait_for_timeout(300);h.screenshot(path='n_end.png',full_page=True)
    h.click('#again');D.wait_for_selector('#lobby:not([hidden])');print('again ok',D.evaluate("JSON.parse(localStorage['tossup.seen']).length"))
    print('ERR',errs)
