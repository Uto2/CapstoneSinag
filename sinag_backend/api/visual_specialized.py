"""Bounded specialized visual formats; all measurements use explicit units."""
from .visual_contract import keys, num, seq, ident

SOLIDS={'cylinder':['radius','height'],'square_pyramid':['width','height'],'rectangular_pyramid':['width','depth','height'],'cone':['radius','height'],'sphere':['radius']}
NETS=['cylinder_rect_circles','square_pyramid_cross','rectangular_pyramid_cross','cone_sector_circle','no_planar_net']
def label(x):return isinstance(x,str) and 0<len(x)<=40
def positive(x):return num(x) and x>0
def degrees(x):return num(x) and 0<=x<=360
def probability(x):return num(x) and 0<=x<=1
def branches(rows):
    if not seq(rows,lambda b:keys(b,['id','parent','label','probability']) and ident(b['id']) and (b['parent'] is None or ident(b['parent'])) and label(b['label']) and probability(b['probability']),1,39):return False
    depths={}
    for b in rows:
        if b['id'] in depths or b['parent'] is not None and b['parent'] not in depths:return False
        d=1 if b['parent'] is None else depths[b['parent']]+1
        if d>4:return False
        depths[b['id']]=d
    return True

def answer(kind,x):
    if kind=='arc':return keys(x,['start_degrees','sweep_degrees','radius','length']) and degrees(x['start_degrees']) and degrees(x['sweep_degrees']) and positive(x['radius']) and num(x['length']) and x['length']>=0
    if kind=='sector':return keys(x,['radius','sweep_degrees','area']) and positive(x['radius']) and degrees(x['sweep_degrees']) and num(x['area']) and x['area']>=0
    if kind=='trig_ratio':return keys(x,['ratio','opposite','adjacent','value']) and x['ratio'] in ['sin','cos','tan'] and positive(x['opposite']) and positive(x['adjacent']) and num(x['value'])
    if kind=='tree_outcomes':
        if not keys(x,['branches','outcomes']) or not branches(x['branches']) or not seq(x['outcomes'],lambda o:keys(o,['path','probability']) and seq(o['path'],ident,1,4) and probability(o['probability']),0,39):return False
        by={b['id']:b for b in x['branches']};seen=set()
        for o in x['outcomes']:
            path='/'.join(o['path'])
            if path in seen:return False
            seen.add(path)
            if not all(v in by and by[v]['parent']==(o['path'][i-1] if i else None) for i,v in enumerate(o['path'])) or any(b['parent']==o['path'][-1] for b in x['branches']):return False
        return True
    if kind=='venn_regions':return keys(x,['set_count','regions']) and num(x['set_count']) and x['set_count'] in [2,3] and seq(x['regions'],lambda n:num(n) and int(n)==n and 0<=n<2**x['set_count'],0,8) and len(set(x['regions']))==len(x['regions'])
    if kind=='dimension':return keys(x,['solid','dimensions']) and isinstance(x['solid'],str) and x['solid'] in SOLIDS and keys(x['dimensions'],SOLIDS[x['solid']]) and all(positive(v) for v in x['dimensions'].values())
    if kind=='net_match':return keys(x,['solid','net']) and isinstance(x['solid'],str) and x['solid'] in SOLIDS and x['net'] in NETS
    return False

def config(c):
    fields={'circle':'circle_scene','trig':'trig_scene','tree':'tree','venn':'venn','solid3d':'solid','outcome_grid':'outcome_grid'}
    if any(field in c and c['mode']!=mode for mode,field in fields.items()):return False
    mode=c['mode'];d=c.get(fields.get(mode))
    if mode=='circle':return keys(d,['radius','start_degrees','sweep_degrees','angle_type']) and positive(d['radius']) and d['radius']<=100 and degrees(d['start_degrees']) and degrees(d['sweep_degrees']) and d['angle_type'] in ['central','inscribed']
    if mode=='trig':return keys(d,['opposite','adjacent','scene']) and positive(d['opposite']) and positive(d['adjacent']) and max(d['opposite'],d['adjacent'])<=100 and d['scene'] in ['triangle','elevation','depression']
    if mode=='tree':return keys(d,['branches']) and branches(d['branches'])
    if mode=='venn':return keys(d,['sets','operation']) and seq(d['sets'],label,2,3) and len(set(d['sets']))==len(d['sets']) and d['operation'] in ['union','intersection','complement','difference','conditional','exclusive','custom']
    if mode=='solid3d':return answer('dimension',d) and max(d['dimensions'].values())<=100
    if mode=='outcome_grid':return keys(d,['experiment','row_labels','column_labels','selection']) and d['experiment'] in ['coins','dice','spinner','compound'] and seq(d['row_labels'],label,1,6) and seq(d['column_labels'],label,1,6) and d['selection'] in ['event','frequency']
    return True

def matches(c,x):
    from .visual_contract import answer as valid_answer
    if not valid_answer(c['response_kind'],x):return False
    if c['response_kind']=='angle' and c['mode']=='trig':return 0<x['degrees']<90
    if c['response_kind']=='angle' and c['mode']=='circle' and c['circle_scene']['angle_type']=='inscribed':return x['degrees']<=180
    if c['mode']=='venn':return x['set_count']==len(c['venn']['sets'])
    if c['mode']=='solid3d':return x['solid']==c['solid']['solid']
    if c['mode']=='outcome_grid':
        d=c['outcome_grid']
        return len(x['rows'])==len(d['row_labels']) and all(len(r)==len(d['column_labels']) and all(num(n) and int(n)==n and n>=0 and (d['selection']=='frequency' or n<=1) for n in r) for r in x['rows'])
    return True
