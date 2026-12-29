from playwright.sync_api import sync_playwright
from film_u import sheet
import json,re
bank=json.load(open('../src/questions.json'));nm=lambda x:re.sub(r'[^a-z0-9]','',x.lower())
with sync_playwright() as pw:
    b=pw.chromium.launch();errs=[];fs=[];p=b.new_page(viewport={'width':393,'height':759});p.on('pageerror',lambda e:errs.append(str(e)));p.goto('http://localhost:8124/index.html');p.wait_for_timeout(3800)
    p.click('#solo');p.wait_for_timeout(1000);p.click('#o-d button:nth-child(3)');p.click('#o-d button:nth-child(1)');p.click('#o-d button:nth-child(2)');p.click('#o-mult button:nth-child(3)');p.wait_for_timeout(300);p.evaluate("o_=document.getElementById('o-mult');o_.scrollIntoView({block:'center'})");p.wait_for_timeout(500);p.screenshot(path='/tmp/m0.png');fs.append('/tmp/m0.png');print(p.inner_text('#omt'))
    p.click('#start');p.wait_for_function("document.querySelectorAll('#qt .on').length>1&&!document.getElementById('bz').disabled",timeout=25000)
    t=p.evaluate("[...document.querySelectorAll('#qt span')].map(e=>e.textContent).join(' ')");q=next(q for q in bank if nm(t)[:45] in nm(q['q']));p.click('#bz',force=True);p.fill('#ai',q['a'].replace('_',''));p.wait_for_function("!document.querySelector('#af button').disabled");p.keyboard.press('Enter');p.wait_for_timeout(1500);p.screenshot(path='/tmp/m1.png');fs.append('/tmp/m1.png');print(q['d'],p.inner_text('#qk'),p.inner_text('#pop'))
    p.click('#leave');p.wait_for_timeout(900);p.click('#drive');p.wait_for_timeout(900);p.click('#c-mult button:nth-child(2)');p.evaluate("document.getElementById('c-mult').scrollIntoView({block:'center'})");p.wait_for_timeout(500);p.screenshot(path='/tmp/m2.png');fs.append('/tmp/m2.png')
    sheet(fs,'f8.png');print('ERR',errs)
