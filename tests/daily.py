from playwright.sync_api import sync_playwright
from film_u import sheet,film
import json
bank=json.load(open('../src/questions.json'))
with sync_playwright() as pw:
    b=pw.chromium.launch();errs=[]
    p=b.new_page(viewport={'width':390,'height':664});p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:8124/index.html');p.wait_for_timeout(3800)
    print('boot gone',p.evaluate("[document.documentElement.className,!!document.getElementById('boot')]"))
    p.evaluate("app.scrollTo(0,9999)");p.wait_for_timeout(300);p.screenshot(path='/tmp/h2.png');fs=['/tmp/h2.png']
    print('page scrolled',p.evaluate("[scrollY,app.scrollTop,document.querySelector('#bar').getBoundingClientRect().top]"))
    p.evaluate("app.scrollTo(0,0)");p.click('#daily');n=0
    for k in range(10):
        try:
            p.wait_for_function("!document.getElementById('bz').disabled",timeout=12000)
            p.wait_for_function("document.querySelectorAll('#qt .on').length>6",timeout=9000)
        except Exception as e: print('stuck',k,errs,p.evaluate("[bz.disabled,bz.hidden,document.getElementById('st')?.textContent,document.querySelectorAll('#qt .on').length,document.getElementById('hc').hidden]"));p.screenshot(path='/tmp/stuck.png');sheet(fs+['/tmp/stuck.png'],'f4.png');raise SystemExit
        t=p.evaluate("[...document.querySelectorAll('#qt span')].map(e=>e.textContent).join(' ')")
        import re
        nm=lambda x:re.sub(r'[^a-z0-9]','',x.lower())
        q=next((q for q in bank if nm(t)[:45] in nm(json.dumps(q,ensure_ascii=False))),None)
        ans=(q.get('a') if isinstance(q,dict) else next((x for x in q if isinstance(x,str) and '_' in x),q[-1])) if q else 'x'
        print(k,ans)
        p.click('#bz',force=True);p.wait_for_selector('#af input',state='visible',timeout=5000);p.fill('#af input',str(ans).replace('_','') if k!=1 else 'zzz');p.wait_for_function("!document.querySelector('#af button').disabled",timeout=5000);p.keyboard.press('Enter')
        if k<1: fs+=film(p,2,140,f'r{k}')
        if k==0: print('over',p.evaluate("[app.scrollHeight-app.clientHeight,app.scrollWidth-app.clientWidth]"))
        p.wait_for_timeout(500)
        if p.is_visible('#nx') if p.query_selector('#nx') else False:
            p.click('#nx')
            if k==0: fs+=film(p,8,60,'n')
    p.wait_for_selector('#end:not([hidden])',timeout=30000);fs+=film(p,1,260,'e');p.wait_for_timeout(1500);p.screenshot(path='/tmp/ee.png');fs.append('/tmp/ee.png')
    sheet(fs,'f4.png')
    c=b.new_context(reduced_motion='reduce',viewport={'width':390,'height':664});p=c.new_page();p.on('pageerror',lambda e:errs.append('RM '+str(e)));p.goto('http://localhost:8124/index.html');p.wait_for_timeout(900)
    print('RM boot',p.evaluate("document.documentElement.className"));p.click('#solo');p.wait_for_timeout(300);p.click('#start');p.wait_for_function("document.querySelectorAll('#qt .on').length>6",timeout=20000);print('RM ok')
    print('ERR',errs)
