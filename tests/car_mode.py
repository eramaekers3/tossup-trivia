from playwright.sync_api import sync_playwright
import json
MOCK=r"""
window.__said=[];window.__plan=[];window.__listens=0;window.__fast=1;
const U=class{constructor(t){this.text=t}};window.SpeechSynthesisUtterance=U;
Object.defineProperty(window,'speechSynthesis',{value:{q:null,getVoices:()=>[{name:'Bells',lang:'en-US'},{name:'Google US English',lang:'en-US'},{name:'Samantha',lang:'en-US'}],speak(u){__said.push(u.text);this.q=setTimeout(()=>u.onend&&u.onend(),250)},cancel(){clearTimeout(this.q)},addEventListener(){}}});
window.SpeechRecognition=class{start(){this.on=1;setTimeout(()=>{if(!this.on)return;this.onstart&&this.onstart();if(!window.__go)return;__listens++;const p=__plan.shift();if(p===undefined||p===null)return;setTimeout(()=>{if(!this.on||!this.onresult)return;let t=p==='ANS'?'is it '+window.__cur():p;const r=[{transcript:t}];r.isFinal=true;this.onresult({resultIndex:0,results:[r]})},150)},30)}abort(){this.on=0}};
if(location.search.includes('denied'))window.SpeechRecognition=class{start(){setTimeout(()=>this.onerror&&this.onerror({error:'not-allowed'}),30)}abort(){}};
"""
with sync_playwright() as pw:
    b=pw.chromium.launch();cx=b.new_context(viewport={'width':390,'height':800},has_touch=True);cx.add_init_script(MOCK+"\nif(!localStorage['tossup.car'])localStorage['tossup.car']=JSON.stringify({rv:1,voice:'Samantha'});")
    p=cx.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)));p.on('console',lambda m:m.type=='error' and 'ERR_' not in m.text and errs.append(m.text))
    p.goto('http://localhost:8124/index.html');p.wait_for_timeout(500);p.screenshot(path='c_home.png',full_page=True)
    qs=json.load(open('../src/questions.json'))
    p.evaluate("fetch('questions.json').then(r=>r.json()).then(q=>{window.__qs=q;window.__cur=()=>{const t=__said.filter(x=>!/^(Correct|The answer|Welcome|You have| $)/.test(x)).slice(-3).join(' ');const m=q.filter(x=>x.q.split(' * ')[0].length>10&&t.includes(x.q.split(' * ')[0]));const z=m[m.length-1]||q.find(x=>x.id===(JSON.parse(localStorage['tossup.seen']).slice(-1)[0]));return z.a.replace(/_/g,'')}})")
    p.click('#drive');p.fill('#cwho','Mom, Eli and Zoe');p.wait_for_timeout(200);p.screenshot(path='c_set.png',full_page=True)
    p.click('#c-n button >> nth=0')
    # q1: correct at once(15); q2: wrong, then correct (10); q3 skip; q4 silence all; q5 repeat then right; rest right
    p.evaluate("window.__plan=['ANS','bananas','repeat','ANS','skip',null,null,null].concat(Array(12).fill('ANS'));window.__go=0")
    p.click('#cstart');p.wait_for_selector('#car:not([hidden])');p.evaluate("__go=1")
    p.wait_for_function("document.getElementById('car').dataset.m==='listen'");p.screenshot(path='c_listen.png')
    p.wait_for_function("document.getElementById('car').dataset.m==='yes'");p.wait_for_timeout(100);p.screenshot(path='c_yes.png')
    p.wait_for_function("document.getElementById('car').dataset.m==='end'",timeout=80000)
    print(p.inner_text('#cps').split('\n'),p.inner_text('#cbig'),p.inner_text('#csub'));p.screenshot(path='c_end.png')
    for l in p.evaluate("__said")[:22]:print(' >',l[:130])
    print('xp',p.evaluate("localStorage['tossup.tot']"),'seen',p.evaluate("JSON.parse(localStorage['tossup.seen']).length"))
    p.click('#leave');print('home',p.is_visible('#home'))
    # pause / buttons, denied mic
    p.goto('http://localhost:8124/index.html?denied');p.wait_for_timeout(400);p.click('#drive');p.click('#cstart');p.wait_for_selector('#car:not([hidden])');p.wait_for_function("document.getElementById('car').dataset.m==='think'",timeout=9000);print('denied:',p.inner_text('#cbig'),p.inner_text('#note'))
    p.click('#cpa');p.wait_for_timeout(200);print(p.inner_text('#cbig'),p.inner_text('#cpa'));p.click('#cpa');p.wait_for_timeout(500);p.click('#cgo');p.wait_for_timeout(200);print(p.inner_text('#cbig'),p.inner_text('#csub'))
    p.click('#leave');p.wait_for_timeout(1500);n=len(p.evaluate('__said'));p.wait_for_timeout(1500);print('quiet after leaving',len(p.evaluate('__said'))==n)
    print('ss',p.evaluate('document.documentElement.scrollWidth-innerWidth'),errs)
