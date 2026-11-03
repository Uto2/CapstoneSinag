"""Bounded Wave 6 presentation and structured answer contracts."""
import math
import re
KINDS={'cartesian':['point','line','parabola','circle','region','transform','intersection'],'geometry':['angle','polygon','construction','congruence'],'chart':['value_read','chart_complete'],'stem_leaf':['table_cells'],'number_line':['point1d','interval']}
TOOLS={'cartesian':['point','line','circle','shade_region','toggle_boundary','transform_handle','drag_vertex'],'geometry':['point','line','segment','ray','polygon','protractor','compass','drag_vertex'],'chart':[],'stem_leaf':[],'number_line':['point','drag_vertex','toggle_boundary']}
KINDS.update(circle=['arc','angle','sector'],trig=['trig_ratio','angle'],tree=['tree_outcomes'],venn=['venn_regions'],solid3d=['dimension','net_match'],outcome_grid=['table_cells'])
TOOLS.update(circle=['drag_vertex','chord','secant','tangent'],trig=['drag_vertex','special_triangle'],tree=['add_branch','label'],venn=['shade_region'],solid3d=['rotate','unfold'],outcome_grid=[])
CONSTRUCTIONS=['bisector','perpendicular_bisector','parallel','perpendicular']
CRITERIA=['SSS','SAS','ASA','AAS','HL','AA','CPCTC']
def keys(x,allowed,required=None):return isinstance(x,dict) and not set(x)-set(allowed) and set(allowed if required is None else required)<=set(x)
def num(x):return type(x) in (int,float) and math.isfinite(x) and abs(x)<=1e6
def seq(x,check,lo=1,hi=40):return isinstance(x,list) and lo<=len(x)<=hi and all(check(v) for v in x)
def point(x):return seq(x,num,2,2)
def line(x):return bool(keys(x,['points']) and seq(x['points'],point,2,2) and math.dist(*x['points'])>1e-9 or keys(x,['slope','intercept']) and num(x['slope']) and num(x['intercept']))
def ident(x):return isinstance(x,str) and re.fullmatch('[a-z][a-z0-9_]{0,23}',x) is not None
def answer(kind,x):
    if kind in ['point','intersection']:return keys(x,['point']) and point(x['point'])
    if kind=='line':return line(x)
    if kind=='parabola':return bool(keys(x,['coefficients']) and seq(x['coefficients'],num,3,3) and abs(x['coefficients'][0])>1e-9 or keys(x,['vertex','point']) and point(x['vertex']) and point(x['point']) and abs(x['point'][0]-x['vertex'][0])>1e-9 and abs(x['point'][1]-x['vertex'][1])>1e-9)
    if kind=='circle':return keys(x,['center','radius']) and point(x['center']) and num(x['radius']) and x['radius']>0
    if kind=='region':return keys(x,['line','side','closed']) and line(x['line']) and num(x['side']) and x['side'] in [-1,1] and type(x['closed']) is bool
    if kind=='transform':return keys(x,['points']) and seq(x['points'],point,1,10)
    if kind=='angle':return keys(x,['degrees']) and num(x['degrees']) and 0<=x['degrees']<=360
    if kind=='polygon':return keys(x,['vertices']) and seq(x['vertices'],point,3,10) and len({tuple(p) for p in x['vertices']})==len(x['vertices'])
    if kind=='construction':return keys(x,['tool','line']) and x['tool'] in CONSTRUCTIONS and line(x['line'])
    if kind=='congruence':return keys(x,['criterion','pairs','scale']) and x['criterion'] in CRITERIA and num(x['scale']) and x['scale']>0 and seq(x['pairs'],lambda p:seq(p,ident,2,2),1,10) and all(len({p[i] for p in x['pairs']})==len(x['pairs']) for i in [0,1])
    if kind in ['value_read','point1d']:return keys(x,['value']) and num(x['value'])
    if kind=='chart_complete':return keys(x,['values']) and seq(x['values'],num)
    if kind=='table_cells':return keys(x,['rows']) and seq(x['rows'],lambda r:seq(r,num,0,40))
    if kind=='interval':
        def interval(i):return keys(i,['low','high','low_closed','high_closed']) and (i['low'] is None or num(i['low'])) and (i['high'] is None or num(i['high'])) and type(i['low_closed']) is bool and type(i['high_closed']) is bool and (i['low'] is not None or not i['low_closed']) and (i['high'] is not None or not i['high_closed']) and (i['low'] is None or i['high'] is None or i['low']<i['high'] or i['low']==i['high'] and i['low_closed'] and i['high_closed'])
        return keys(x,['intervals']) and seq(x['intervals'],interval,1,8)
    from .visual_specialized import answer as specialized_answer
    return specialized_answer(kind,x)

