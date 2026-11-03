"""Bounded expression algebra. AST nodes are interpreted, never eval/sympify.
Symbolic polynomials have exact rational coefficients; functions accept constants
only. Unsupported expressions raise ValueError and never fabricate correctness.
"""
import ast
import math
import re
import unicodedata
from fractions import Fraction


def _fraction(value):
    if not math.isfinite(value) or abs(value)>1e12: raise ValueError('Number limit')
    return Fraction(str(value))


def _clean(terms,approx=False):
    terms={k:v for k,v in terms.items() if v}
    if len(terms)>100 or any(len(k)>16 or len(str(v.numerator))>90 or len(str(v.denominator))>90 for k,v in terms.items()): raise ValueError('Expression limit')
    if approx and any(terms): raise ValueError('Use exact coefficients for symbolic expressions')
    return terms,approx


def _add(a,b,sign=1):
    out=dict(a[0])
    for k,v in b[0].items(): out[k]=out.get(k,Fraction(0))+v*sign
    return _clean(out,a[1] or b[1])


def _mul(a,b):
    out={}
    for ka,va in a[0].items():
        for kb,vb in b[0].items():
            k=''.join(sorted(ka+kb));out[k]=out.get(k,Fraction(0))+va*vb
    return _clean(out,a[1] or b[1])


def _constant(x,approx=False): return _clean({'':x},approx)

def _scalar(p):
    if any(p[0]): raise ValueError('Symbolic denominator or function unsupported')
    return p[0].get('',Fraction(0))


def _expression(text,variables):
    if not isinstance(text,str) or not text.strip() or len(text)>128: raise ValueError('Provide 1-128 characters')
    text=unicodedata.normalize('NFKC',text).replace('−','-').replace('×','*').replace('÷','/').replace('≤','<=').replace('≥','>=')
    text=re.sub(r'\bxx\b|(?<=[0-9)])xx(?=[0-9(])','*',text)
    if '**' in text:raise ValueError('Use ^ for powers')
    if not re.fullmatch(r'[0-9a-z+*/^().<>=\s-]+',text): raise ValueError('Unsupported expression')
    text=re.sub(r'(?<![<>=])=(?!=)','==',text).replace('^','**')
    # MathLive/mathjs implicit multiplication, restricted to one-letter variables.
    text=re.sub(r'(\d|\))\s*([xyz(])',r'\1*\2',text)
    text=re.sub(r'(\d|\))\s*(?=pi\b)',r'\1*',text)
    text=re.sub(r'([xyz])\s*(?=[xyz(])',r'\1*',text)
    text=re.sub(r'(\d|\)|[xyz])\s*(?=(sin|cos|tan|sqrt|abs)\()',r'\1*',text)
    try: tree=ast.parse(text.strip(),mode='eval').body
    except (SyntaxError,ValueError): raise ValueError('Unsupported expression') from None
    count=0
    def visit(node,depth=0):
        nonlocal count
        count+=1
        if count>64 or depth>16: raise ValueError('Expression limit')
        if isinstance(node,ast.Constant) and type(node.value) in (int,float):return _constant(_fraction(node.value))
        if isinstance(node,ast.Name):
            if node.id=='pi':return _constant(_fraction(math.pi),True)
            if node.id not in variables:raise ValueError('Unknown variable')
            return {node.id:Fraction(1)},False
        if isinstance(node,ast.UnaryOp) and isinstance(node.op,(ast.USub,ast.UAdd)):
            p=visit(node.operand,depth+1);return _mul(p,_constant(Fraction(-1))) if isinstance(node.op,ast.USub) else p
        if isinstance(node,ast.Call) and isinstance(node.func,ast.Name) and node.func.id in ['sqrt','sin','cos','tan','abs'] and len(node.args)==1 and not node.keywords:
            arg=float(_scalar(visit(node.args[0],depth+1)));name=node.func.id
            if name=='tan' and abs(math.cos(arg))<1e-10:raise ValueError('Undefined tangent')
            try: result=abs(arg) if name=='abs' else getattr(math,name)(arg)
            except (ValueError,OverflowError):raise ValueError('Undefined function') from None
            return _constant(_fraction(result),True)
        if not isinstance(node,ast.BinOp) or not isinstance(node.op,(ast.Add,ast.Sub,ast.Mult,ast.Div,ast.Pow)):raise ValueError('Unsupported operation')
        a,b=visit(node.left,depth+1),visit(node.right,depth+1)
        if isinstance(node.op,ast.Add):return _add(a,b)
        if isinstance(node.op,ast.Sub):return _add(a,b,-1)
        if isinstance(node.op,ast.Mult):return _mul(a,b)
        if isinstance(node.op,ast.Div):return _mul(a,_constant(1/_scalar(b),b[1]))
        power=_scalar(b)
        if power.denominator!=1 or not -8<=power<=8:raise ValueError('Use an integer exponent between -8 and 8')
        result=_constant(Fraction(1))
        for _ in range(abs(int(power))):result=_mul(result,a)
        return _constant(1/_scalar(result),result[1]) if power<0 else result
    if isinstance(tree,ast.Compare) and len(tree.ops)==1 and type(tree.ops[0]) in (ast.Eq,ast.Lt,ast.LtE,ast.Gt,ast.GtE):
        op={ast.Eq:'==',ast.Lt:'<',ast.LtE:'<=',ast.Gt:'>',ast.GtE:'>='}[type(tree.ops[0])]
        poly=_add(visit(tree.left),visit(tree.comparators[0]),-1)
        if poly[0]:
            lead=poly[0][sorted(poly[0],reverse=True)[0]];poly=_mul(poly,_constant(1/lead))
            if lead<0 and op!='==':op={'<':'>','<=':'>=','>':'<','>=':'<='}[op]
        return op,poly
    return 'expression',visit(tree)


