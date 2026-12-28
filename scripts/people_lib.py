import struct, json, io
import numpy as np
from PIL import Image
import os
_HERE=os.path.dirname(os.path.abspath(__file__))
P=os.environ.get('WALDO_GLB', os.path.join(_HERE,'..','dropbox','lowpoly_people__waldo.glb'))
d=open(P,'rb').read()
off=12; chunks={}
while off<len(d):
    cl,ct=struct.unpack('<I4s',d[off:off+8]); chunks[ct.decode()]=d[off+8:off+8+cl]; off+=8+cl
G=json.loads(chunks['JSON']); BIN=chunks['BIN\x00']
_bvi=G['bufferViews'][G['images'][0]['bufferView']]
ATLAS=Image.open(io.BytesIO(BIN[_bvi.get('byteOffset',0):_bvi.get('byteOffset',0)+_bvi['byteLength']])).convert('RGB')
TEX=np.asarray(ATLAS).astype(np.float32); TH,TW=TEX.shape[0],TEX.shape[1]
def acc(i):
    a=G['accessors'][i]; b=G['bufferViews'][a['bufferView']]
    o=b.get('byteOffset',0)+a.get('byteOffset',0)
    comp={5126:'f',5123:'H',5125:'I'}[a['componentType']]; nc={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
    dt={'f':'<f4','H':'<u2','I':'<u4'}[comp]
    return np.frombuffer(BIN,dt,count=a['count']*nc,offset=o).reshape(a['count'],nc).astype(np.float64) if dt=='<f4' else np.frombuffer(BIN,dt,count=a['count']*nc,offset=o).reshape(a['count'],nc)
PEOPLE=G['nodes'][2]['children'][1:]
def person_geo(ci):
    node=G['nodes'][ci]; child=node['children'][0]
    prim=G['meshes'][G['nodes'][child]['mesh']]['primitives'][0]
    pos=acc(prim['attributes']['POSITION']); nrm=acc(prim['attributes']['NORMAL']); uv=acc(prim['attributes']['TEXCOORD_0'])
    idx=acc(prim['indices']).ravel() if 'indices' in prim else np.arange(len(pos))
    return node['name'], pos, nrm, uv, idx.reshape(-1,3)
def sample_tex(u,v):
    return TEX[min(TH-1,max(0,int(v*TH))),min(TW-1,max(0,int(u*TW)))]
def peach(c):
    r,g,b=c
    return r>150 and g>95 and b>70 and r>g>b and (r-b)<110
def detect_front(pos,uv,tris):
    mnz,mxz=pos[:,2].min(),pos[:,2].max()
    # head center from verts h>0.85
    hm=(pos[:,2]-mnz)/(mxz-mnz)>0.85
    if hm.sum()<5: return (0,1),0
    hc=pos[hm][:,:2].mean(axis=0)
    dirs=[]
    for t in tris:
        c=pos[t].mean(axis=0); h=(c[2]-mnz)/(mxz-mnz)
        if h<0.80: continue
        cu,cv=uv[t].mean(axis=0)
        if peach(sample_tex(cu,cv)):
            v=c[:2]-hc
            if np.linalg.norm(v)>0.01: dirs.append(v/np.linalg.norm(v))
    if len(dirs)>=2:
        m=np.mean(dirs,axis=0); n=np.linalg.norm(m)
        if n>0.3: return tuple(m/n), len(dirs)
    # fallback: toes - bottom faces farthest from bottom centroid
    bm=(pos[:,2]-mnz)/(mxz-mnz)<0.08
    if bm.sum()>=3:
        bc=pos[bm][:,:2].mean(axis=0)
        best=None; bd=0
        for t in tris:
            c=pos[t].mean(axis=0); h=(c[2]-mnz)/(mxz-mnz)
            if h>0.08: continue
            v=c[:2]-bc; dd=np.linalg.norm(v)
            if dd>bd: bd=dd; best=v
        if best is not None and bd>0.02: return tuple(best/bd), 0
    return (0,1),0
def render_front(ci,size=330,front=None):
    name,pos,nrm,uv,tris=person_geo(ci)
    if front is None: front,_=detect_front(pos,uv,tris)
    fx,fy=front; rx,ry=fy,-fx  # screen right
    mnz,mxz=pos[:,2].min(),pos[:,2].max()
    scr=np.stack([pos[:,0]*rx+pos[:,1]*ry, pos[:,2]],axis=1)
    dep=pos[:,0]*fx+pos[:,1]*fy
    mnx,mxx=scr[:,0].min(),scr[:,0].max()
    sc=min(size/max(mxx-mnx,1e-6),size/max(mxz-mnz,1e-6))
    P=np.stack([(scr[:,0]-mnx)*sc, size-(pos[:,2]-mnz)*sc, dep],axis=1)
    img=np.full((size,size,3),244,np.float32); zbuf=np.full((size,size),-1e18,np.float32)
    for t in tris:
        pp=P[t]; u=uv[t]
        # visible if facing front dir: normal horizontal dot front + normal.z up component any
        n=nrm[t].mean(axis=0)
        facing=n[0]*fx+n[1]*fy
        if facing<=0 and n[2]<=0.2: continue
        minx=max(0,int(pp[:,0].min())); maxx=min(size-1,int(pp[:,0].max())+1)
        miny=max(0,int(pp[:,1].min())); maxy=min(size-1,int(pp[:,1].max())+1)
        if maxx<minx or maxy<miny: continue
        xs,ys=np.meshgrid(np.arange(minx,maxx+1),np.arange(miny,maxy+1))
        v0=pp[1]-pp[0]; v1=pp[2]-pp[0]; v2=np.stack([xs-pp[0,0],ys-pp[0,1]],axis=-1)
        den=v0[0]*v1[1]-v1[0]*v0[1]
        if abs(den)<1e-9: continue
        a=(v2[...,0]*v1[1]-v1[0]*v2[...,1])/den; b=(v0[0]*v2[...,1]-v2[...,0]*v0[1])/den; c=1-a-b
        m=(a>=-0.01)&(b>=-0.01)&(c>=-0.01)
        if not m.any(): continue
        depth=c*pp[0,2]+a*pp[1,2]+b*pp[2,2]
        sub_z=zbuf[miny:maxy+1,minx:maxx+1]; upd=m&(depth>sub_z)
        if not upd.any(): continue
        uu=(c*u[0,0]+a*u[1,0]+b*u[2,0]); vv=(c*u[0,1]+a*u[1,1]+b*u[2,1])
        tx=np.clip((uu*TW).astype(int),0,TW-1); ty=np.clip((vv*TH).astype(int),0,TH-1)
        img[miny:maxy+1,minx:maxx+1][upd]=TEX[ty,tx][upd]
        sub_z[upd]=depth[upd]
    return Image.fromarray(np.clip(img,0,255).astype('uint8')), front
