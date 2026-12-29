from PIL import Image
import time
def sheet(fs,o):
    im=[Image.open(f).convert('RGB') for f in fs];im=[i.resize((230,int(i.height*230/i.width))) for i in im];n=8;rows=(len(im)+n-1)//n;H=im[0].height
    c=Image.new('RGB',(n*236,rows*(H+6)),'white')
    for k,i in enumerate(im):c.paste(i,((k%n)*236,(k//n)*(H+6)))
    c.save(o)
def film(p,n,gap,pre):
    fs=[]
    for i in range(n):
        f=f'/tmp/{pre}{i}.png';t=time.time();p.screenshot(path=f);fs.append(f);d=gap-(time.time()-t)*1000
        if d>0:p.wait_for_timeout(d)
    return fs
