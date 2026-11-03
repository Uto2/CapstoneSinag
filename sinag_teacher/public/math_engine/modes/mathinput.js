(function(){'use strict';
 const layouts={basic:['+','-','\\times','\\div','=','(',')'],fractions:['\\frac{#0}{#?}','/','\\frac{1}{2}','+','-'],exponents_radicals:['#0^{#?}','\\sqrt{#0}'],inequalities:['<','>','\\le','\\ge','='],trigonometry:['\\sin(#0)','\\cos(#0)','\\tan(#0)','\\pi'],scientific_notation:['#0\\times10^{#?}','10^{#0}','.','-']};
 // An opaque sandbox has origin 'null'; suppress MathLive's parent-window proxy.
 // Mount the documented local keyboard before constructing any math field.
 if(window!==window.top&&window.MathLive){Object.defineProperty(window,'mathVirtualKeyboard',{value:null,configurable:true});window.MathLive.initVirtualKeyboardInCurrentBrowsingContext();}
 window.SINAGMathInput=function(root,send){
  let field,config,stepKey='',readOnly=true,timer,plain,preview;
  function snapshot(){const latex=field?field.value:plain.value,asciiMath=(field?field.getValue('ascii-math'):plain.value).trim();return {stepKey,latex,asciiMath};}
  function changed(){const s=snapshot();if(!window.SINAGProtocol.state(s)){send('ERROR',{code:'INPUT_LIMIT',message:'Use a shorter supported expression.'});return;}if(field)try{window.katex.render(s.latex,preview,{trust:false,maxSize:10,maxExpand:500,strict:'warn',throwOnError:false});}catch{preview.textContent='Use the plain input if notation is unavailable.';}send('MATH_INPUT',s);clearTimeout(timer);timer=setTimeout(()=>send('STATE_CHANGED',s),150);}
  function init(p){clearTimeout(timer);if(window.mathVirtualKeyboard)window.mathVirtualKeyboard.hide();config=p.config;stepKey=p.stepKey;readOnly=p.readOnly||!!config.readonly;root.replaceChildren();
   const label=document.createElement('label');label.textContent=config.accessibility.alt_text;root.append(label);
   preview=document.createElement('div');preview.id='preview';
   field=null;plain=null;
   if(window.MathfieldElement){
    window.MathfieldElement.fontsDirectory='../fonts';window.MathfieldElement.soundsDirectory=null;window.MathfieldElement.keypressSound=null;window.MathfieldElement.plonkSound=null;
    window.MathfieldElement.openUrl=()=>{};
    field=new window.MathfieldElement();field.setAttribute('aria-label',config.accessibility.alt_text);field.mathVirtualKeyboardPolicy=window===window.top?'manual':'sandboxed';field.readOnly=readOnly;field.smartMode=false;field.smartFence=false;
    field.addEventListener('input',changed);root.append(field);
    const keyboard=window.mathVirtualKeyboard;keyboard.container=document.getElementById('keyboard');
    keyboard.layouts=[{label:'SINAG',rows:[['7','8','9','[backspace]'],['4','5','6','[left]'],['1','2','3','[right]'],['0','.','x','y'],layouts[config.keypad_layout||'basic'].map(latex=>({latex}))]}];
    const button=document.createElement('button');button.textContent='Math keypad';button.disabled=readOnly;button.onclick=()=>{field.focus();keyboard.visible=!keyboard.visible;};root.append(button);
   }else{plain=document.createElement('input');plain.type='text';plain.inputMode='decimal';plain.maxLength=128;plain.readOnly=readOnly;plain.setAttribute('aria-label',config.accessibility.alt_text);plain.addEventListener('input',changed);root.append(plain);}
   root.append(preview);
  }
  return {init,state(s){if(s.stepKey!==stepKey)return;if(field)field.setValue(s.latex||s.asciiMath,{silenceNotifications:true});else plain.value=s.asciiMath;},readonly(value){readOnly=value;if(field)field.readOnly=value;if(plain)plain.readOnly=value;},answer(){const s=snapshot();send('ANSWER',{stepKey,kind:'expression',expression:s.asciiMath});},reset(){this.state({stepKey,latex:'',asciiMath:''});changed();},destroy(){clearTimeout(timer);if(window.mathVirtualKeyboard)window.mathVirtualKeyboard.hide();root.replaceChildren();}};
 };})();
