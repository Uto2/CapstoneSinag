// Bounded arithmetic only. No evaluation of JavaScript, names, assignments or units.
export function calculate(source: string): number {
  if (!source.trim() || source.length > 128) throw Error('Enter an expression up to 128 characters.');
  if(/\d\s+\d/.test(source))throw Error('Use an operator between numbers.');
  const input=source.replace(/\s/g,'');
  const tokens=input.match(/sqrt|sin|cos|tan|log|ln|pi|e|(?:\d+(?:\.\d*)?|\.\d+)|[()+*/^%-]/g)||[];
  if(tokens.join('')!==input||tokens.length>64)throw Error('Use the calculator keys to enter a valid expression.');
  let at=0;
  const finite=(n:number)=>{if(!Number.isFinite(n)||Math.abs(n)>1e12)throw Error('Result is undefined or outside the supported range.');return n;};
  function atom(depth:number):number {
    if(depth>12)throw Error('Expression is too deeply nested.');
    const t=tokens[at++];
    if(t==='pi')return Math.PI;
    if(t==='e')return Math.E;
    if(['sqrt','sin','cos','tan','log','ln'].includes(t)){if(tokens[at++]!=='(')throw Error(`Use ${t}(number).`);const n=sum(depth+1);if(tokens[at++]!==')')throw Error('Check parentheses.');
      if(t==='sqrt')return finite(Math.sqrt(n));if(t==='log')return finite(Math.log10(n));if(t==='ln')return finite(Math.log(n));
      const radians=n*Math.PI/180;return finite(t==='sin'?Math.sin(radians):t==='cos'?Math.cos(radians):Math.tan(radians));}
    if(t==='('){const n=sum(depth+1);if(tokens[at++]!==')')throw Error('Check parentheses.');return finite(n);}
    if(!t||!/^\d|^\./.test(t))throw Error('A number is missing.');
    return finite(Number(t));
  }
  function power(d:number):number {let n=atom(d);if(tokens[at]==='%'){at++;n/=100;}if(tokens[at]==='^'){at++;const p=unary(d+1);if(Math.abs(p)>12)throw Error('Exponent must be between -12 and 12.');n=finite(Math.pow(n,p));}return n;}
  function unary(d:number):number {if(d>12)throw Error('Expression is too deeply nested.');if(tokens[at]==='+'||tokens[at]==='-'){const sign=tokens[at++];return (sign==='-'?-1:1)*unary(d+1);}return power(d);}
  function product(d:number):number {let n=unary(d);while(tokens[at]==='*'||tokens[at]==='/'){const op=tokens[at++],r=unary(d);n=finite(op==='*'?n*r:n/r);}return n;}
  function sum(d:number):number {let n=product(d);while(tokens[at]==='+'||tokens[at]==='-'){const op=tokens[at++],r=product(d);n=finite(op==='+'?n+r:n-r);}return n;}
  const result=sum(0);if(at!==tokens.length)throw Error('Check the expression. Use * for multiplication.');return finite(result);
}

export function calculatorAllowed(policy:any,owner:string,quest:string,now=Date.now()):boolean {
  const issued=Date.parse(policy?.issued_at),expires=Date.parse(policy?.valid_until);
  return !!owner&&policy?.owner_id===owner&&policy.quest_id===quest&&policy.calculator_enabled===true&&Number.isFinite(issued)&&Number.isFinite(expires)&&issued<=now+30000&&expires>now&&expires-issued<=300000&&expires>issued;
}