def grade_expression(answer,spec):
    if not isinstance(spec,dict) or spec.get('kind')!='expression' or not isinstance(spec.get('expected'),str):raise ValueError('Invalid expression answer specification')
    variables=spec.get('variables',['x','y','z']);tol=spec.get('tolerance',1e-8)
    if not isinstance(variables,list) or len(variables)>3 or any(v not in ['x','y','z'] for v in variables):raise ValueError('Invalid variables')
    if type(tol) not in (float,int) or not math.isfinite(tol) or not 0<=tol<=1e-6:raise ValueError('Invalid tolerance')
    try:
        op,a=_expression(answer,variables);other,b=_expression(spec['expected'],variables)
        if op!=other:return False
        diff=_add(a,b,-1)
        if not diff[0]:return True
        if any(diff[0]):return False
        if not (a[1] or b[1]):return False
        return abs(float(_scalar(diff)))<=tol*max(1,abs(float(_scalar(a))),abs(float(_scalar(b))))
    except (ZeroDivisionError,OverflowError,RecursionError):raise ValueError('Undefined or oversized expression') from None


# Wave 6A geometry compares mathematical objects, not pointer trajectories.
def _line(a):
    p,q=a.get('points',[[0,a.get('intercept',0)],[1,a.get('slope',0)+a.get('intercept',0)]])
    A,B,C=p[1]-q[1],q[0]-p[0],p[0]*q[1]-q[0]*p[1]
    n=math.hypot(A,B)
    if n<1e-9:raise ValueError('Degenerate line')
    A,B,C=A/n,B/n,C/n
    if (A<0 if abs(A)>1e-12 else B<0):A,B,C=-A,-B,-C
    return [A,B,C]


def _parabola(a):
    if 'coefficients' in a:return a['coefficients']
    h,k=a['vertex'];x,y=a['point'];v=(y-k)/(x-h)**2
    return [v,-2*v*h,v*h*h+k]


def _polygon(v):
    if abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(v,v[1:]+v[:1])))<1e-9:raise ValueError('Degenerate polygon')
    def cross(a,b,c):return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    for i in range(len(v)):
        for j in range(i+2,len(v)):
            if i==0 and j==len(v)-1:continue
            a,b,c,d=v[i],v[(i+1)%len(v)],v[j],v[(j+1)%len(v)]
            if cross(a,b,c)*cross(a,b,d)<=0 and cross(c,d,a)*cross(c,d,b)<=0 and all(max(min(a[k],b[k]),min(c[k],d[k]))<=min(max(a[k],b[k]),max(c[k],d[k])) for k in [0,1]):raise ValueError('Self-intersecting polygon')


def _intervals(a):
    out=[]
    for r in sorted((dict(r) for r in a['intervals']),key=lambda r:-math.inf if r['low'] is None else r['low']):
        last=out[-1] if out else None
        if last and (last['high'] is None or r['low'] is None or r['low']<last['high'] or r['low']==last['high'] and (r['low_closed'] or last['high_closed'])):
            if last['high'] is not None and (r['high'] is None or r['high']>last['high']):last['high'],last['high_closed']=r['high'],r['high_closed']
            elif r['high']==last['high']:last['high_closed']=last['high_closed'] or r['high_closed']
        else:out.append(r)
    return out