def function_expression(source):
    if not isinstance(source,str) or not source.strip() or len(source)>120 or not re.fullmatch(r'[0-9x+*/^(). \t-]+',source):raise ValueError('Unsafe function expression')
    tokens=re.findall(r'(?:\d+(?:\.\d*)?|\.\d+)|x|[+*/^()-]',source);at=0;count=0
    def peek():return tokens[at] if at<len(tokens) else None
    def take():
        nonlocal at
        t=peek();at+=1;return t
    def atom(depth):
        nonlocal count
        count+=1
        if count>64 or depth>16:raise ValueError('Expression limit')
        t=take()
        if t in ['+','-']:return (-1 if t=='-' else 1)*power(depth+1)
        if t=='x':return .731
        if t=='(':
            v=total(depth+1)
            if take()!=')':raise ValueError('Parenthesis')
            return v
        if t is None or not re.match(r'^\d|^\.',t):raise ValueError('Number')
        return float(t)
    def power(depth):
        v=atom(depth)
        if peek()=='^':
            take();n=atom(depth+1)
            if n!=int(n) or not -8<=n<=8:raise ValueError('Power limit')
            v=v**n
        return v
    def product(depth):
        v=power(depth)
        while peek() in ['*','/']:
            op=take();r=power(depth+1);v=v*r if op=='*' else v/r
        return v
    def total(depth):
        v=product(depth)
        while peek() in ['+','-']:
            op=take();r=product(depth+1);v=v+r if op=='+' else v-r
        return v
    try:v=total(0)
    except (ZeroDivisionError,OverflowError):raise ValueError('Undefined function') from None
    if at!=len(tokens) or not math.isfinite(v) or abs(v)>1e12:raise ValueError('Undefined function')


def widget(c):
    if not keys(c,['schema_version','mode','response_kind','board','givens','student_tools','readonly','accessibility','initial','chart','table','circle_scene','trig_scene','tree','venn','solid','outcome_grid'],['schema_version','mode','response_kind','accessibility']) or type(c['schema_version']) is not int or c['schema_version']!=1 or c['mode'] not in KINDS or c['response_kind'] not in KINDS[c['mode']]:return False
    a=c['accessibility']
    if not keys(a,['alt_text','numeric_fallback']) or not isinstance(a['alt_text'],str) or not 0<len(a['alt_text'].strip())<=400 or a['numeric_fallback'] is not True:return False
    if 'readonly' in c and type(c['readonly']) is not bool or 'initial' in c and not answer(c['response_kind'],c['initial']):return False
    if 'student_tools' in c and (not seq(c['student_tools'],lambda t:t in TOOLS[c['mode']],0,16) or len(set(c['student_tools']))!=len(c['student_tools'])):return False
    if 'board' in c:
        b=c['board']
        if not keys(b,['bbox','grid','axis','snap_to_grid','snap_size'],[]) or 'bbox' in b and (not seq(b['bbox'],num,4,4) or b['bbox'][0]>=b['bbox'][2] or b['bbox'][1]<=b['bbox'][3]) or any(k in b and type(b[k]) is not bool for k in ['grid','axis','snap_to_grid']) or 'snap_size' in b and (not num(b['snap_size']) or b['snap_size']<=0):return False
    ids={}
    if 'givens' in c:
        if not seq(c['givens'],lambda e:isinstance(e,dict),0,40):return False
        for e in c['givens']:
            if not keys(e,['type','id','coords','refs','expr','label','fixed'],['type','id']) or e['type'] not in ['point','line','segment','ray','circle','polygon','angle','arc','function_graph','label'] or not ident(e['id']) or e['id'] in ids or 'label' in e and (not isinstance(e['label'],str) or len(e['label'])>40) or 'fixed' in e and type(e['fixed']) is not bool:return False
            if e['type'] in ['point','label']:
                if not point(e.get('coords')) or 'refs' in e or 'expr' in e:return False
            elif e['type']=='function_graph':
                try:function_expression(e.get('expr'))
                except (ValueError,TypeError):return False
                if 'coords' in e or 'refs' in e:return False
            else:
                n={'line':2,'segment':2,'ray':2,'circle':2,'angle':3,'arc':3}.get(e['type'])
                if not seq(e.get('refs'),lambda r:isinstance(r,str) and ids.get(r)=='point',n or 3,n or 10) or 'coords' in e or 'expr' in e:return False
            ids[e['id']]=e['type']
    if c['mode']=='chart':
        d=c.get('chart')
        if not keys(d,['type','labels','values','editable','box'],['type','labels','values']) or d['type'] not in ['bar','line','pie','box','histogram','ogive'] or not seq(d['labels'],lambda s:isinstance(s,str) and len(s)<=40) or not seq(d['values'],num) or len(d['labels'])!=len(d['values']) or 'editable' in d and type(d['editable']) is not bool or d['type'] in ['pie','histogram'] and any(v<0 for v in d['values']):return False
        if d['type'] in ['histogram','ogive'] and any(a>b for a,b in zip(d['values'],d['values'][1:])):return False
        if d['type']=='pie' and not any(v>0 for v in d['values']):return False
        if d['type']=='box' and (not seq(d.get('box'),num,5,5) or any(a>b for a,b in zip(d['box'],d['box'][1:]))):return False
    elif 'chart' in c:return False
    if c['mode']=='stem_leaf':
        d=c.get('table')
        if not keys(d,['stems','leaves','key']) or not seq(d['stems'],num) or len(set(d['stems']))!=len(d['stems']) or not seq(d['leaves'],lambda r:seq(r,lambda n:num(n) and int(n)==n and 0<=n<=9,0,40)) or len(d['stems'])!=len(d['leaves']) or not isinstance(d['key'],str) or len(d['key'])>100:return False
    elif 'table' in c:return False
    from .visual_specialized import config, matches
    return config(c) and ('initial' not in c or matches(c,c['initial']))
