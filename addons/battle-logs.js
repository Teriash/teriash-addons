(() => {
  "use strict";
  const TA=window.TeriashAddons, B=TA?.bridge;
  if(!B || window.TeriashBattleLogs) return;
  const KEY="teriashAddons.battleLogs.settings";
  const defaults={mode:"normal",width:350,height:430,selector:""};
  let config={...defaults,...(B.getValue(KEY,{})||{})};
  let panel=null,target=null,original=null,interval=null,lastLayout="";
  const props=["width","height","translate","--ta-bl-right"];
  const css=document.createElement('style');
  css.id='ta-battle-logs-css';
  css.textContent=`
    .battle-controller.ta-bl-sized .toggle-battle{visibility:hidden!important;pointer-events:none!important}
    .ta-bl-gear{position:absolute;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:0;border:1px solid #536984;border-radius:4px;background:#17243a;color:#e5edf8;font:18px Arial,sans-serif;cursor:pointer;z-index:2}
    .ta-bl-gear:hover{background:#304764}
    .battle-area.ta-bl-area{bottom:var(--ta-bl-bottom)!important}
    #ta-bl-settings{position:fixed;z-index:2147483000;top:110px;left:110px;width:310px;box-sizing:border-box;background:#111b20;color:#e9f4f4;border:1px solid #267784;border-radius:12px;padding:16px;font:13px Arial,sans-serif;box-shadow:0 12px 35px #000a}
    #ta-bl-settings *{box-sizing:border-box}
    #ta-bl-settings .bl-head{display:flex;justify-content:space-between;align-items:center;font-size:16px;font-weight:bold;margin-bottom:13px}
    #ta-bl-settings button,#ta-bl-settings select{background:#18333b;color:#e8ffff;border:1px solid #397782;border-radius:6px;padding:7px;cursor:pointer}
    #ta-bl-settings .bl-row{display:flex;align-items:center;justify-content:space-between;margin:9px 0;gap:10px}
    #ta-bl-settings input{width:90px;background:#091317;color:white;border:1px solid #397782;border-radius:5px;padding:6px}
    #ta-bl-settings .bl-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:14px}
    #ta-bl-settings .bl-note{font-size:11px;color:#9fb8c0;margin-top:12px;line-height:1.5}
    .battle-controller.ta-bl-sized{box-sizing:border-box!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important}
    .battle-controller.ta-bl-sized .battle-content,
    .battle-controller.ta-bl-sized .graphics{box-sizing:border-box!important;width:100%!important;height:100%!important;min-height:0!important;max-height:none!important}
    .battle-controller.ta-bl-sized .battle-content .left-column,
    .battle-controller.ta-bl-sized .battle-content .right-column{position:absolute!important;box-sizing:border-box!important;top:32px!important;bottom:49px!important;height:auto!important;min-height:0!important;max-height:none!important;overflow:hidden!important}
    .battle-controller.ta-bl-sized .battle-content .left-column{left:20px!important;right:calc(var(--ta-bl-right,44px) + 26px)!important;width:auto!important;min-width:0!important;max-width:none!important}
    .battle-controller.ta-bl-sized .battle-content .right-column{left:auto!important;right:20px!important;width:var(--ta-bl-right,44px)!important;min-width:0!important;max-width:none!important}
    .battle-controller.ta-bl-sized :is(.left-column,.right-column) :is(.scroll-wrapper,.scroll-pane){box-sizing:border-box!important;width:100%!important;max-width:100%!important;height:100%!important;min-height:0!important;max-height:100%!important}
    .battle-controller.ta-bl-sized .left-column .battle-msg{box-sizing:border-box!important;width:100%!important;min-width:0!important;max-width:100%!important;white-space:normal!important;overflow-wrap:anywhere!important}
    .battle-controller.ta-bl-sized .right-column .turn-prediction{box-sizing:border-box!important;width:100%!important;max-width:100%!important}
    .battle-controller.ta-bl-sized .right-column .turn-prediction__item{box-sizing:border-box!important;width:100%!important;max-width:100%!important}
    .battle-controller.ta-bl-sized .right-column .turn-prediction__av{flex-shrink:0!important}
    .battle-controller.ta-bl-sized .graphics .divide-wood{left:auto!important;right:calc(var(--ta-bl-right,44px) + 20px)!important;top:32px!important;bottom:49px!important;height:auto!important}
    .battle-controller.ta-bl-sized .graphics .middle-graphic{top:32px!important;bottom:49px!important;height:auto!important}
    .battle-controller.ta-bl-sized .graphics .bottom-graphic{top:auto!important;bottom:0!important}
    .battle-controller.ta-bl-sized .battle-content .buttons-wrapper{bottom:0!important}
    .battle-controller.ta-bl-sized .battle-content .time-wrapper{top:0!important}

  `;
  document.head.appendChild(css);
  // Move the native battle area as a whole; never modify warrior coordinates.
  let area=null, nativePanelTop=null;
  function restoreArea(){if(area){area.classList.remove('ta-bl-area');area.style.removeProperty('--ta-bl-bottom');}area=null;}
  function syncArea(){
    const battle=window.Engine?.battle;
    if(config.mode!=='large'||!target||!battle?.getShow?.()||battle.getEndBattle?.()||nativePanelTop===null){restoreArea();return;}
    const root=battle.$?.[0] || battle.$;
    const nativeArea=battle.getBattleArea?.();
    const direct=nativeArea?.[0] || nativeArea;
    const el=(direct?.matches?.('.battle-area')?direct:null)||root?.querySelector?.('.battle-area')||[...document.querySelectorAll('.battle-area')].find(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');
    if(!el?.isConnected){restoreArea();return;}
    if(area!==el){restoreArea();area=el;}
    const parent=el.offsetParent;
    const scale=parent?.offsetHeight?parent.getBoundingClientRect().height/parent.offsetHeight:1;
    const p=target.getBoundingClientRect();
    const lift=Math.max(0,(nativePanelTop-p.top)/(scale||1));
    if(lift<1){restoreArea();return;}
    // Native updateBattleAreaPos writes bottom inline. Keep that value intact.
    const inline=parseFloat(el.style.bottom);
    const h=document.body.clientHeight;
    const base=Number.isFinite(inline)?inline:(h<510?120-(510-h):h<540?120:h/2-150);
    const next=Math.round(base+lift+12)+'px';
    if(el.style.getPropertyValue('--ta-bl-bottom')!==next)el.style.setProperty('--ta-bl-bottom',next);
    el.classList.add('ta-bl-area');
  }
  let gear=null;
  function removeGear(){gear?.remove();gear=null;}
  function syncGear(){
    const toggle=target?.querySelector('.toggle-battle');
    if(!toggle||!target.classList.contains('ta-bl-sized')){removeGear();return;}
    if(!gear||gear.parentElement!==toggle.parentElement){
      removeGear();gear=document.createElement('button');gear.type='button';gear.className='ta-bl-gear';gear.textContent='⚙';gear.title='Ustawienia Logi Walki+';gear.setAttribute('aria-label',gear.title);
      gear.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(!panel)openSettings();});
      toggle.parentElement.appendChild(gear);
    }
    const style=getComputedStyle(toggle);
    for(const key of ['top','right','bottom','left','width','height','transform','translate'])if(gear.style[key]!==style[key])gear.style[key]=style[key];
  }
  function blockNativeSize(e){
    if(config.mode==='normal'||!target?.isConnected||!target.classList.contains('ta-bl-sized')||!target.getClientRects().length||battleEnded(target))return;
    if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.isComposing)return;
    if(e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
    if(e.code==='KeyB'||String(e.key).toLowerCase()==='b'){e.preventDefault();e.stopImmediatePropagation();}
  }
  for(const type of ['keydown','keypress','keyup'])window.addEventListener(type,blockNativeSize,true);
  function save(){B.setValue(KEY,config)}
  function findWindow(){return [...document.querySelectorAll('.battle-controller')].find(el=>el.querySelector(':scope > .battle-content') && el.getClientRects().length && getComputedStyle(el).visibility!=='hidden' && !battleEnded(el) && [...el.querySelectorAll('.buttons-wrapper')].some(b=>b.getClientRects().length && getComputedStyle(b).visibility!=='hidden'))||null}
  function restore(){
    restoreArea();removeGear();
    if(target){target.classList.remove('ta-bl-sized');if(original)for(const [p,v,priority] of original){if(v)target.style.setProperty(p,v,priority);else target.style.removeProperty(p)}}
    target=null;original=null;lastLayout="";nativePanelTop=null;
  }
  function getChatRight(){
    const matches=[...document.querySelectorAll('.chat-window,.chat-wrapper,[class*="chat-window"],[class*="chat-panel"]')]
      .map(el=>el.getBoundingClientRect()).filter(x=>x.width>100&&x.height>150&&x.left<innerWidth*.35);
    return matches.length?Math.max(...matches.map(x=>x.right)):Math.min(270,innerWidth*.2);
  }
  function battleEnded(el){
    const end=el.querySelector('.battle-end-layer');
    return !!end && getComputedStyle(end).display!=='none' &&
      getComputedStyle(end).visibility!=='hidden' &&
      end.getClientRects().length>0;
  }
  function apply(){
    if(config.mode==='normal'){restore();return}
    const found=findWindow();

    if(found!==target){restore();if(found){target=found;original=props.map(p=>[p,found.style.getPropertyValue(p),found.style.getPropertyPriority(p)])}}
    if(!target || !target.isConnected)return;
    // Po zakończeniu walki oddajemy cały panel Margonem:
    // gra sama obsługuje przycisk zamknięcia i otwieranie kolejnej walki.
    if(battleEnded(target)){restore();return;}
    const left=Math.max(12,Math.ceil(getChatRight()+12));
    const top=90,bottom=85;
    const width=Math.min(Math.max(350,Number(config.width)||350),Math.max(350,innerWidth-(config.mode==='left'?left:20)-20));
    const height=Math.min(Math.max(240,Number(config.height)||430),Math.max(240,innerHeight-top-bottom));
    const layout=[config.mode,width,height,left,innerWidth,innerHeight].join(':');
    if(lastLayout===layout && target.classList.contains('ta-bl-sized') && target.style.width===width+'px' && target.style.height===height+'px')return;
    lastLayout=layout;
    // Najpierw zmieniamy wymiary, a dopiero potem mierzymy faktyczną
    // pozycję elementu. Poprzednio pomiar przed zmianą rozmiaru powodował
    // uciekanie okna (natywne centrowanie Margonem).
    target.classList.remove('ta-bl-sized');
    for(const [p,v,priority] of original){if(v)target.style.setProperty(p,v,priority);else target.style.removeProperty(p)}
    // Measure the native window before resizing, including its actual HUD anchor.
    const native=target.getBoundingClientRect();
    nativePanelTop=native.top;
    target.classList.add('ta-bl-sized');
    target.style.setProperty('width',width+'px','important');
    target.style.setProperty('height',height+'px','important');
    target.style.setProperty('--ta-bl-right',width>=500?'180px':'44px');
    // CSS translate jest niezależne od natywnego transform Margonem.
    const nativeTranslate=getComputedStyle(target).translate.split(/\s+/).map(v=>parseFloat(v)||0);
    if(nativeTranslate.length<2)nativeTranslate.push(0);
    const base=target.getBoundingClientRect();
    const scaleX=base.width/(target.offsetWidth||base.width)||1;
    const scaleY=base.height/(target.offsetHeight||base.height)||1;
    const x=config.mode==='left'?left:native.left+(native.width-base.width)/2;
    const y=config.mode==='left'?top:native.bottom-base.height;
    target.style.setProperty('translate',
      `${Math.round((x-base.left)/scaleX+nativeTranslate[0])}px ${Math.round((y-base.top)/scaleY+nativeTranslate[1])}px`,'important');
    // Rodzic może przycinać panel. W takim wypadku nie wymuszamy
    // ryzykownego przesuwania DOM ani ingerencji w mechanikę walki.

  }
  function setMode(mode){config.mode=mode;save();lastLayout="";apply();syncArea();syncGear();render()}
  function pick(){window.mAlert?.('Okno walki jest wykrywane automatycznie. Dodatek zmienia wyłącznie jego wymiary i położenie.')}
  function render(){
    if(!panel)return;
    panel.innerHTML=`
      <div class="bl-head"><span>Logi Walki+</span><button data-act="close">×</button></div>
      <div class="bl-row"><label>Tryb okna</label><select data-key="mode">
        <option value="normal" ${config.mode==="normal"?"selected":""}>Oryginalny</option>
        <option value="large" ${config.mode==="large"?"selected":""}>Powiększony</option>
        <option value="left" ${config.mode==="left"?"selected":""}>Panel po lewej</option>
      </select></div>
      <div class="bl-row"><label>Szerokość (px)</label><input data-key="width" type="number" min="350" max="1400" value="${config.width}"></div>
      <div class="bl-row"><label>Wysokość (px)</label><input data-key="height" type="number" min="240" max="1000" value="${config.height}"></div>
      <div class="bl-actions"><button data-act="apply">Zastosuj</button><button data-act="pick">Wskaż okno walki</button><button data-act="reset">Reset</button></div>
      <div class="bl-note">Panel pozostaje w oryginalnym kontenerze Margonem. Dodatek nie steruje zakończeniem walki ani jej przyciskami. Ustawienia zapisują się po F5.</div>`;
    panel.querySelector('[data-act="close"]').onclick=closeSettings;
    panel.querySelector('[data-act="pick"]').onclick=pick;
    panel.querySelector('[data-act="reset"]').onclick=()=>{config={...defaults};save();restore();render()};
    panel.querySelector('[data-act="apply"]').onclick=()=>{
      const w=Number(panel.querySelector('[data-key="width"]').value),h=Number(panel.querySelector('[data-key="height"]').value);
      config.width=Math.max(350,Math.min(1400,w||350));
      config.height=Math.max(240,Math.min(1000,h||430));
      setMode(panel.querySelector('[data-key="mode"]').value);
    };
  }
  function openSettings(){
    if(panel){closeSettings();return}
    panel=document.createElement("div");panel.id="ta-bl-settings";document.body.appendChild(panel);render();
  }
  function closeSettings(){panel?.remove();panel=null}
  function destroy(){closeSettings();restore();clearInterval(interval);for(const type of ['keydown','keypress','keyup'])window.removeEventListener(type,blockNativeSize,true);css.remove();delete window.TeriashBattleLogs}
  interval=setInterval(()=>{if(config.mode!=="normal"){apply();syncArea();syncGear()}},250);
  window.TeriashBattleLogs={openSettings,closeSettings,destroy};
  if(config.mode!=="normal"){apply();syncArea();syncGear();}
})();
