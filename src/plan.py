import json,math,sys
D=json.load(open(sys.argv[1])); G=D['grid']; FL=D['floor']
nx,ny,x0,z0=G['nx'],G['ny'],G['x0'],G['z0']; H=G['h']
def hg(i,j): return H[j*nx+i]/100
def h(x,z):
    fx=x-x0; fy=z0-z; i=min(max(int(math.floor(fx)),0),nx-2); j=min(max(int(math.floor(fy)),0),ny-2); tx=fx-i; ty=fy-j
    return hg(i,j)*(1-tx)*(1-ty)+hg(i+1,j)*tx*(1-ty)+hg(i,j+1)*(1-tx)*ty+hg(i+1,j+1)*tx*ty
P=D['parcel']; Z=D['zone']
def inside(x,z,poly):
    c=False; n=len(poly)
    for k in range(n):
        (xa,za),(xb,zb)=poly[k],poly[(k+1)%n]
        if (za>z)!=(zb>z) and x<(xb-xa)*(z-za)/(zb-za)+xa: c=not c
    return c
def segd(px,pz,a,b):
    ax,az=a; bx,bz=b; dx,dz=bx-ax,bz-az; L=dx*dx+dz*dz
    t=0 if L==0 else max(0,min(1,((px-ax)*dx+(pz-az)*dz)/L)); return math.hypot(px-ax-t*dx,pz-az-t*dz)
def bd(x,z,poly): return min(segd(x,z,poly[k],poly[(k+1)%len(poly)]) for k in range(len(poly)))
# downslope dir (az 146): scene (sin a, -cos a)
a=math.radians(D['vaz']); dv=(math.sin(a),-math.cos(a)); du=(-dv[1],dv[0])
def uv(x,z): return (x*du[0]+z*du[1], x*dv[0]+z*dv[1])
def xz(u,v): return (u*du[0]+v*dv[0], u*du[1]+v*dv[1])
def okb(x,z,m): return inside(x,z,P) and bd(x,z,P)>=m and not inside(x,z,Z) and bd(x,z,Z)>=3.0
pts=[(x,z) for x in [x0+i for i in range(nx)] for z in [z0-j for j in range(ny)] if inside(x,z,P)]
hs=[h(x,z)+FL for x,z in pts]; hmin,hmax=min(hs),max(hs)
area=0.5*abs(sum(P[k][0]*P[k+1][1]-P[k+1][0]*P[k][1] for k in range(len(P)-1)))
# plane fit
import numpy as np
A=np.array([[x,z,1] for x,z in pts]); b=np.array(hs); c=np.linalg.lstsq(A,b,rcond=None)[0]
gx,gz=c[0],c[1]; slope=math.hypot(gx,gz); azd=(math.degrees(math.atan2(-gx,gz))+360)%360  # downhill: E=-gx, N=+gz (z=-N)
t1=hmin+(hmax-hmin)/3; t2=hmin+2*(hmax-hmin)/3
def band(y): return 0 if y<t1 else (1 if y<t2 else 2)
SP={0:['Jablana bobovec','Jablana kanadka','Jablana carjevič','Češplja','Kutina'],
    1:['Hruška tepka','Hruška viljamovka','Jablana krivopecelj','Jablana jonatan','Jablana boskop','Vinogradniška breskev','Renkloda'],
    2:['Češnja','Češnja','Češplja','Kutina']}
LOW={0:['Kutina','Češplja','Sibirska akacija','Goumi'],1:['Mušmula','Kovačnik','Sibirska akacija','Goumi'],2:['Kovačnik','Kutina','Sibirska akacija','Goumi']}
plants=[];cnt={}
def add(k,sp,x,z,why,bandi=None):
    y=h(x,z); plants.append(dict(k=k,sp=sp,p=[round(x,2),round(y,2),round(z,2)],z=round(y+FL,1),b=bandi,w=why))
# canopy
us=[uv(x,z)[0] for x,z in pts]; vs=[uv(x,z)[1] for x,z in pts]
canopy=[]; r=0; v=min(vs)+4
while v<max(vs):
    u=min(us)+(5.25 if r%2 else 0)
    while u<max(us):
        x,z=xz(u,v)
        if okb(x,z,4.0) and all(math.hypot(x-c[0],z-c[1])>=10.5 for c in canopy): canopy.append((x,z,r))
        u+=1.0 if not okb(x,z,4.0) else 10.5
    v+=10.5; r+=1
