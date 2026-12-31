"""Who buzzed first: the finger that landed first wins, whatever the connection, and nobody's answer box opens until they've won."""
from playwright.sync_api import sync_playwright
def ok(n,c,*x):print('OK ' if c else 'BAD',n,*x)
OPEN="!document.getElementById('af').hidden&&!document.getElementById('af').classList.contains('wait')"
with sync_playwright() as pw:
    b=pw.chromium.launch();cx=b.new_context(viewport={'width':390,'height':780},has_touch=True);errs=[]
    def pg(n,lag):
        p=cx.new_page();p.add_init_script(f"window.__lag={lag};const D=Date.now.bind(Date),sk={ {'Ana':0,'Ben':7300,'Cy':-4100}[n]};Date.now=()=>D()+sk;window.__real=D;");p.on('pageerror',lambda e:errs.append(n+str(e)))
        p.goto('http://localhost:8124/index.html');p.wait_for_timeout(3600);p.click('#prof');p.fill('#name',n);p.click('#pfx');return p
    A,B,C=pg('Ana',20),pg('Ben',260),pg('Cy',60)   # Ana hosts; Ben has a slow connection; their clocks disagree by seconds
    A.click('#host');A.wait_for_selector('#lobby:not([hidden])');code=A.inner_text('#rc')
    for p in (B,C):p.fill('#code',code);p.click('#join');p.wait_for_selector('#lobby:not([hidden])')
    A.wait_for_timeout(6000);A.click('#start');P={'Ana':A,'Ben':B,'Cy':C}
    for p in P.values():p.evaluate("()=>{window.__open=[];setInterval(()=>{if(%s)__open.push(document.getElementById('qn').textContent)},8)}"%OPEN)
    rounds=[({'Ben':0,'Ana':70},'Ben'),({'Ana':0,'Ben':70},'Ana'),({'Cy':0,'Ben':60,'Ana':120},'Cy'),({'Ben':0,'Cy':50,'Ana':90},'Ben'),({'Ana':0,'Cy':60},'Ana'),({'Ben':0,'Ana':200},'Ben'),({'Cy':0},'Cy')]
    for i,(at,win) in enumerate(rounds):
        for p in P.values():p.wait_for_function("document.getElementById('qn').textContent.startsWith('%d ')&&!document.getElementById('bz').disabled&&!document.getElementById('bz').hidden"%(i+1),timeout=20000)
        A.wait_for_timeout(900)
        if i==0:   # do the words show up together?
            w=[p.evaluate("()=>new Promise(r=>{const n=document.querySelectorAll('#qt .on').length,t=setInterval(()=>{const m=document.querySelectorAll('#qt .on').length;if(m!==n){clearInterval(t);r([m,__real()])}},4)})") for p in (A,)]
        t=A.evaluate('__real()')+700
        for n,d in at.items():P[n].evaluate("t=>{setTimeout(()=>{const z=document.getElementById('bz');const o={bubbles:true,pointerType:'touch',button:0};z.dispatchEvent(new PointerEvent('pointerdown',o));setTimeout(()=>{dispatchEvent(new PointerEvent('pointerup',o));z.click()},90)},t-__real())}",t+d)
        A.wait_for_timeout(2300);got=[n for n,p in P.items() if p.evaluate(OPEN)]
        lose=[(n,P[n].inner_text('#st')) for n in at if n!=win];ok(f'{win} wins, pressed first',got==[win],at,got,lose or P['Ana'].inner_text('#st'))
        if i==0:P[win].screenshot(path='b_win.png');P['Ana'].screenshot(path='b_lose.png')
        if lose:ok('  the others are told why',all('beat you by' in s or 'hair' in s for _,s in lose))
        bad=[n for n,p in P.items() if n!=win and p.evaluate("q=>__open.filter(x=>x.startsWith(q)).length",f'{i+1} ')];ok('  only one answer box opened',not bad,bad)
        P[win].fill('#ai','zzz');P[win].click('#as');A.wait_for_timeout(1500)
        for n,p in P.items():
            if n!=win and i==0 and n=='Cy':p.tap('#bz');p.wait_for_timeout(1200);ok('  can buzz again after a miss',p.evaluate(OPEN));p.fill('#ai','qqq');p.click('#as')
        A.wait_for_function("()=>{const x=document.getElementById('nx');return !x.hidden&&x.offsetParent}",timeout=40000);A.click('#nx')
    print('ERR',errs)
