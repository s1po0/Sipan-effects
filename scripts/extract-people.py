"""Extract selected low-poly people from the Sketchfab GLB into a small
standalone GLB (public/models/people.glb):
 - chosen persons only (geometry subset), shared Waldo texture once
 - transformed to Y-up with the person's front toward +Z
 - per-face 'aCategory' attribute baked in:
   0 skin, 1 hair, 2 shirt, 3 pants, 4 shoes, 5 eyes
 - node extras carry eye anchor points (3D spheres are placed there)
Source model: 'Lowpoly People + Waldo' by Loic Norgeot, CC-BY-4.0
https://sketchfab.com/3d-models/lowpoly-people-waldo-9ec7a14729aa490fa712e51c217db0f5
"""
import sys, struct, json, io
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from people_lib import *
import numpy as np
from PIL import Image

# (PEOPLE index, app id, flip detected front?)
CHOSEN=[(3,'waldo',True),(5,'man71',False),(8,'woman215',False),(4,'man226',False),
        (2,'man278',False),(19,'woman210',False),(15,'man161',True),(21,'man66',False)]
# extra Y rotation (deg) applied in transformed space so the person's
# front faces +Z (verified from contact-sheet renders)
ROTY={}  # waldo/man226 keep tf orientation: profile/head-turned poses read best

def tex_med(uvs):
    cols=[sample_tex(u[0],u[1]) for u in uvs]
    return np.median(np.array(cols),axis=0)
def is_peach(c): return c[0]>150 and c[1]>95 and c[2]>70 and c[0]>c[1]>c[2] and (c[0]-c[2])<120
def is_dark(c): return c.max()<35

bin_parts=[]; bufferViews=[]; accessors=[]
def add_buffer(data: bytes):
    off=sum(len(x) for x in bin_parts)
    bin_parts.append(data)
    bufferViews.append({'buffer':0,'byteOffset':off,'byteLength':len(data)})
    return len(bufferViews)-1
def add_accessor(bv_idx, comp_type, typ, count, mn=None, mx=None):
    a={'bufferView':bv_idx,'byteOffset':0,'componentType':comp_type,'count':int(count),'type':typ}
    if mn is not None: a['min']=[float(x) for x in mn]; a['max']=[float(x) for x in mx]
    accessors.append(a); return len(accessors)-1

