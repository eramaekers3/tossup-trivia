"""Car mode's rules with a stand-in listener: scoring, wrong guesses, voice commands, several players, buttons, recovery."""
from playwright.sync_api import sync_playwright
MOCK=r"""
window.__said=[];window.__plan=[];window.__started=0;
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
Object.defineProperty(window,'speechSynthesis',{value:{q:null,getVoices:()=>[{name:'Bells',lang:'en-US'},{name:'Samantha',lang:'en-US'}],speak(u){if(u.text.trim())__said.push(u.text);this.q=setTimeout(()=>u.onend&&u.onend(),150)},cancel(){clearTimeout(this.q)},addEventListener(){}}});
/* 'ok' | command | 'no' (time runs out) | 'crash' */
window.Worker=class{constructor(){__started++}postMessage(d){const say=m=>setTimeout(()=>!this.x&&this.onmessage({data:m}),60);if(d.load)say({ready:1});if(d.start){const p=__plan.shift()??'no';this.idle=p==='no';__kinds=[...new Set(d.words.map(w=>w.k))];if(p==='crash')say({error:'boom'});else if(p!=='no')say({id:d.start,hit:p})}if(d.flush&&this.idle)say({id:d.flush,idle:1})}terminate(){this.x=1}};window.__kinds=[];
"""
def ok(n,c,*x):print('OK ' if c else 'BAD',n,*x)
M="document.getElementById('car').dataset.m==='%s'"
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']);cx=b.new_context(viewport={'width':390,'height':800},has_touch=True);cx.add_init_script(MOCK+"\nif(!localStorage['tossup.car'])localStorage['tossup.car']=JSON.stringify({rv:1,voice:'Samantha'});")
    p=cx.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:8124/index.html');p.wait_for_timeout(3500);p.click('#drive');p.fill('#cwho','Mom, Eli and Zoe');p.wait_for_timeout(200);p.screenshot(path='c_set.png',full_page=True);p.click('#c-n button >> nth=0')
    # 1 right at once; 2 no, repeat, then right on clue 2; 3 skip; 4 all silent; 5 the listener crashes, then right; 6 pause, resume, then right; rest right
    p.evaluate("window.__plan=['ok','no','repeat','ok','skip','no','no','no','crash','ok','pause','resume'].concat(Array(12).fill('ok'))")
    p.click('#cstart');p.wait_for_selector('#car:not([hidden])');p.wait_for_function(M%'listen',timeout=20000);p.screenshot(path='c_listen.png')
    p.wait_for_function(M%'yes');p.wait_for_timeout(100);p.screenshot(path='c_yes.png')
    p.wait_for_function(M%'end',timeout=170000);said=p.evaluate('__said')
    n=int(p.inner_text('#cps').count('\n')>0);ok('finishes',n==1,p.inner_text('#cps').split('\n'),p.inner_text('#cbig'),p.inner_text('#csub'))
    ok('one skipped and one missed',sum('The answer is' in s for s in said)==2,sum('The answer is' in s for s in said));ok('second clue scores 10',sum('10 points' in s for s in said)==1);ok('names called',any('Eli' in s for s in said));ok('restarts a broken listener',p.evaluate('__started')==2)
    for l in said[:6]:print('   ',l[:120])
    p.click('#leave');p.wait_for_timeout(900);ok('home',p.is_visible('#home'))
    p.evaluate("navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('no','NotAllowedError')};0");p.click('#drive');p.click('#cstart');p.wait_for_function(M%'think',timeout=20000);ok('no microphone',True,p.inner_text('#cbig'),p.inner_text('#note'))
    p.click('#cpa');p.wait_for_timeout(200);ok('pause',p.inner_text('#cbig')=='Paused');p.click('#cpa');p.wait_for_timeout(400);p.click('#cgo');p.wait_for_timeout(200);ok('got it',p.get_attribute('#car','data-m')=='yes',p.inner_text('#csub'))
    p.click('#leave');p.wait_for_timeout(1000);n=len(p.evaluate('__said'));p.wait_for_timeout(2000);ok('quiet after leaving',len(p.evaluate('__said'))==n);ok('fits the screen',p.evaluate('document.documentElement.scrollWidth-innerWidth')==0,errs)