bi={0:0,1:0,2:0}
rows={}
for x,z,rr in canopy:
    y=h(x,z)+FL; B=band(y); s=SP[B][bi[B]%len(SP[B])]; bi[B]+=1
    add('canopy',s,x,z,['Spodnji pas: hladen zrak se steka navzdol, zato pozno cvetoče sorte.','Srednji pas: zavetje in dovolj toplote za hruške in breskev.','Zgornji pas: najtopleje in odcedno, primerno za češnje.'][B],B)
    rows.setdefault(rr,[]).append(y)
# grid candidates
cand=[(x0+i*0.5,z0-j*0.5) for i in range(2*nx) for j in range(2*ny)]
cand=[c for c in cand if inside(c[0],c[1],P)]
def near(x,z,L,dmin): return any(math.hypot(x-q[0],z-q[1])<dmin for q in L)
# hedge first: boundary on upper third or western side
hedge=[]
for k in range(len(P)-1):
    (xa,za),(xb,zb)=P[k],P[k+1]; L=math.hypot(xb-xa,zb-za); n=int(L/2.2)
    nxo,nzo=(zb-za)/L,-(xb-xa)/L  # one normal
    for s in range(1,n):
        x=xa+(xb-xa)*s/n; z=za+(zb-za)*s/n
        for sg in (1,-1):
            px,pz=x+sg*nxo*1.2,z+sg*nzo*1.2
            if inside(px,pz,P): break
        y=h(px,pz)+FL
        west = (sg*nxo)>0.5  # inward normal pointing +x => west boundary
        if (y>t2-3 or west) and not inside(px,pz,Z) and bd(px,pz,Z)>=3 and not near(px,pz,[(c[0],c[1]) for c in canopy],3.5) and not near(px,pz,hedge,2.0):
            hedge.append((px,pz))
HS=['Leska','Dren','Šipek','Črni bezeg','Rakitovec']
for i,(x,z) in enumerate(hedge): add('hedge',HS[i%5],x,z,'Živa meja na zgornjem in zahodnem robu: zavetje pred vetrom, hrana za ptice in opraševalce.',band(h(x,z)+FL))
cxz=[(c[0],c[1]) for c in canopy]
low=[]; li={0:0,1:0,2:0}
for x,z in cand:
    if okb(x,z,3.0) and not near(x,z,cxz,6.5) and not near(x,z,low,6.0) and not near(x,z,hedge,3.0):
        low.append((x,z)); B=band(h(x,z)+FL); s=LOW[B][li[B]%4]; li[B]+=1
        add('low',s,x,z,'Dušikovec: veže dušik iz zraka in gnoji sosednja drevesa.' if s in('Sibirska akacija','Goumi') else 'Nizko drevo v vrzeli med krošnjami visokih dreves.',B)
shr=[]; si=[0,0]
for x,z in cand:
    if okb(x,z,1.6) and not near(x,z,cxz,4.6) and not near(x,z,low,3.2) and not near(x,z,shr,2.6) and not near(x,z,hedge,2.4):
        dmin=min(math.hypot(x-q[0],z-q[1]) for q in cxz)
        north=any(math.hypot(x-q[0],z-q[1])<6.5 and z<q[1] for q in cxz)
        if dmin<4.9 or north: L=['Črni ribez','Rdeči ribez','Josta','Kosmulja']; s=L[si[0]%4]; si[0]+=1; why='Polsenca ob drevesu ali severno od njega: ribez in kosmulja jo prenašata.'
        else: L=['Aronija','Malina']; s=L[si[1]%2]; si[1]+=1; why='Sončna vrzel: aronija in malina potrebujeta sonce.'
        shr.append((x,z)); add('shrub',s,x,z,why,band(h(x,z)+FL))
