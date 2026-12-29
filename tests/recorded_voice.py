"""Car mode start to finish with a real microphone path: a spoken "Kansas" over car noise plays into a fake microphone.
Checks that it is heard, that the microphone is never open while the game is talking, and the recovery paths."""
from playwright.sync_api import sync_playwright
import os
MOCK=r"""
window.__said=[];window.__log=[];const T=()=>Math.round(performance.now()),log=(k,x)=>__log.push([T(),k,x]);window.__open=0;window.__bad=[];
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'Samantha',lang:'en-US'},{name:'Daniel',lang:'en-GB'}],speak(u){if(u.text.trim())__said.push(u.text);setTimeout(()=>u.onend&&u.onend(),60)},cancel(){},addEventListener(){}}});
Object.defineProperty(navigator,'audioSession',{value:{set type(v){log('session',v)}}});
const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async c=>{if(window.__deny)throw new DOMException('no','NotAllowedError');const s=await g(c);if(__talk)__bad.push('mic opened while talking');__open++;log('mic','open');s.getTracks().forEach(t=>{const st=t.stop.bind(t);t.stop=()=>{if(t.readyState==='live'){__open--;log('mic','closed')}st()}});return s};
window.__talk=0;const p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(this.src.startsWith('blob')){if(__open)__bad.push('talked while mic open');__talk=1;window.__el=this;log('play',this.volume);this.addEventListener('pause',()=>{if(this.currentTime>=this.duration-.05||!window.__glitch)__talk=0},{once:true})}return p.call(this)};
"""
def ok(n,c,*x):print('OK ' if c else 'BAD',n,*x)
wav=os.path.abspath('answer.wav')
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--autoplay-policy=user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+wav])
    cx=b.new_context(viewport={'width':393,'height':759});cx.add_init_script(MOCK);p=cx.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)));p.on('console',lambda m:m.type in('error',) and errs.append(m.text))
    p.goto('http://localhost:8124/index.html');p.wait_for_timeout(3800);p.evaluate("()=>{const m=TU.makeDeck;TU.makeDeck=(...a)=>[1087,436,1087,...m(...a)].slice(0,10)}")
    p.click('#drive');p.wait_for_timeout(1500);ok('Michael first',p.inner_text('#cvo button[aria-pressed=true]')=='Michael');p.click('#cvo button:nth-child(1)');p.wait_for_timeout(3500)
    p.click('#cstart');p.wait_for_selector('#car:not([hidden])',timeout=60000)
    p.wait_for_function("document.getElementById('car').dataset.m==='listen'",timeout=40000);t=p.evaluate('performance.now()')
    p.wait_for_function("['yes','no'].includes(document.getElementById('car').dataset.m)",timeout=40000);ok('hears the answer',p.inner_text('#cbig')=='Kansas' and p.get_attribute('#car','data-m')=='yes',p.inner_text('#csub'),round(p.evaluate('performance.now()')-t),'ms');p.wait_for_timeout(300);p.screenshot(path='voice2.png')
    p.wait_for_function("document.getElementById('car').dataset.m==='no'",timeout=70000);ok('a sound-alike is not accepted (Kansas for Canada)',p.inner_text('#cbig')=='Canada')
    p.evaluate("()=>{window.__glitch=1;const h=setInterval(()=>{if(window.__el&&!__el.paused&&__el.currentTime>1){clearInterval(h);window.__g=__el.currentTime;__el.pause()}},50)}");p.wait_for_timeout(2500);r=p.evaluate("[__g,__el.currentTime,__el.paused]");ok('carries on after an interruption',r[0] is not None and (r[1]!=r[0]),r);p.evaluate("window.__glitch=0")
    p.wait_for_function("document.getElementById('car').dataset.m==='yes'",timeout=40000);ok('hears it again',True)
    p.wait_for_function("document.getElementById('car').dataset.m==='talk'",timeout=20000);p.wait_for_timeout(1200);p.click('#cpa');p.wait_for_timeout(1500);ok('pause',p.inner_text('#cbig')=='Paused' and p.evaluate('__open')==1);p.click('#cpa');p.wait_for_timeout(1500);ok('resume',p.get_attribute('#car','data-m')=='talk')
    p.click('#csk');p.wait_for_timeout(600);ok('skip',p.get_attribute('#car','data-m')=='no')
    ok('never talks over the microphone',not p.evaluate('__bad'),p.evaluate('__bad'));ok('phone voice unused',not p.evaluate('__said'),p.evaluate('__said')[:2])
    L=p.evaluate('__log');print('   ',[(round(a/1000,1),k,v) for a,k,v in L][:22])
    n=[i for i,x in enumerate(L) if x[1]=='mic' and x[2]=='closed'];ok('sound is set back to playing after every turn',all(L[i+1][1]=='session' and L[i+1][2]=='playback' for i in n if i+1<len(L)))
    cx.set_offline(True);p.click('#csk');p.wait_for_timeout(500);
    for _ in range(4):p.click('#csk');p.wait_for_timeout(7000)
    ok('offline uses phone voice',any(len(s)>12 for s in p.evaluate('__said')),p.evaluate('__said')[-1:]);cx.set_offline(False)
    p.click('#leave');p.wait_for_timeout(500);n=len(p.evaluate('__log'));p.wait_for_timeout(2500);ok('quiet and mic closed after leaving',p.evaluate('__open')==0 and len(p.evaluate('__log'))==n)
    p.evaluate('window.__deny=1');p.click('#drive');p.wait_for_timeout(800);p.click('#cstart');p.wait_for_timeout(3000);ok('works without a microphone',p.is_visible('#car') and 'Got it' in p.inner_text('#note'),p.inner_text('#note'))
    print('ERR',[e for e in errs if 'ERR_INTERNET' not in e])