def parse_visual_answer(value,kind):
    import json
    from .visual_contract import answer
    if isinstance(value,str):
        if len(value)>8192:raise ValueError('Visual answer too long')
        try:value=json.loads(value)
        except (ValueError,RecursionError):raise ValueError('Use the labeled numeric controls or valid answer JSON') from None
    try:valid=answer(kind,value)
    except (TypeError,KeyError):valid=False
    if not valid:raise ValueError('Invalid visual answer')
    if len(json.dumps(value,separators=(',',':'),allow_nan=False))>8192:raise ValueError('Visual answer too long')
    if kind=='polygon':_polygon(value['vertices'])
    return value


def grade_visual(answer,spec):
    if isinstance(spec,dict) and spec.get('kind')=='expression':return grade_expression(answer,spec)
    if not isinstance(spec,dict) or set(spec)-{'kind','expected','tolerance'}:raise ValueError('Invalid visual answer specification')
    kind=spec.get('kind');tol=spec.get('tolerance',1 if kind=='angle' else .01)
    if type(tol) not in (int,float) or not math.isfinite(tol) or not 0<=tol<=(5 if kind=='angle' else .1):raise ValueError('Invalid tolerance')
    a,b=parse_visual_answer(answer,kind),parse_visual_answer(spec.get('expected'),kind)
    def near(x,y):return abs(x-y)<=tol+1e-12
    def vector(x,y):return len(x)==len(y) and all(near(v,w) for v,w in zip(x,y))
    def points(x,y):return len(x)==len(y) and all(vector(v,w) for v,w in zip(x,y))
    if kind=='arc':return near(min(abs(a['start_degrees']-b['start_degrees']),360-abs(a['start_degrees']-b['start_degrees'])),0) and all(near(a[k],b[k]) for k in ['sweep_degrees','radius','length'])
    if kind=='sector':return all(near(a[k],b[k]) for k in ['radius','sweep_degrees','area'])
    if kind=='trig_ratio':return a['ratio']==b['ratio'] and near(a['opposite']/a['adjacent'],b['opposite']/b['adjacent']) and near(a['value'],b['value'])
    if kind=='venn_regions':return a['set_count']==b['set_count'] and sorted(a['regions'])==sorted(b['regions'])
    if kind=='dimension':return a['solid']==b['solid'] and all(near(a['dimensions'][k],b['dimensions'][k]) for k in b['dimensions'])
    if kind=='net_match':return a['solid']==b['solid'] and a['net']==b['net']
    if kind=='tree_outcomes':
        by={r['id']:r for r in b['branches']};paths={tuple(r['path']):r for r in b['outcomes']}
        return len(a['branches'])==len(b['branches']) and all(r['id'] in by and r['parent']==by[r['id']]['parent'] and r['label']==by[r['id']]['label'] and near(r['probability'],by[r['id']]['probability']) for r in a['branches']) and len(a['outcomes'])==len(b['outcomes']) and all(tuple(r['path']) in paths and near(r['probability'],paths[tuple(r['path'])]['probability']) for r in a['outcomes'])
    if kind in ['point','intersection']:return vector(a['point'],b['point'])
    if kind=='line':return vector(_line(a),_line(b))
    if kind=='parabola':return vector(_parabola(a),_parabola(b))
    if kind=='circle':return vector(a['center'],b['center']) and near(a['radius'],b['radius'])
    if kind=='region':return vector(_line(a['line']),_line(b['line'])) and a['side']==b['side'] and a['closed']==b['closed']
    if kind=='transform':return points(a['points'],b['points'])
    if kind=='angle':return near(a['degrees'],b['degrees'])
    if kind=='polygon':return len(a['vertices'])==len(b['vertices']) and any(points(a['vertices'],v[i:]+v[:i]) for v in [b['vertices'],list(reversed(b['vertices']))] for i in range(len(v)))
    if kind=='construction':return a['tool']==b['tool'] and vector(_line(a['line']),_line(b['line']))
    if kind=='congruence':return a['criterion']==b['criterion'] and near(a['scale'],b['scale']) and sorted(a['pairs'])==sorted(b['pairs'])
    if kind in ['value_read','point1d']:return near(a['value'],b['value'])
    if kind=='chart_complete':return vector(a['values'],b['values'])
    if kind=='table_cells':return len(a['rows'])==len(b['rows']) and all(vector(r,s) for r,s in zip(a['rows'],b['rows']))
    if kind=='interval':
        x,y=_intervals(a),_intervals(b)
        return len(x)==len(y) and all(all((r[k]==s[k] if r[k] is None or s[k] is None else near(r[k],s[k])) for k in ['low','high']) and r['low_closed']==s['low_closed'] and r['high_closed']==s['high_closed'] for r,s in zip(x,y))
    raise ValueError('Unsupported visual kind')