# guilds
guild=[]
for x,z in cxz:
    for k in range(4):
        an=k*math.pi/2+0.4; guild.append(['Gabez',x+1.8*math.cos(an),z+1.8*math.sin(an)])
    for k in range(10):
        an=k*2*math.pi/10; guild.append(['Narcise' if k%2 else 'Česen',x+3.8*math.cos(an),z+3.8*math.sin(an)])
    for k,nm in enumerate(['Bela detelja','Rman','Boraga']):
        an=math.pi/2+(k-1)*0.6; guild.append([nm,x+2.8*math.cos(an),z+2.8*math.sin(an)])  # +z = south
gd=[[g[0],round(g[1],2),round(h(g[1],g[2]),2),round(g[2],2)] for g in guild if inside(g[1],g[2],P) and bd(g[1],g[2],P)>0.6]
# swales via marching squares at row mean +1.2
sw=[]
def ms(L):
    segs=[]
    for j in range(ny-1):
        for i in range(nx-1):
            v=[hg(i,j)+FL,hg(i+1,j)+FL,hg(i+1,j+1)+FL,hg(i,j+1)+FL]; Q=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)]; pp=[]
            for e in range(4):
                p,q=v[e],v[(e+1)%4]
                if (p<L)!=(q<L):
                    t=(L-p)/(q-p); gi=Q[e][0]+(Q[(e+1)%4][0]-Q[e][0])*t; gj=Q[e][1]+(Q[(e+1)%4][1]-Q[e][1])*t; pp.append((x0+gi,z0-gj))
            if len(pp)>=2: segs.append((pp[0],pp[1]))
    return segs
for rr,ys in rows.items():
    L=sum(ys)/len(ys)+1.2; segs=[]
    for a_,b_ in ms(L):
        mx,mz=(a_[0]+b_[0])/2,(a_[1]+b_[1])/2
        if inside(mx,mz,P) and bd(mx,mz,P)>1.2 and not inside(mx,mz,Z) and bd(mx,mz,Z)>3 and not near(mx,mz,cxz,1.5):
            segs.append([[round(a_[0],2),round(L-FL+0.05,2),round(a_[1],2)],[round(b_[0],2),round(L-FL+0.05,2),round(b_[1],2)]])
    if segs: sw.append(dict(L=round(L,1),s=segs))
# herbs
herbs=[]
WET=['Drobnjak','Melisa','Peteršilj','Luštrek','Koper','Meta (v koritu)']; DRY=['Sivka','Žajbelj','Timijan','Origano','Šetraj','Rožmarin']
wi=0
for s_ in sw:
    for k,(A_,B_) in enumerate(s_['s']):
        if k%6: continue
        mx,mz=(A_[0]+B_[0])/2,(A_[2]+B_[2])/2
        # uphill = -dv
        px,pz=mx-dv[0]*1.2,mz-dv[1]*1.2
        if okb(px,pz,1.0) and not near(px,pz,herbs,1.5) and not near(px,pz,shr,1.0):
            herbs.append((px,pz)); add('herb',WET[wi%6],px,pz,'Vlažna gredica tik nad jarkom, kjer se zadržuje voda.',band(h(px,pz)+FL)); wi+=1
di=0
for i in range(0,2*nx,3):
    for j in range(0,2*ny,3):
        x,z=x0+i*0.5+0.3,z0-j*0.5
        if (i//3+j//3)%2: continue
        if okb(x,z,1.0) and not near(x,z,cxz,4.2) and not near(x,z,low,2.4) and not near(x,z,shr,1.4) and not near(x,z,hedge,1.6) and not near(x,z,herbs,1.6):
            herbs.append((x,z)); s=DRY[di%6]; di+=1
            add('herb',s,x,z,'Suha sončna vrzel: sredozemske začimbnice.'+(' Na tej višini jo pozimi zaščiti.' if s=='Rožmarin' else ''),band(h(x,z)+FL))
from collections import Counter
C=Counter((p['k'],p['sp']) for p in plants)
stats=dict(area=round(area),hmin=round(hmin,1),hmax=round(hmax,1),slope=round(slope*100),deg=round(math.degrees(math.atan(slope))),az=round(azd),t1=round(t1),t2=round(t2),guild=len(gd),swales=len(sw),
           count={k:sum(v for (kk,_),v in C.items() if kk==k) for k in ['canopy','low','shrub','hedge','herb']})
out=dict(stats=stats,plants=plants,guild=gd,swales=sw)
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,separators=(',',':'))
print(stats); print(sorted(C.items()))
