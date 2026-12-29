"""Car mode with the recorded voice: right lines in the right order, skipping, and losing the connection."""
from playwright.sync_api import sync_playwright
MOCK=r"""
window.__said=[];window.__play=[];
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'Samantha',lang:'en-US'},{name:'Daniel',lang:'en-GB'}],speak(u){__said.push(u.text);setTimeout(()=>u.onend&&u.onend(),60)},cancel(){},addEventListener(){}}});
window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;
const p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){const e={t:Math.round(performance.now()),src:this.src.slice(0,4),rate:this.playbackRate};__play.push(e);this.addEventListener('ended',()=>{e.end=Math.round(performance.now());e.d=this.duration},{once:true});this.addEventListener('error',()=>e.err=1,{once:true});return p.call(this)};
"""
def ok(n,c,*x):print('OK ' if c else 'BAD',n,*x)
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--autoplay-policy=user-gesture-required']);cx=b.new_context(viewport={'width':393,'height':759});cx.add_init_script(MOCK);p=cx.new_page();errs=[];got=[];p.on('pageerror',lambda e:errs.append(str(e)));p.on('request',lambda r:'/voice/' in r.url and got.append(r.url.split('/michael/')[1]))
    p.goto('http://localhost:8124/index.html');p.wait_for_timeout(3800);p.click('#drive');p.wait_for_timeout(900)
    ok('Michael first',p.inner_text('#cvo button[aria-pressed=true]')=='Michael',p.inner_text('#cvt'));p.evaluate("document.getElementById('cvo').scrollIntoView({block:'center'})");p.wait_for_timeout(300);p.screenshot(path='voice.png')
    p.click('#cvo button:nth-child(1)');p.wait_for_timeout(5000);q=p.evaluate('__play');ok('preview plays',len(q)==2 and q[1].get('end') and not q[1].get('err'),q)
    p.fill('#cwho','ethan, Zorblax');p.evaluate('__play.length=0');p.click('#cstart');p.wait_for_timeout(16000)
    q=p.evaluate('__play')[1:];ok('welcome, name, category, clue',len(q)>=4 and all(x['src']=='blob' for x in q),[(x['t'],round(x.get('d') or 0,1)) for x in q]);ok('phone voice unused',not [s for s in p.evaluate('__said') if s.strip()],p.evaluate('__said'))
    ok('looks ahead',sum(g.startswith('q/') for g in got)==3 and 'n/Ethan.mp3' in got,got)
    n=len(p.evaluate('__play'));p.click('#csk');p.wait_for_timeout(700);p.screenshot(path='voice2.png');p.wait_for_timeout(5200);ok('skip cuts to the answer',len(p.evaluate('__play'))>=n+3,len(p.evaluate('__play'))-n)
    p.wait_for_timeout(3000);cx.set_offline(True);p.click('#csk');p.wait_for_timeout(5000);p.click('#csk');p.wait_for_timeout(7000);p.click('#csk');p.wait_for_timeout(14000);ok('offline uses phone voice',any(len(s)>12 for s in p.evaluate('__said')),p.evaluate('__said')[-3:])
    cx.set_offline(False);p.click('#leave');p.wait_for_timeout(600);n=len(p.evaluate('__play'));p.wait_for_timeout(2500);ok('quiet after leaving',len(p.evaluate('__play'))==n)
    print('ERR',errs)