meshes=[]; nodes=[]
for pi,pid,flip in CHOSEN:
    name,pos,nrm,uv,tris=person_geo(PEOPLE[pi])
    front,_n=detect_front(pos,uv,tris)
    if flip: front=(-front[0],-front[1])
    fx,fy=front; rx,ry=fy,-fx
    mnz,mxz=pos[:,2].min(),pos[:,2].max(); H=mxz-mnz
    center_all=np.median(pos[:,:2],axis=0)
    # ---- category per face (raw space) ----
    cats=[]; areas=[]
    cents=[]; lats=[]
    for t in tris:
        c=pos[t].mean(axis=0); cents.append(c)
        lat=np.hypot(*(c[:2]-center_all)); lats.append(lat)
        n=nrm[t].mean(axis=0); nn=np.linalg.norm(n); n=n/nn if nn>0 else n
        u1=pos[t[1]]-pos[t[0]]; v1=pos[t[2]]-pos[t[0]]
        areas.append(0.5*np.linalg.norm(np.cross(u1,v1)))
    cents=np.array(cents); lats=np.array(lats); areas=np.array(areas)
    maxLat=lats.max() if len(lats) else 1
    head_areas=[areas[i] for i in range(len(tris)) if (cents[i][2]-mnz)/H>0.80]
    medHead=np.median(head_areas) if head_areas else 0.001
    for i,t in enumerate(tris):
        c=cents[i]; h=(c[2]-mnz)/H
        n=nrm[t].mean(axis=0); nn=np.linalg.norm(n); n=n/nn if nn>0 else n
        fd=float(n[0]*fx+n[1]*fy)
        col=tex_med([uv[t[0]],uv[t[1]],uv[t[2]],uv[t].mean(axis=0)])
        lat=lats[i]
        if h>0.80:
            if fd>0.35 and 0.86<h<0.96 and is_dark(col) and areas[i]<0.7*medHead:
                cat=0
            elif n[2]>0.45:
                cat=1
            elif fd>0.30:
                cat=0
            elif fd<-0.25:
                cat=0 if is_peach(col) else 1
            else:
                # side of head: lower half is face/ear skin, upper is hair
                cat=0 if (is_peach(col) or h<0.90) else 1
        elif lat>0.88*maxLat and 0.25<h<0.78 and is_peach(col):
            cat=0  # hands at lateral extremes
        elif h>0.76:
            cat=0 if lat<0.35*maxLat else 2
        elif lat>0.92*maxLat and h<0.50:
            cat=4
        elif h>0.46: cat=2
        elif h>0.10: cat=3
        else: cat=4
        cats.append(cat)
    cats=np.array(cats,dtype=np.float32)
    # ---- transform to Y-up, front +Z (reflection -> reverse winding) ----
    def tf(p):
        return np.stack([p[:,0]*rx+p[:,1]*ry, p[:,2], p[:,0]*fx+p[:,1]*fy],axis=1)
    pos2=tf(pos); nrm2=tf(nrm)
    # recenter x/z at 0, feet at y=0
    pos2[:,0]-=pos2[:,0].mean(); pos2[:,2]-=pos2[:,2].mean(); pos2[:,1]-=mnz
    nrm2=nrm2/np.maximum(np.linalg.norm(nrm2,axis=1,keepdims=True),1e-9)
    _ry=ROTY.get(pid,0)
    if _ry:
        _t=np.radians(_ry); _c,_s=np.cos(_t),np.sin(_t)
        for _arr in (pos2,nrm2):
            _x=_arr[:,0].copy(); _z=_arr[:,2].copy()
            _arr[:,0]=_x*_c+_z*_s; _arr[:,2]=-_x*_s+_z*_c
    # expand soup in reversed winding
    order=np.concatenate([t[::-1] for t in tris])
    P=pos2[order].astype('<f4'); N=nrm2[order].astype('<f4'); U=uv[order].astype('<f4')
    C=np.repeat(cats,3).astype('<f4')
    bvP=add_buffer(P.tobytes()); bvN=add_buffer(N.tobytes()); bvU=add_buffer(U.tobytes()); bvC=add_buffer(C.tobytes())
    aP=add_accessor(bvP,5126,'VEC3',len(P),P.min(axis=0),P.max(axis=0))
    aN=add_accessor(bvN,5126,'VEC3',len(N))
    aU=add_accessor(bvU,5126,'VEC2',len(U),U.min(axis=0),U.max(axis=0))
    aC=add_accessor(bvC,5126,'SCALAR',len(C))
    meshes.append({'name':pid,'primitives':[{'attributes':{'POSITION':aP,'NORMAL':aN,'TEXCOORD_0':aU,'aCategory':aC},'material':0}]})
    # ---- eye anchors (transformed space) ----
    hm=(pos[:,2]-mnz)/H>0.87
    hc=pos[hm][:,:2].mean(axis=0)
    rel=pos[hm][:,:2]-hc
    fext=float(np.max(rel[:,0]*fx+rel[:,1]*fy)); rext=float(np.max(np.abs(rel[:,0]*rx+rel[:,1]*ry)))
    front_pt=hc+np.array([fx,fy])*(fext*0.92)
    def eye(side):
        p_xy=front_pt+(np.array([rx,ry])*(rext*0.36*side))
        # to transformed coords, then apply same recentering as pos2 (x/z mean shifts already applied above? recompute)
        return p_xy
    # transformed-space eye points using tf on synthetic raw points
    def to_tf(xy,z):
        p=np.array([[xy[0],xy[1],z]],dtype=float)
        q=tf(p)[0]
        return q
    eye_z=mnz+0.915*H
    eL=to_tf(eye(+1),eye_z); eR=to_tf(eye(-1),eye_z)
    # apply recentering offsets used for pos2
    offx=float(tf(pos)[:,0].mean()); offz=float(tf(pos)[:,1].mean()) if False else float(tf(pos)[:,2].mean())
    eL[0]-=offx; eL[2]-=offz; eL[1]-=mnz
    eR[0]-=offx; eR[2]-=offz; eR[1]-=mnz
    if _ry:
        for _e in (eL,eR):
            _x,_z=float(_e[0]),float(_e[2])
            _e[0]=_x*_c+_z*_s; _e[2]=-_x*_s+_z*_c
    for _e in (eL,eR):
        _e[0]*=0.85; _e[2]*=0.85
    nodes.append({'name':pid,'mesh':len(meshes)-1,'extras':{'id':pid,'source':name,'height':float(H),
                'eyeL':[float(x) for x in eL],'eyeR':[float(x) for x in eR],
                'eyeRadius':float(0.016*H)}})
    from collections import Counter
    print(pid,'cats',Counter(cats.astype(int).tolist()),'eyeL',[round(float(x),3) for x in eL])
# texture (original PNG bytes from source GLB)
buf=io.BytesIO(); ATLAS.save(buf,'PNG'); png=buf.getvalue()
bvImg=add_buffer(png)
images=[{'bufferView':bvImg,'mimeType':'image/png','name':'waldo_atlas'}]
gltf={
 'asset':{'version':'2.0','generator':'Sipan Effects people extractor','extras':{
   'title':'Lowpoly People + Waldo','author':'Loic Norgeot (Sketchfab)','license':'CC-BY-4.0',
   'source':'https://sketchfab.com/3d-models/lowpoly-people-waldo-9ec7a14729aa490fa712e51c217db0f5'}},
 'scene':0,'scenes':[{'name':'people','nodes':list(range(len(nodes)))}],
 'nodes':nodes,'meshes':meshes,
 'materials':[{'name':'person','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0.0,'roughnessFactor':0.9}}],
 'textures':[{'source':0,'sampler':0}],
 'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}],
 'images':images,'accessors':accessors,'bufferViews':bufferViews,
 'buffers':[{'byteLength':sum(len(x) for x in bin_parts)}],
}
js=json.dumps(gltf).encode('utf-8')
js+=b' '*((4-len(js)%4)%4)
binblob=b''.join(bin_parts); binblob+=b'\x00'*((4-len(binblob)%4)%4)
out=b'glTF'+struct.pack('<II',2,12+8+len(js)+8+len(binblob))
out+=struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(binblob),b'BIN\x00')+binblob
open('public/models/people.glb','wb').write(out)
print('wrote public/models/people.glb', len(out), 'bytes')
