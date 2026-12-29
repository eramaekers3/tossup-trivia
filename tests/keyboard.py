from playwright.sync_api import sync_playwright
import sys
sys.path.insert(0,'.')
from film_u import sheet
FAKE="""()=>{const v=visualViewport,h=v.height;window.__kb=0;Object.defineProperty(v,'height',{get:()=>document.documentElement.clientHeight-window.__kb});Object.defineProperty(v,'offsetTop',{get:()=>window.__off||0});
const s=()=>setTimeout(()=>{window.__kb=document.activeElement.tagName==='INPUT'?336:0;v.dispatchEvent(new Event('resize'))},250);addEventListener('focusin',s);addEventListener('focusout',s)}"""
with sync_playwright() as pw:
    b=pw.chromium.launch();fs=[];errs=[]
    for w,h in((393,759),(375,667)):
        p=b.new_page(viewport={'width':w,'height':h});p.on('pageerror',lambda e:errs.append(str(e)));p.goto('http://localhost:8124/index.html');p.evaluate(FAKE);p.wait_for_timeout(3800)
        p.focus('#code');p.wait_for_timeout(600);r=p.evaluate("code.getBoundingClientRect().bottom");print('room code bottom',r,'visible to',h-336);p.evaluate("code.blur()");p.wait_for_timeout(500);print('restored',p.evaluate("app.clientHeight"),h)
        p.click('#solo');p.wait_for_timeout(900);p.click('#start');p.wait_for_function("document.querySelectorAll('#qt .on').length>14",timeout=25000)
        p.click('#bz',force=True);p.wait_for_timeout(900)
        x=p.evaluate("""()=>{const r=e=>e.getBoundingClientRect(),l=[...qt.querySelectorAll('.on')].pop();return{ans:r(ai).bottom,top:r(qc).top,word:r(l).bottom,qtb:r(qt).bottom,qtt:r(qt).top,wt:r(l).top,cls:document.documentElement.className}}""")
        print(w,h,x,'visible to',h-336,'OK' if x['ans']<=h-336 and x['wt']>=x['qtt']-1 and x['word']<=x['qtb']+1 else 'BAD')
        # countdown smoothness
        s=p.evaluate("""()=>new Promise(d=>{const a=[],t0=performance.now(),el=tm.firstElementChild;const f=()=>{a.push([performance.now()-t0,new DOMMatrix(getComputedStyle(el).transform).a]);a.length<70?requestAnimationFrame(f):d(a)};f()})""")
        v=[(s[i+1][1]-s[i][1])/(s[i+1][0]-s[i][0]) for i in range(len(s)-1) if s[i+1][0]>s[i][0]];print('frames',len(s),'speed min/max',round(min(v)*1e6),round(max(v)*1e6),'at',round(s[-1][1],2))
        f=f'/tmp/k{w}.png';p.screenshot(path=f);fs.append(f)
        p.fill('#ai','zz');p.keyboard.press('Enter');p.wait_for_timeout(900);f=f'/tmp/kk{w}.png';p.screenshot(path=f);fs.append(f);print('after',p.evaluate("document.documentElement.className"),p.evaluate("app.clientHeight"));p.close()
    p=b.new_page(viewport={'width':393,'height':759});p.on('pageerror',lambda e:errs.append(str(e)));p.add_init_script("""const V=[['Samantha','en-US'],['Daniel','en-GB'],['Karen','en-AU'],['Moira','en-IE'],['Rishi','en-IN'],['Tessa','en-ZA'],['Albert','en-US'],['Google US English','en-US']].map(([name,lang])=>({name,lang,localService:true}));speechSynthesis.getVoices=()=>V;window.said=[];speechSynthesis.speak=u=>{said.push([u.text,u.pitch,u.rate]);setTimeout(()=>u.onend&&u.onend(),30)};Object.defineProperty(SpeechSynthesisUtterance.prototype,'voice',{set(v){this._v=v},get(){return this._v}})""")
    p.goto('http://localhost:8124/index.html');p.wait_for_timeout(3800);p.click('#drive');p.wait_for_timeout(900);p.click('#cvo button:nth-child(2)');p.wait_for_timeout(200);print(p.evaluate('said'));p.evaluate("cvo.scrollIntoView({block:'center'})");p.wait_for_timeout(300);p.screenshot(path='/tmp/kv.png');fs.append('/tmp/kv.png')
    sheet(fs,'f7.png');print('ERR',errs)
