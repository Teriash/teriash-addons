(() => {
  'use strict';
  const B=window.TeriashAddons?.bridge;
  if(!B || window.TeriashItemFrames) return;
  const KEY='teriashAddons.itemFrames.settings';
  const defaults={glow:true,strength:65,radius:5};
  const config={...defaults,...(B.getValue(KEY,{})||{})};
  const clamp=(v,min,max,f)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):f;
  config.strength=clamp(config.strength,0,100,65);config.radius=clamp(config.radius,1,10,5);
  const sprite='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMAAAAAgCAYAAABEmHeFAAAEIElEQVR4nO2cwUvbUBzHfyYrPWQpWnQVRIU5evIqjOJBEWEHD4VdSnevf8M2dhL1b6j3iYcNethpInoYJeDVU5kD5wS7SRWzHKQk3WF94fny0mrML32J7wtFsDSfhvf9/vIayHcIBFOllOlgHn9r53qo1/uZ+Qoq//rbVk/+TDmLyj/ebvXkl0bLqPydi+2e/Eo2h7v+reYt/hNM2H1VKWU61fUxbEzHLwSZ+Urn2ZsqOt8vBDPlbGduYwKd7xeC0mi5sza5ic73C0Elm+tUJ2bQ+XQIhAmAa/7nTz3vNfYuXwc5Zn5p5DP7v+o6AHBCQMyvz3mP0/rSCMTPruQ9fIAqACcExPzT08OeTxztNwPxZxdzXv4GAHBCQMz/YmTK85Hd84NA/OXxBQ9/DTYBOCFwzT886jlOo3kabP1zk971///HDUHPy1FUos3f2LssmpbzEoOja4qRXxqpwY+/sPr+j7sdos3f+tIoOjcmCl9J60Z2JV8zDwF+f1x1t0O0+Y/2m8U20vmnNMWYXczVTk6u4PDdmbsdos2/e35QtGwLha+pmrE8vlD7fvkTPpy+dbdDtPkbzdOi6dg466+oRj43WYOrC1g9O4atVnNo4AHgmV/XlDoGy7ScAhuCnV8lYM2vpHUUvnNjFtgQjE19Atb8KaTzb1tOgQ3B3NdXwJpfUzUUvmVbBTYEGWcPWPPrioqz/o5dYEMgzBYIAIAyv41xfF1T6qblFPzep8yPwlfSet25MX35lPlR+ClNqbd7nD9lfhS+pmp1y7Z8+ZT5cdZfUeumY9/iCxUARk7Ix1MkX/JZiRwAgPAmgSr5ks+T6AEAePgkuO/kkfxHxH/olwtNfW512gFfd2b1udUZKp/H6nOrM1Q+j9XnVmeofB6rz63OcNefYsXhCkB030kQdrglP4H8OAUA4O57wqB7Tsl/ZPy4BQCg/yTA3tZJfoL4cQwAgP8kwJo8kp9QflwDAOCdBFH/oJf8BPCFuQsUUD1/7Uu+5PdT3AMgJfUgxXkLBBDdnlPyE8qPcwAGffWS/ATw4xqA2E8eyReDH8cAJGLySL4Y/LgFIDGTR/LF4McpAImaPJIvBn/QJ+WK9wA7JTXg684s/gPsOHwei/sAOxKfx+I9wI7F57F4D7Bj8WlWHK4Agw6p5CeYL3oAErfnlHyx+CIHINGTR/LF4A/6JG9J1xSj29oQdM/X80VqUfz4Slo3uq0NKHxSi+LHT2mK0UY8f1KL4sfXVM3otjag8Ektih9fV1Sj29qAs/7dWhSaOfBeIABZjCWLsR5xMRZRVNWIrPmJoqpGZM1PFFU1Imt+oqiqEVnzE0VVjUibH0CQKwBRFOW4PPMTRVGOyzM/URTluDzzE0VRjsszP1EU5bi0+QEECwCArEeX9ejR1qP/A4VM5tDjWSHlAAAAAElFTkSuQmCC';
  const selector='html body div.highlight.h-exist';
  const colors=['','255,221,35','36,151,255','88,224,45','219,49,225','255,45,58'];
  const style=document.createElement('style');style.id='ta-item-frames-css';document.head.append(style);
  let panel=null;
  function shadow(i){return config.glow&&config.strength&&colors[i]?`0 0 ${config.radius}px 1px rgba(${colors[i]},${config.strength/100})`:'none'}
  function apply(){style.textContent=`${selector}{background-image:url("${sprite}")!important;background-size:192px 32px!important;background-repeat:repeat-x!important}
  ${selector}[data-ta-if-slot]{box-shadow:var(--ta-if-shadow,none)!important}
  #ta-if-settings{position:fixed;top:110px;left:110px;z-index:2147483000;width:310px;max-width:90vw;background:#111b20;color:#e9f4f4;border:1px solid #267784;border-radius:12px;padding:16px;font:13px Arial,sans-serif;box-shadow:0 12px 35px #000a;box-sizing:border-box}
  #ta-if-settings .if-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0}
  #ta-if-settings button{background:#18333b;color:#e8ffff;border:1px solid #397782;border-radius:6px;padding:7px;cursor:pointer}
  #ta-if-settings input[type=range]{width:120px} #ta-if-settings .if-preview{display:flex;gap:9px;justify-content:center;padding:12px 0}
  #ta-if-settings .if-preview span{display:block;width:32px;height:32px;background-image:url("${sprite}");background-size:192px 32px}`;scan();}
  function scan(){for(const el of document.querySelectorAll(selector)){
    const pos=getComputedStyle(el).backgroundPositionX;
    const offset=/^-?\d+(?:\.\d+)?px$/.test(pos)?parseFloat(pos):pos==='0%'?0:NaN;
    const i=((-offset/32%6)+6)%6;
    const s=shadow(i);if(el.style.getPropertyValue('--ta-if-shadow')!==s)el.style.setProperty('--ta-if-shadow',s);
    if(el.dataset.taIfSlot!==String(i))el.dataset.taIfSlot=String(i);
  }}
  function save(){B.setValue(KEY,{...config});apply();preview()}
  function preview(){if(!panel)return;panel.querySelectorAll('.if-preview span').forEach((el,i)=>{el.style.backgroundPosition=`-${(i+1)*32}px 0`;el.style.boxShadow=shadow(i+1)});}
  function render(){panel.innerHTML=`<div class="if-row"><strong>Ramki przedmiotów</strong><button data-close>×</button></div><div class="if-preview">${'<span></span>'.repeat(5)}</div><label class="if-row">Poświata <input type="checkbox" data-glow ${config.glow?'checked':''}></label><label class="if-row">Intensywność <input type="range" min="0" max="100" value="${config.strength}" data-strength><output>${config.strength}%</output></label><label class="if-row">Zasięg <input type="range" min="1" max="10" value="${config.radius}" data-radius><output>${config.radius} px</output></label><div class="if-row"><button data-reset>Domyślne</button><button data-save>Zapisz</button></div>`;
    panel.querySelector('[data-close]').onclick=closeSettings;panel.querySelector('[data-save]').onclick=save;panel.querySelector('[data-reset]').onclick=()=>{Object.assign(config,defaults);save();render()};panel.querySelector('[data-glow]').onchange=e=>{config.glow=e.target.checked;save()};for(const k of ['strength','radius'])panel.querySelector('[data-'+k+']').oninput=e=>{config[k]=Number(e.target.value);e.target.nextElementSibling.textContent=config[k]+(k==='strength'?'%':' px');save()};preview();}
  function openSettings(){if(panel){closeSettings();return}panel=document.createElement('div');panel.id='ta-if-settings';document.body.append(panel);render()}
  function closeSettings(){panel?.remove();panel=null}
  function destroy(){clearInterval(timer);closeSettings();style.remove();for(const el of document.querySelectorAll('[data-ta-if-slot]')){delete el.dataset.taIfSlot;el.style.removeProperty('--ta-if-shadow')}delete window.TeriashItemFrames}
  window.TeriashItemFrames={openSettings,closeSettings,destroy};apply();const timer=setInterval(scan,500);
})();
