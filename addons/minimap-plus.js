(() => {
  "use strict";
  const B=window.TeriashAddons?.bridge;
  if(!B||window.TeriashMinimapPlus)return;
  const KEY="ta.minimapPlus.v1",defaults={visible:false,size:500,x:null,y:90,zoom:1,players:true,npcs:true,objects:false,labels:false,gates:true,terrain:true,monsters:true,items:true,hoverPreview:true,respawns:true,npcIcons:true,visibilityFrame:false,visibilityDim:false,rememberMonsters:false,highlightMonsterGroup:true,hotkey:"KeyQ",colors:{}};
  let cfg={...defaults,...(B.getValue(KEY,{})||{})};
   // Brak zoomu: takze starsze zapisane ustawienia nie moga go przywrocic.
   cfg.zoom=1;
  const DEFAULT_COLORS={hero:'#fa0000',player:'#ffffff',playerGroup:'#9d00d6',playerClan:'#42ffe0',playerFriend:'#35df45',playerEnemy:'#ff3434',playerAlly:'#a8b7ff',playerClanEnemy:'#ff3300',playerWanted:'#ff69b4',npc:'#fbff00',object:'#fcff42',gateway:'#0082e6',respawn:'#ff0000',respawnCheckedBorder:'#64ffe9',monsterGroupBorder:'#ff67c8',monsterNormal:'#8f8f8f',monsterElite:'#ff9b48',monsterElite2:'#9800eb',monsterElite3:'#ffbb66',monsterColossus:'#e657ff',monsterHero:'#33eb00',monsterTitan:'#f078df',itemRecovery:'#f240da',itemNormal:'#f1f5f9',itemUnique:'#ff9b48',itemHeroic:'#58d7ff',itemLegendary:'#ffd15a'};
  const COLOR_LABELS={hero:'Moja postać',player:'Inni gracze',playerGroup:'Członkowie grupy',playerClan:'Klanowicze',playerFriend:'Przyjaciele',playerEnemy:'Wrogowie',playerAlly:'Sojusznicy',playerClanEnemy:'Wrogie klany',playerWanted:'Poszukiwani',npc:'NPC',object:'Obiekty interaktywne',gateway:'Przejścia',respawn:'Respawny herosów',respawnCheckedBorder:'Obramówka sprawdzonego respu',monsterGroupBorder:'Obramówka grupy potworów',monsterNormal:'Potwory zwykłe',monsterElite:'Elity',monsterElite2:'Elity II',monsterElite3:'Elity III',monsterColossus:'Kolosi',monsterHero:'Herosi',monsterTitan:'Tytani',itemRecovery:'Przedmioty odradzające się',itemNormal:'Przedmioty zwykłe',itemUnique:'Przedmioty unikatowe',itemHeroic:'Przedmioty heroiczne',itemLegendary:'Przedmioty legendarne'};
  // Stare instalacje domyslnie otrzymuja Q.
  if(typeof cfg.hotkey!=="string"||!/^((Key[A-Z])|(Digit[0-9])|(F(?:[1-9]|1[0-2])))$/.test(cfg.hotkey))cfg.hotkey="KeyQ";
  const keyLabel=code=>code.startsWith("Key")?code.slice(3):code.startsWith("Digit")?code.slice(5):code;
  cfg.colors={...DEFAULT_COLORS,...(cfg.colors||{})};
  function color(key){return /^#[0-9a-f]{6}$/i.test(cfg.colors[key]||'')?cfg.colors[key]:DEFAULT_COLORS[key]}
  // Zrodlo: silnik Margonem, getDescriptionOfKindMonster(wt):
  // >99 tytan, >89 kolos, >79 heros, >29 elita3, >19 elita2, >9 elita1.
  // Wartosci 0..9 to zwykle potwory (np. Slepa Strzala wt=2).
  function monsterClass(o,kind){
    const d=o?.d||{};
    const raw=o?.getWt?.()??d.wt;
    const wt=raw===null||raw===undefined||raw===''?NaN:Number(raw);
    if(Number.isFinite(wt)){
      if(wt>99)return 'monsterTitan';
      if(wt>89)return 'monsterColossus';
      if(wt>79)return 'monsterHero';
      if(wt>29)return 'monsterElite3';
      if(wt>19)return 'monsterElite2';
      if(wt>9)return 'monsterElite';
      return 'monsterNormal';
    }
    const label=String(d.rank??d.ranga??d.category??kind??'').toLowerCase();
    if(/kolos|colossus/.test(label))return 'monsterColossus';
    if(/titan|tytan/.test(label))return 'monsterTitan';
    if(/hero|heros/.test(label))return 'monsterHero';
    if(/(?:elite|elita)[ _-]?(?:iii|3)\b/.test(label))return 'monsterElite3';
    if(/(?:elite|elita)[ _-]?(?:ii|2)\b/.test(label))return 'monsterElite2';
    if(/elite|elita/.test(label))return 'monsterElite';
    return 'monsterNormal';
  }
  function isMonster(o,kind){
    const d=o?.d||{};
    const k=String(kind||'').toLowerCase();
    const wt=Number(o?.getWt?.()??d.wt);
    // Silnik klasyfikuje rangi rowniez dla NPC typu 2, 3 i 9.
    return k.includes('monster')||k.includes('elite')||k.includes('elita')||
      k.includes('hero')||k.includes('heros')||k.includes('titan')||
      k.includes('tytan')||k.includes('kolos')||k.includes('colossus')||
      Number(d.type)===3||
      ([2,9].includes(Number(d.type))&&Number.isFinite(wt)&&wt>9);
  }

  const engine=()=>window.Engine;
  let frame,canvas,ctx,menu,drag=null,raf=0,lastMap="",note="",tip=null,hoverHits=[],hoverPos=null,hoverKey="",hoveredMonsterId=null;
  // Filtr dotyczy tylko wyswietlania; dane potworow i respow nadal sa aktualizowane w tle.
  let searchQuery="";
  function searchMatches(p,category=""){
    const query=searchQuery.trim().toLocaleLowerCase("pl");
    if(!query)return true;
    const fields=[p?.name,p?.nick,p?.raw?.d?.nick,p?.raw?.d?.name,
      p?.lvl,p?.level,p?.raw?.d?.lvl,category,p?.kind,
      p?.monsterClass&&COLOR_LABELS[p.monsterClass],p?.playerClass&&COLOR_LABELS[p.playerClass],p?.playerClass&&PLAYER_RELATIONS[p.playerClass],p?.raw?.d?.clan?.name];
    return fields.some(v=>v!=null&&String(v).toLocaleLowerCase("pl").includes(query));
  }
  // Render do 60 FPS. Probkowanie obiektow czesciej, bez czekania na
  // pelny krok animacji. Ruch jest animowany w pikselach, nie skokowo po kratkach.
  let markerSnapshot=null,lastSampleAt=0,renderMapKey=null;
  const motion=new Map();
  // Pamiec potworow tylko na aktualnej mapie i w biezacej sesji.
  const rememberedMonsters=new Map();
  const SAMPLE_MS=35, MOVE_MS=165;
  function smoothPosition(p,kind,now){
    if(!p)return p;
    const id=p.id??p.raw?.d?.id;
    if(id==null)return p;
    const key=`${kind}:${id}`;
    const x=Number(p.x),y=Number(p.y);
    if(!Number.isFinite(x)||!Number.isFinite(y))return p;
    let state=motion.get(key);
    if(!state){
      state={x,y,fromX:x,fromY:y,toX:x,toY:y,start:now,seen:now};
      motion.set(key,state);
    }else{
      // Oblicz pozycje posrednia ZANIM wyznaczymy nowy cel.
      // Animacja liniowa nie zatrzymuje sie na kazdej kratce.
      const progress=Math.max(0,Math.min(1,(now-state.start)/MOVE_MS));
      state.x=state.fromX+(state.toX-state.fromX)*progress;
      state.y=state.fromY+(state.toY-state.fromY)*progress;
      if(state.toX!==x||state.toY!==y){
        // Duze skoki (teleport, zmiana lokacji) nie sa animowane.
        if(Math.hypot(x-state.toX,y-state.toY)>8){
          state.x=x;state.y=y;state.fromX=x;state.fromY=y;
        }else{
          state.fromX=state.x;state.fromY=state.y;
        }
        state.toX=x;state.toY=y;state.start=now;
      }
      state.seen=now;
    }
    const t=Math.max(0,Math.min(1,(now-state.start)/MOVE_MS));
    return {...p,x:state.fromX+(state.toX-state.fromX)*t,
                 y:state.fromY+(state.toY-state.fromY)*t};
  }
  let clickTransform=null;
  // Dane punktow respawnu pochodza z tego samego strumienia, co natywna minimapa.
  // Stan odwiedzenia istnieje tylko w pamieci i resetuje sie przy zmianie mapy.
  let respMapKey=null,respPoints=[],checkedResp=new Set(),respHookTarget=null,respHookOriginal=null;
  const respRadiusSquared=144; // Gargonem: odleglosc euklidesowa < 12 kratek
  function currentMapKey(){
    const m=engine()?.map;
    if(!m)return null;
    const id=m.getId?.()??m.d?.id??m.d?.name??m.name;
    return id==null?null:String(id);
  }
  function syncRespMap(){
    const key=currentMapKey();
    if(key!==respMapKey){respMapKey=key;respPoints=[];checkedResp.clear()}
  }
  function receiveRespawns(list){
    syncRespMap();
    if(!Array.isArray(list))return;
    respPoints=list.filter(p=>p&&Number.isFinite(Number(p.x))&&Number.isFinite(Number(p.y)))
      .map(p=>({x:Number(p.x),y:Number(p.y),id:p.id,nick:String(p.nick||'Heros'),lvl:p.lvl,wt:p.wt}));
  }
  function installRespHook(){
    const mm=engine()?.miniMapController;
    if(!mm||typeof mm.updateWindowMiniMapRespPos!=='function')return;
    if(respHookTarget===mm&&mm.updateWindowMiniMapRespPos===respHookOriginal?.wrapped)return;
    if(respHookTarget&&respHookOriginal&&respHookTarget.updateWindowMiniMapRespPos===respHookOriginal.wrapped)
      respHookTarget.updateWindowMiniMapRespPos=respHookOriginal.fn;
    const original=mm.updateWindowMiniMapRespPos;
    const wrapped=function(list,...args){receiveRespawns(list);return original.call(this,list,...args)};
    respHookTarget=mm;respHookOriginal={fn:original,wrapped};
    mm.updateWindowMiniMapRespPos=wrapped;
  }
  function respKey(p){
    return `${p.x}:${p.y}:${p.nick}:${p.id??''}`;
  }
  // Rzeczywisty heros w punkcie respu ma pierwszenstwo przed znacznikiem respu.
  // Odczytujemy aktualne NPC z silnika, nie tylko z interpolowanego snapshotu.
  function liveHeroesAtRespawns(e){
    const occupied=new Set();
    for(const o of safeDrawable(e?.npcs)){
      const d=o?.d;if(!d)continue;
      const wt=Number(o.getWt?.()??d.wt);
      if(!Number.isFinite(wt)||wt<80||wt>=90)continue;
      const x=Number(d.x),y=Number(d.y);
      if(Number.isFinite(x)&&Number.isFinite(y))occupied.add(`${x}:${y}`);
    }
    return occupied;
  }
  function respHasHero(p,occupied){return occupied.has(`${p.x}:${p.y}`)}
  function markNearbyRespawns(hero,occupied){
    const hx=Number(hero?.x),hy=Number(hero?.y);
    if(!Number.isFinite(hx)||!Number.isFinite(hy))return;
    // Jak w Gargonem: w jednym odswiezeniu oznacz tylko najblizszy
    // jeszcze niesprawdzony resp, w promieniu mniejszym niz 12 pol.
    let closest=null,closestDist=respRadiusSquared;
    for(const p of respPoints){
      if(checkedResp.has(respKey(p))||respHasHero(p,occupied))continue;
      const dx=p.x-hx,dy=p.y-hy,dist=dx*dx+dy*dy;
      if(dist<closestDist){closestDist=dist;closest=p}
    }
    if(closest)checkedResp.add(respKey(closest));
  }
  const respSyncTimer=setInterval(()=>{syncRespMap();installRespHook()},700);
  installRespHook();

  const css=document.createElement("style");css.id="ta-mm-style";
  css.textContent=`
  #ta-mm{position:fixed;z-index:8500;width:280px;background:#0c181eea;color:#dceaf0;border:1px solid #286b76;
    border-radius:11px;box-shadow:0 10px 32px #0009;font:12px Arial,sans-serif;overflow:hidden;user-select:none}
  #ta-mm *{box-sizing:border-box}#ta-mm .head{height:33px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,280px) minmax(0,1fr);
    align-items:center;gap:6px;background:#11262c;cursor:move;padding:0 7px 0 11px;font-weight:700}
  #ta-mm .ta-mm-head-title{white-space:nowrap;justify-self:start}
  #ta-mm .ta-mm-search-wrap{display:flex;align-items:center;justify-self:stretch;gap:5px;min-width:0}
  #ta-mm .ta-mm-head-actions{justify-self:end;white-space:nowrap}
  #ta-mm .ta-mm-search{flex:1;min-width:0;width:100%;height:23px;padding:2px 7px;
    border:1px solid #386f78;border-radius:5px;background:#071b21;color:#e7f5f8;
    font:12px Arial,sans-serif;outline:none;user-select:text;cursor:text}
  #ta-mm .ta-mm-search:focus{border-color:#5ca5b5}
  #ta-mm .ta-mm-search::placeholder{color:#92abb2}
  #ta-mm .ta-mm-search-help{position:relative;display:inline-flex;align-items:center;justify-content:center;
    flex:0 0 16px;width:16px;height:16px;border:1px solid #81a8b1;border-radius:50%;
    color:#c5e1e8;font:bold 11px Arial,sans-serif;cursor:help;user-select:none}
  #ta-mm .ta-mm-search-help::after{content:"Szukaj po nazwie, kategorii lub poziomie";
    display:none;position:absolute;z-index:12;top:calc(100% + 10px);right:-8px;
    width:210px;white-space:normal;padding:8px 10px;background:#101e24;
    color:#e4f3f7;border:1px solid #477781;border-radius:6px;
    box-shadow:0 5px 18px #0009;font:12px/1.45 Arial,sans-serif;pointer-events:none}
  #ta-mm .ta-mm-search-help:hover::after,#ta-mm .ta-mm-search-help:focus::after{display:block}
  #ta-mm button{background:#19343b;border:1px solid #386f78;border-radius:5px;color:#def;padding:3px 7px;cursor:pointer}
  #ta-mm canvas{display:block;width:100%;aspect-ratio:1;background:#132126;cursor:var(--ta-mm-game-cursor, auto)}
  #ta-mm .footer{font-size:11px;color:#a8c1c9;padding:6px 9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #ta-mm-preview{position:fixed;z-index:8502;pointer-events:none;display:none;min-width:155px;max-width:240px;
    padding:9px 11px;background:linear-gradient(#222b2e,#090d10);border:1px solid #526067;
    box-shadow:0 7px 20px #000c;color:#e8f2f5;text-align:center;font:12px Arial,sans-serif;border-radius:5px}
  #ta-mm-preview .ta-tip-title{font-weight:700;font-size:13px;margin-bottom:5px;overflow-wrap:anywhere}
  #ta-mm-preview .ta-tip-sub{color:#c4d0d5;margin:4px 0;overflow-wrap:anywhere}
  #ta-mm-preview img{display:block;max-width:125px;max-height:125px;object-fit:contain;margin:7px auto;image-rendering:auto}
  #ta-mm-preview .ta-outfit{width:32px;height:48px;background-repeat:no-repeat;background-position:0 0;margin:7px auto;image-rendering:pixelated}
  #ta-mm-settings .ta-colors{max-height:225px;overflow:auto;border:1px solid #31515b;padding:3px 8px;margin:8px 0}
  #ta-mm-settings input[type=color]{width:44px;height:26px;padding:1px;background:transparent;border:1px solid #426873;cursor:pointer}
  #ta-mm-preview .ta-tip-list{font-size:11px;color:#b9c8cd;margin-top:5px}
  #ta-mm-settings{position:fixed;z-index:8501;width:270px;max-width:calc(100vw - 24px);height:min(620px, calc(100vh - 24px));box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#426873 #0e1d23;background:#0e1d23;color:#def;padding:11px;
    border:1px solid #327582;border-radius:10px;box-shadow:0 12px 30px #000a;font:12px Arial}
  #ta-mm-settings .ta-settings-body{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#426873 #0e1d23;padding-right:4px}
  #ta-mm-settings .ta-settings-footer{flex-shrink:0;border-top:1px solid #31515b;margin-top:8px;padding-top:8px;display:flex;flex-wrap:wrap;gap:5px}
  #ta-mm-settings .ta-settings-footer button{padding:6px 7px}
  #ta-mm-settings .ta-settings-body::-webkit-scrollbar,#ta-mm-settings .ta-colors::-webkit-scrollbar{width:7px}
  #ta-mm-settings .ta-settings-body::-webkit-scrollbar-thumb,#ta-mm-settings .ta-colors::-webkit-scrollbar-thumb{background:#426873;border-radius:6px}
  #ta-mm-settings::-webkit-scrollbar{width:7px}
  #ta-mm-settings::-webkit-scrollbar-thumb{background:#426873;border-radius:6px}
  #ta-mm-settings::-webkit-scrollbar-track{background:#0e1d23}
  #ta-mm-settings label{display:flex;align-items:center;justify-content:space-between;margin:9px 0;gap:8px}
  #ta-mm-settings input[type=number]{width:80px;background:#071217;color:white;border:1px solid #327582;padding:5px}
  #ta-mm-settings button{background:#20464d;color:white;border:1px solid #327582;border-radius:5px;padding:7px;cursor:pointer}
  `;
  document.head.appendChild(css);
  // Native Margonem cursor is often assigned directly to the game viewport,
  // not to body. Inheriting from our floating panel therefore does not work.
  // Read the actual computed CSS cursor of the game surface and apply it to
  // the custom minimap. Do not copy cursors from our own panel/UI.
  let lastNativeCursor="";
  function syncNativeCursor(){
    if(!canvas||!frame?.isConnected)return;
    let found="";
    const candidates=[];
    // First inspect the real game surface underneath our floating minimap.
    const rect=canvas.getBoundingClientRect();
    if(rect.width&&rect.height){
      const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
      const previous=frame.style.pointerEvents;
      frame.style.pointerEvents="none";
      try{const below=document.elementFromPoint(x,y);if(below)candidates.push(below)}
      finally{frame.style.pointerEvents=previous}
    }
    // The map can be outside the minimap window, e.g. if the panel floats
    // above the sidebar. Inspect game canvases and known viewport elements.
    for(const selector of ["#ground", "#game", "#map", ".game-map", ".map-canvas", "canvas"]){
      for(const el of document.querySelectorAll(selector)){
        if(!frame.contains(el))candidates.push(el);
      }
    }
    for(const element of candidates){
      let el=element;
      while(el&&el!==document.documentElement){
        if(el!==frame&&!frame.contains(el)){
          const value=getComputedStyle(el).cursor;
          if(value&&/url\s*\(/i.test(value)){found=value;break}
        }
        el=el.parentElement;
      }
      if(found)break;
    }
    // Preserve the game's actual image cursor. If the game uses only a
    // standard cursor, use the default arrow rather than the old crosshair.
    const next=found||"auto";
    if(next!==lastNativeCursor){
      canvas.style.setProperty("--ta-mm-game-cursor",next);
      lastNativeCursor=next;
    }
  }
  const nativeCursorTimer=setInterval(syncNativeCursor,1200);
  function save(){B.setValue(KEY,cfg)}
  function data(){
    const e=engine(),m=e?.map;
    const d=m?.d||m?.data||{};
    const w=Number(d.x||d.width||m?.size?.x||m?.width||d.w||0),h=Number(d.y||d.height||m?.size?.y||m?.height||d.h||0);
    const hero=e?.hero?.d||{};
    return {w,h,hero,mapName:d.name||m?.name||"",e};
  }
  function entities(raw){
    if(!raw)return [];
    if(Array.isArray(raw))return raw;
    if(typeof raw==="object")return Object.values(raw);
    return [];
  }
  function getList(e,kind){
    const sources=kind==="player"?[e?.others?.getOtherList?.(),e?.others?.d,e?.others?.list]:
      [e?.npcs?.getNpcList?.(),e?.npcs?.d,e?.npcs?.list];
    for(const s of sources){const arr=entities(s);if(arr.length)return arr}
    return [];
  }
  function coord(obj){
    const d=obj?.d||obj;
    const x=Number(d?.x??d?.rx),y=Number(d?.y??d?.ry);
    return Number.isFinite(x)&&Number.isFinite(y)?{x,y,name:String(d.nick||d.name||"")}:null;
  }
  // Margonem's native minimap is often a WebGL/DOM layer: copying a
  // canvas can return an entirely empty image. Read game state instead.
  function mapSize(d){
    const m=d.e?.map,raw=m?.d||{};
    const w=Number(raw.x??raw.width??raw.w??m?.size?.x??m?.width??0);
    const h=Number(raw.y??raw.height??raw.h??m?.size?.y??m?.height??0);
    return {w,h};
  }
  function rawList(source){
    if(!source)return [];
    if(Array.isArray(source))return source;
    if(typeof source==="object")return Object.values(source);
    return [];
  }
  function collect(e,kind){
    const o=kind==="npc"?e?.npcs:kind==="player"?e?.others:e?.map;
    const sources=kind==="npc"?[o?.d,o?.list,o?.getNpcList?.()]:
      kind==="player"?[o?.d,o?.list,o?.getOtherList?.()]:
      [o?.gateways,o?.gates,o?.d?.gateways,o?.d?.gates,o?.d?.gw,o?.d?.npcs];
    const out=[],seen=new Set();
    for(const source of sources){
      for(const item of rawList(source)){
        const q=coord(item);
        if(!q)continue;
        const key=`${q.x}:${q.y}:${item?.id??item?.d?.id??""}`;
        if(seen.has(key))continue;
        seen.add(key);out.push({...q,raw:item});
      }
    }
    return out;
  }
  // Direct map artwork: never copy the native handheld minimap canvas.
  // The native canvas includes the game's own dots and is only refreshed
  // while the native map is open.
  let bgImage=null,bgUrl="",bgState="none";
  function loadBackground(e){
    const url=typeof e?.map?.src==="string"?e.map.src:"";
    if(url===bgUrl)return;
    bgUrl=url;bgImage=null;bgState=url?"loading":"none";
    if(!url)return;
    const img=new Image();
    // Do not set crossOrigin: drawImage can display CDN artwork without
    // reading pixels. CORS failures would otherwise hide the image.
    img.onload=()=>{if(bgUrl===url){bgImage=img;bgState="ready"}};
    img.onerror=()=>{if(bgUrl===url){bgImage=null;bgState="error"}};
    img.src=url;
  }
  function safeDrawable(manager){
    try {
      const v=manager?.getDrawableList?.();
      if(Array.isArray(v))return v;
      if(v && typeof v==='object')return Object.values(v);
    }catch(error){console.warn('[Minimapa+] Lista obiektow:',error)}
    return [];
  }
  function safeGroundItems(e){
    try{const v=e?.map?.groundItems?.getDrawableItems?.();return Array.isArray(v)?v:[]}catch{return []}
  }
  // Oryginalne znaczniki nad NPC. URL odczytywany z CSS Margonem;
  // awaryjnie uzywamy znanych nazw grafik z katalogu gry.
  const NPC_ICON_FILES={INKEEPER:'inn_mark.gif',AUCTION:'auctions_mark.gif',MAIL:'mail_mark.gif',
    DEPO:'depo_mark.gif',DEPO_CLAN:'depo_mark.gif',SHOP:'shop_mark.gif',HEAL:'heal_mark.gif',
    NORMAL_QUEST:'quest_mark.gif',DAILY_QUEST:'daily_quest_mark.gif'};
  const NPC_ICON_ORDER=Object.keys(NPC_ICON_FILES);
  const npcIconImages=new Map();
  const npcIconUrls=new Map();
  function npcIconUrl(action){
    if(npcIconUrls.has(action))return npcIconUrls.get(action);
    let url='';
    try{
      const probe=document.createElement('div');
      probe.className='emo-npc-icon i-'+action;
      probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none';
      document.body.appendChild(probe);
      const bg=getComputedStyle(probe).backgroundImage;
      probe.remove();
      const match=bg.match(/url\(["']?([^"')]+)["']?\)/i);
      if(match)url=match[1];
    }catch{}
    if(!url)url='https://micc.garmory-cdn.cloud/obrazki/interface/emo/'+NPC_ICON_FILES[action];
    npcIconUrls.set(action,url);
    return url;
  }
  function npcIconImage(action){
    const url=npcIconUrl(action);
    if(npcIconImages.has(url))return npcIconImages.get(url);
    const img=new Image();
    const entry={img,ready:false};
    img.onload=()=>{entry.ready=true};
    img.onerror=()=>{entry.ready=false};
    img.src=url;
    npcIconImages.set(url,entry);
    return entry;
  }
  function npcActions(o){
    // Margonem przechowuje znaczniki questow w qm i hasOnetimeQuest /
    // hasDailyQuest, nawet kiedy d.actions === 0.
    const active=new Set();
    if(Array.isArray(o?.qm)){
      for(const name of o.qm){if(NPC_ICON_FILES[name])active.add(name)}
    }
    if(typeof o?.checkActionsBitByName==='function'){
      for(const action of NPC_ICON_ORDER){
        try{if(o.checkActionsBitByName(action))active.add(action)}catch{}
      }
    }
    try{if(o?.getHasOnetimeQuest?.()===true || o?.d?.hasOnetimeQuest===true)active.add('NORMAL_QUEST')}catch{}
    try{if(o?.getHasDailyQuest?.()===true || o?.d?.hasDailyQuest===true)active.add('DAILY_QUEST')}catch{}
    return NPC_ICON_ORDER.filter(action=>active.has(action));
  }
  function drawNpcIcons(npcs,ox,oy,scale,s){
    if(cfg.npcIcons===false)return;
    const iconSize=Math.max(12,Math.min(25,scale*1.3));
    for(const p of npcs){
      if(!searchMatches(p,"NPC"))continue;
      const actions=p.npcActions||[];
      if(!actions.length)continue;
      const x=ox+(p.x+.5)*scale,y=oy+(p.y+.5)*scale;
      if(x<-iconSize||x>s+iconSize||y<-iconSize||y>s+iconSize)continue;
      // Ikony nad kwadratem NPC; kilka funkcji rozstawiamy w jednym rzedzie.
      const visible=actions.slice(0,4);
      const step=iconSize*.78;
      const start=x-(visible.length-1)*step/2;
      visible.forEach((action,index)=>{
        const entry=npcIconImage(action);
        if(!entry.ready)return;
        const cx=start+index*step;
        const top=y-Math.max(3,Math.min(9,scale*.30))-iconSize;
        ctx.drawImage(entry.img,cx-iconSize/2,top,iconSize,iconSize);
      });
    }
  }
  const PLAYER_KINDS={group:'playerGroup',clan:'playerClan',friend:'playerFriend',enemy:'playerEnemy',clanfriend:'playerAlly',clanenemy:'playerClanEnemy',wanted:'playerWanted'};
  const PLAYER_RELATIONS={player:'Gracz',playerGroup:'Członek grupy',playerClan:'Klanowicz',playerFriend:'Przyjaciel',playerEnemy:'Wróg',playerAlly:'Sojusznik',playerClanEnemy:'Wrogi klan',playerWanted:'Poszukiwany'};
  function playerColorKey(o,e){
    let kind='';
    try{kind=e?.others?.findKindOther?.(o)??o?.getKind?.()??''}catch{try{kind=o?.getKind?.()??''}catch{}}
    const nativeClass=PLAYER_KINDS[String(kind).toLowerCase().replace(/[^a-z]/g,'')];
    if(nativeClass==='playerGroup'||nativeClass==='playerWanted')return nativeClass;
    const clanId=clan=>Number(clan&&typeof clan==='object'?clan.id:clan);
    const ownClan=clanId(e?.hero?.d?.clan), otherClan=clanId(o?.d?.clan);
    if(Number.isFinite(ownClan)&&ownClan>0&&ownClan===otherClan)return 'playerClan';
    return nativeClass||'player';
  }
  function getMarkers(e){
    const players=safeDrawable(e?.others).filter(o=>o?.isPlayer===true&&o?.d&&Number.isFinite(Number(o.d.x))&&Number.isFinite(Number(o.d.y)))
      .map(o=>({...coord(o),id:o.d.id,raw:o,kind:"player",playerClass:playerColorKey(o,e),lvl:o.d.lvl,prof:o.d.prof}));
    const all=safeDrawable(e?.npcs).filter(o=>o?.d&&Number.isFinite(Number(o.d.x))&&Number.isFinite(Number(o.d.y)));
    const npcs=[],objects=[],monsters=[],recovery=[];
    for(const o of all){
      const d=o.d,p=coord(o);if(!p)continue;p.raw=o;p.id=d.id??o.id;
      let kind="";
      try{kind=String(o.getKind?.()||"").toLowerCase()}catch{}
      // Nie filtruj po lvl: niektore prawdziwe potwory (np. Krabik) maja lvl=0.
      if(isMonster(o,kind)){
        p.lvl=Number(d.lvl)||0;p.kind=kind;p.monsterClass=monsterClass(o,kind);monsters.push(p);
      }else if(kind==="recovery" && Number(d.type)===7){
        // Rosliny i inne przedmioty odradzajace sie sa obiektami NPC typu 7.
        recovery.push({...p,id:d.id,source:"recovery",rarity:"normal",kind:"item"});
      }else if(kind==="npcs"){
        const type=Number(d.type);
        if(type===0 || type===5){
          p.npcActions=npcActions(o);
          // Obiekty interaktywne typu 5 (np. Biuletyn) tez moga miec quest.
          // Zachowujemy ich oryginalna kategorie do podgladow i filtrow.
          if(type===5){objects.push(p);if(p.npcActions.length)npcs.push(p)}
          else npcs.push(p);
        }
      }
    }
    // Niektore przejscia sa NPC typu 6 (np. wejscie z ikona mas/exit.gif).
    // Nie pojawiaja sie w gateways.getList(), dlatego zbieramy je osobno.
    const npcGateways=[];
    for(const o of all){
      const d=o.d;
      if(Number(d.type)!==6)continue;
      const p=coord(o);if(!p)continue;
      const name=String(d.nick||d.name||'Przejście').replace(/<[^>]*>/g,'').trim();
      npcGateways.push({...p,name,id:d.id,raw:o,kind:'gateway',source:'npc'});
    }
    const droppedItems=safeGroundItems(e).filter(o=>o?.d &&
      (o.canvasObjectType==="M_ITEM" || o.getCanvasObjectType?.()==="M_ITEM"))
      .map(o=>{
        const p=coord(o);if(!p)return null;
        const tipClass=typeof o.tip?.[2]==="string"?o.tip[2].toLowerCase():"";
        const rarity=tipClass.includes("leg")?"legendary":tipClass.includes("her")?"heroic":
          tipClass.includes("uni")?"unique":"normal";
        return {...p,rarity,id:o.d.id,source:"dropped",name:o.i?.name||p.name||"Przedmiot",raw:o,kind:"item"};
      }).filter(Boolean);
    // Unikaj podwojnych znacznikow, gdy ten sam przedmiot trafi do obu zrodel.
    const items=[],seenItems=new Set();
    for(const item of [...recovery,...droppedItems]){
      const key=`${item.x}:${item.y}:${item.id??item.name??""}`;
      if(seenItems.has(key))continue;
      seenItems.add(key);items.push(item);
    }
    let gates=[];
    try{gates=e?.map?.getGateways?.()?.getList?.()||[]}catch{}
    // Silnik trzyma nazwy przejsc w gateways.townnames[id], nie w d.nick.
    const townnames=e?.map?.gateways?.townnames||{};
    gates=Array.isArray(gates)?gates.map(o=>{
      const p=coord(o);if(!p)return null;
      const gd=o?.d||o;
      const id=gd?.id;
      const rawName=townnames[id]??townnames[String(id)]??gd?.nick??gd?.name??o?.name;
      const gatewayName=typeof rawName==='string'?rawName.replace(/<[^>]*>/g,'').trim():'';
      return {...p,name:gatewayName||'Przejście',id,raw:o,kind:'gateway'};
    }).filter(Boolean):[];
    // Scal przejscia silnika z przejsciami typu NPC, bez duplikatow.
    const gatePositions=new Set(gates.map(g=>`${g.x}:${g.y}`));
    for(const gate of npcGateways){
      const key=`${gate.x}:${gate.y}`;
      if(gatePositions.has(key))continue;
      gatePositions.add(key);gates.push(gate);
    }
    return {players,npcs,objects,monsters,gates,items};
  }
  function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
  function imageUrl(v){
    if(typeof v!=="string"||!v.trim())return "";
    const src=v.trim();
    if(/^(?:javascript|data|blob):/i.test(src))return "";
    if(/^https?:\/\//i.test(src)||src.startsWith("//")||src.startsWith("/"))return src;
    if(src.includes("..")||src.includes("\\"))return "";
    return (window.CFG?.a_npath||window.CFG?.a_ipath||"")+src;
  }
  // Stroje postaci moga miec sciezki paid/, zwykle nazwy plikow,
  // postacie/... lub pelne URL-e. Tlo CSS nie informuje o bledzie 404,
  // dlatego sprawdzamy kolejne warianty przez Image.onload/onerror.
  function outfitCandidates(value){
    if(typeof value!=='string'||!value.trim())return [];
    const raw=value.trim();
    if(/^(?:javascript|data|blob):/i.test(raw)||raw.includes('\\'))return [];
    if(/^https?:\/\//i.test(raw)||raw.startsWith('//'))return [raw];
    const clean=raw.replace(/^\/+/, '').replace(/^obrazki\//i,'');
    if(clean.includes('..'))return [];
    const withoutPrefix=clean.replace(/^postacie\//i,'');
    const base='https://micc.garmory-cdn.cloud/obrazki/postacie/';
    const urls=[base+withoutPrefix];
    const resolver=window.Engine?.interface?.getUrl;
    if(typeof resolver==='function'){
      try{const url=resolver.call(window.Engine.interface,raw);if(typeof url==='string'&&/^https?:\/\//i.test(url))urls.push(url)}catch{}
    }
    const fallback=imageUrl(raw);
    if(fallback)urls.push(fallback);
    return [...new Set(urls)];
  }
  function setPreviewOutfit(candidates){
    const el=tip?.querySelector('.ta-outfit');
    if(!el||!candidates.length)return;
    const key=hoverKey;
    let index=0;
    function tryNext(){
      if(index>=candidates.length)return;
      const url=candidates[index++];
      const img=new Image();
      img.onload=()=>{
        if(hoverKey!==key||!el.isConnected)return;
        el.style.backgroundImage=`url("${url.replace(/["\\]/g,'')}")`;
      };
      img.onerror=tryNext;
      img.src=url;
    }
    tryNext();
  }
  // Zakres lootu pobieramy z oryginalnej funkcji Margonem.
  // Nie ograniczamy koncowej wartosci zakresu do 500: na swiatach prywatnych
  // oryginalny tooltip moze pokazywac np. 212 - 530.
  function originalLootRange(level){
    const lvl=Number(level);
    if(!Number.isFinite(lvl)||lvl<1)return "";
    try{
      const getRange=window.Engine?.groupingRange?.getGroupingRange;
      if(typeof getRange!=="function")return "";
      const html=getRange.call(window.Engine.groupingRange,Math.min(500,Math.max(1,Math.trunc(lvl))));
      if(typeof html!=="string"||!html)return "";
      const holder=document.createElement("div");
      holder.innerHTML=html;
      const value=holder.querySelector(".info_tooltip_loot .value");
      return value?.textContent?.trim()||"";
    }catch(e){return "";}
  }
  // Pobierz opis z danych silnika, bez zgadywania ograniczen przejscia.
  function nativeDescription(p,type){
    const raw=p?.raw, d=raw?.d||{};
    const values=[p?.description,d?.tip,d?.tooltip,d?.desc,d?.description,d?.info,
      raw?.tip,raw?.tooltip,raw?.description];
    // NPC: silnik generuje opis zawierajacy np. "w grupie".
    if(type==='monster'){
      try{const value=window.Engine?.npcs?.getTip?.(raw);if(value)values.push(value)}catch{}
    }
    if(typeof raw?.getTip==='function'){
      try{const value=raw.getTip();if(value)values.push(value)}catch{}
    }
    const strings=[];
    for(const value of values){
      if(typeof value==='string')strings.push(value);
      else if(Array.isArray(value))for(const part of value)if(typeof part==='string')strings.push(part);
    }
    const box=document.createElement('div');
    return strings.map(value=>{
      box.innerHTML=value.replace(/<br\s*\/?>/gi,'\n');
      return (box.textContent||'').replace(/\s+/g,' ').trim();
    }).filter(Boolean).join(' | ');
  }
  function gatewayRestrictions(p){
    const d=p.raw?.d||{};
    const text=nativeDescription(p,'gateway');
    const notes=[];
    // Wyswietlaj tylko warunki obecne w opisie, nie wyciagaj ich z poziomu mapy.
    const level=text.match(/(?:od\s+\d+\s+do\s+\d+\s+poziomu|(?:od|do|powyżej|poniżej|min(?:imum)?|max(?:imum)?)\s*\d+\s*(?:poziomu|lvl|lv)?|\d+\s*[-–]\s*\d+\s*(?:lvl|poziom))/i);
    if(level)notes.push('Ograniczenie poziomu: '+level[0]);
    const key=text.match(/(?:wymaga(?:ny|ne|nego)?\s+(?:posiadania\s+)?(?:klucza|klucz)|potrzebny\s+klucz|klucz\s+do\s+wejścia)[^|,.]{0,90}/i);
    if(key)notes.push('Wymagany klucz: '+key[0]);
    if(d.minLvl!=null||d.maxLvl!=null){
      const min=d.minLvl??d.minLevel, max=d.maxLvl??d.maxLevel;
      if(min!=null||max!=null)notes.push('Poziom wejścia: '+[min!=null?'od '+min:'',max!=null?'do '+max:''].filter(Boolean).join(' '));
    }
    return [...new Set(notes)];
  }
  // Grupa istnieje tylko wtedy, gdy silnik udostepnia dodatni identyfikator grp.
  // grp=0, null, brak pola i wartosci niepoprawne NIE oznaczaja grupy.
  // groupType i tekst tooltipa nie sa identyfikatorami konkretnej grupy.
  function monsterGroupId(p){
    const d=p?.raw?.d;
    const value=d && Object.prototype.hasOwnProperty.call(d,'grp')
      ? d.grp : (p?.grp??p?.groupId);
    if(value===null||value===undefined||value==='')return null;
    const id=Number(value);
    return Number.isSafeInteger(id)&&id>0?String(id):null;
  }
  function monsterGroupInfo(p){
    return monsterGroupId(p)!==null?'W grupie':'';
  }
  function monsterGroupMembers(selected,markers){
    const group=monsterGroupId(selected);
    if(group===null)return [];
    return markers.filter(p=>monsterGroupId(p)===group);
  }
  function previewInfo(hit){
    const p=hit.p,raw=p.raw,d=raw?.d||{},type=hit.type;
    let name=p.name||d.nick||d.name||"Nieznany element",subtitle="",src="",outfits=[];
    if(type==="monster"){
      const labels={monsterNormal:'Zwykły',monsterElite:'Elita',monsterElite2:'Elita II',monsterElite3:'Elita III',monsterColossus:'Kolos',monsterHero:'Heros',monsterTitan:'Tytan'};
      subtitle=[p.lvl?`Poziom: ${p.lvl}`:"",labels[p.monsterClass]||'Potwór',monsterGroupInfo(p)].filter(Boolean).join(" • ");
      src=imageUrl(d.icon||d.img||raw?.icon||raw?.getIcon?.());
    }else if(type==="npc"||type==="object"){
      subtitle=type==="npc"?"NPC":"Obiekt interaktywny";
      src=imageUrl(d.icon||d.img||raw?.getIcon?.());
    }else if(type==="player"||type==="hero"){
      subtitle=[d.lvl?`Poziom: ${d.lvl}`:"",d.prof?`Profesja: ${d.prof}`:"",type==="player"?PLAYER_RELATIONS[p.playerClass||"player"]:""].filter(Boolean).join(" • ")||"Gracz";
      outfits=outfitCandidates(d.outfit||d.icon||d.img||raw?.getIcon?.());
      src=outfits[0]||"";
    }else if(type==="item"){
      subtitle=p.source==="recovery"?"Przedmiot odradzający się":"Przedmiot wyrzucony";
      src=imageUrl(raw?.i?.icon||d.icon||raw?.icon||raw?.getIcon?.());
    }else if(type==="respawn"){
      subtitle=`Respawn herosa${p.lvl?` • Poziom: ${p.lvl}`:""}${checkedResp.has(`${p.x}:${p.y}:${p.nick}:${p.id??''}`)?" • Sprawdzony":""}`;
    }else if(type==="gateway"){
      name=p.name||"Przejście";subtitle=["Przejście na inną mapę",...gatewayRestrictions(p)].join(" • ");
    }
    // Pozycje elementow odczytujemy z danych gry (w kratkach mapy).
    // Dla poruszajacych sie graczy pokazujemy ostatnia otrzymana pozycje,
    // a nie wspolrzedne chwilowej interpolacji graficznej.
    const position=raw?.d||raw||p;
    const px=Number(position?.x??position?.rx??p.x);
    const py=Number(position?.y??position?.ry??p.y);
    if(Number.isFinite(px)&&Number.isFinite(py)){
      const coords=`(${Number.isInteger(px)?px:px.toFixed(1)}, ${Number.isInteger(py)?py:py.toFixed(1)})`;
      subtitle=subtitle?`${subtitle} • ${coords}`:coords;
    }
    return {name,subtitle,src,outfits,lootRange:(type==="player"||type==="hero") ? originalLootRange(d.lvl??p.lvl) : ""};
  }
  // Menu kontekstowe gracza: natywny popup Margonem, jak w Klanowicze Online.
  function playerAtPointer(event){
    if(!canvas)return null;
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return null;
    const x=(event.clientX-rect.left)*canvas.width/rect.width;
    const y=(event.clientY-rect.top)*canvas.height/rect.height;
    // Sprawdzamy tylko znaczniki graczy, nie potwory ani NPC.
    const hits=hoverHits.filter(h=>h.type==='player' && Math.hypot(h.x-x,h.y-y)<=Math.max(6,h.radius+3));
    return hits.length?hits[hits.length-1].p:null;
  }
  function showPlayerMenu(player,event){
    const eng=engine();
    if(!player||typeof eng?.interface?.showPopupMenu!=='function')return;
    const d=player.raw?.d||{};
    const nick=String(d.nick||player.name||'').trim();
    const id=Number(d.id??player.id)||0;
    if(!nick)return;
    const accountId=Number(player.raw?.getAccountId?.()||d.account||d.accountId||0)||0;
    const actions=[];
    actions.push(['Wyślij wiadomość',()=>eng.chatController?.getChatInputWrapper?.().setPrivateMessageProcedure(nick)]);
    if(id&&typeof eng.showEqManager?.update==='function'){
      actions.push(['Pokaż ekwipunek',()=>eng.showEqManager.update({
        id,account:accountId,lvl:Number(d.lvl)||0,nick,prof:String(d.prof||''),
        icon:String(d.outfit||d.icon||''),world:eng.worldConfig?.getWorldName?.()
      })]);
    }
    const encodedNick=nick.split(' ').join('_');
    actions.push(['Zaproś do przyjaciół',()=>window._g?.(`friends&a=finvite&nick=${encodedNick}`)]);
    actions.push(['Dodaj do wrogów',()=>window._g?.(`friends&a=eadd&nick=${encodedNick}`)]);
    if(id)actions.push(['Zaproś do grupy',()=>window._g?.(`party&a=inv&id=${id}`)]);
    if(accountId&&id&&typeof eng.iframeWindowManager?.newPlayerProfile==='function'){
      actions.push(['Pokaż profil',()=>eng.iframeWindowManager.newPlayerProfile({accountId,characterId:id})]);
    }
    event.preventDefault();event.stopPropagation();
    eng.interface.showPopupMenu(actions,event,{header:nick});
    requestAnimationFrame(()=>{
      document.querySelectorAll('.popup-menu-layer').forEach(layer=>{
        if(layer.querySelector('.popup-menu.show'))
          layer.style.setProperty('z-index','2147483640','important');
      });
    });
  }
  function hidePreview(){if(tip)tip.style.display="none";hoverKey=""}
  function movePreview(x,y){
    if(!tip||tip.style.display==="none")return;
    const pad=12,w=tip.offsetWidth,h=tip.offsetHeight;
    tip.style.left=Math.max(6,Math.min(innerWidth-w-6,x+pad))+"px";
    tip.style.top=Math.max(6,Math.min(innerHeight-h-6,y+pad))+"px";
  }
  function updatePreview(){
    if(!tip||!hoverPos||cfg.hoverPreview===false||!frame){hidePreview();return}
    const rect=canvas.getBoundingClientRect();
    const x=(hoverPos.x-rect.left)*canvas.width/rect.width;
    const y=(hoverPos.y-rect.top)*canvas.height/rect.height;
    const nearby=hoverHits.filter(h=>Math.hypot(h.x-x,h.y-y)<=Math.max(6,h.radius+3));
    if(!nearby.length){hidePreview();return}
    // The last drawn marker is on top; show it first when multiple overlap.
    nearby.reverse();const primary=nearby[0],key=nearby.map(h=>`${h.type}:${h.p.id??h.p.name}:${h.p.x}:${h.p.y}`).join("|");
    if(key!==hoverKey || tip.style.display==="none" || tip.dataset.taCoordFormat!=="tuple"){
      hoverKey=key;const info=previewInfo(primary);
      const img=info.src?((primary.type==='player'||primary.type==='hero')
        ?`<div class="ta-outfit" style="background-image:url('${escapeHtml(info.src)}')"></div>`
        :`<img alt="" src="${escapeHtml(info.src)}" onerror="this.style.display='none'">`):"";
      const loot=info.lootRange?`<div class="ta-tip-sub">Loot: ${escapeHtml(info.lootRange)}</div>`:"";
      const nearbyPlayers=nearby.filter(h=>h.type==="player");
      const more=primary.type==="player" && nearbyPlayers.length>1?`<div class="ta-tip-list">W tym miejscu: ${nearbyPlayers.length} graczy<br>${nearbyPlayers.filter(h=>h!==primary).slice(0,4).map(h=>escapeHtml(h.p.name||h.type)).join(" · ")}</div>`:"";
      tip.innerHTML=`<div class="ta-tip-title">${escapeHtml(info.name)}</div><div class="ta-tip-sub">${escapeHtml(info.subtitle)}</div>${loot}${img}${more}`;
      tip.style.display="block";tip.dataset.taCoordFormat="tuple";
      if(info.outfits?.length)setPreviewOutfit(info.outfits);
    }
    movePreview(hoverPos.x,hoverPos.y);
  }
  // Obszar mgly wojny z parametru visibility mapy, a nie z granic kamery.
  // Ramka obejmuje takze 2 kratki marginesu maski WarShadow.
  function getWarFogBounds(map,w,h){
    const engine=window.Engine||window.TeriashAddons?.bridge?.engine;
    const war=engine?.warShadow;
    const visibility=Number(map?.d?.visibility);
    if(!Number.isFinite(visibility)||visibility<=0||!war||war.canDraw!==true)return null;
    const hero=engine?.hero;
    const hx=Number(hero?.rx??hero?.d?.x),hy=Number(hero?.ry??hero?.d?.y);
    if(!Number.isFinite(hx)||!Number.isFinite(hy))return null;
    // Posredni promien: visibility=16 -> 17 kratek (poprzednio 18).
    const radius=visibility+Math.min(1,Math.max(0,Number(war.magin)||0));
    // Lewa i gorna granica sa o jedna kratke blize bohatera niz prawa i dolna.
    const x1=Math.max(0,hx-radius+1),y1=Math.max(0,hy-radius+1);
    const x2=Math.min(w,hx+radius),y2=Math.min(h,hy+radius);
    return x2>x1&&y2>y1?{x1,y1,x2,y2}:null;
  }
  function isInsideFog(p,bounds){
    return !!bounds && p.x>=bounds.x1 && p.x<bounds.x2 && p.y>=bounds.y1 && p.y<bounds.y2;
  }
  function rememberedMonsterKey(p){
    const id=p.id??p.raw?.d?.id??p.raw?.id;
    return id==null?null:String(id);
  }
  function syncRememberedMonsters(monsters,bounds,now,e){
    // Pobieramy rowniez NPC z listy silnika. getDrawableList() nie jest
    // gwarantowana kompletna lista w kazdej klatce.
    if(!bounds){rememberedMonsters.clear();return []}
    const candidates=new Map();
    const add=(p)=>{
      if(!p||!Number.isFinite(Number(p.x))||!Number.isFinite(Number(p.y)))return;
      const id=rememberedMonsterKey(p);if(id==null)return;
      if(!isInsideFog(p,bounds))return; // zapamietujemy tylko zaobserwowane
      candidates.set(id,p);
    };
    for(const p of monsters)add(p);
    let all=[];
    try{
      const checked=e?.npcs?.check?.();
      all=Array.isArray(checked)?checked:checked&&typeof checked==='object'?Object.values(checked):[];
    }catch{}
    for(const o of all){
      if(!o?.d)continue;
      const p=coord(o);if(!p)continue;
      let kind='';try{kind=String(o.getKind?.()||'').toLowerCase()}catch{}
      if(!isMonster(o,kind))continue;
      p.id=o.d.id??o.id;p.raw=o;p.kind=kind;
      p.name=p.name||String(o.d.nick||'');
      p.lvl=Number(o.d.lvl)||0;p.monsterClass=monsterClass(o,kind);
      add(p);
    }
    for(const [id,p] of candidates){
      const previous=rememberedMonsters.get(id);
      rememberedMonsters.set(id,{id,x:p.x,y:p.y,name:p.name,lvl:p.lvl,
        monsterClass:p.monsterClass,kind:p.kind,
        inGroup:monsterGroupId(p)!==null,
        groupId:monsterGroupId(p),lastSeen:now});
    }
    const ghosts=[];
    for(const [id,p] of rememberedMonsters){
      if(candidates.has(id))continue;
      // Gdy obszar ponownie znajduje sie w zasiegu, brak NPC oznacza
      // usuniecie znacznika. Poza zasiegiem pozostaje ostatnia pozycja.
      if(isInsideFog(p,bounds)){
        // Ochrona przed chwilowymi brakami danych podczas aktualizacji.
        if(now-p.lastSeen>500)rememberedMonsters.delete(id);
        continue;
      }
      ghosts.push({...p,remembered:true});
    }
    return ghosts;
  }
  function drawWarFogDim(map,ox,oy,scale,w,h){
    if(!cfg.visibilityFrame||!cfg.visibilityDim)return;
    const bounds=getWarFogBounds(map,w,h);
    if(!bounds)return;
    const {x1,y1,x2,y2}=bounds;
    ctx.save();ctx.fillStyle='rgba(3,10,18,.48)';
    ctx.beginPath();ctx.rect(ox,oy,w*scale,h*scale);
    ctx.rect(ox+x1*scale,oy+y1*scale,(x2-x1)*scale,(y2-y1)*scale);
    ctx.fill('evenodd');ctx.restore();
  }
  function drawWarFogBorder(map,ox,oy,scale,w,h){
    if(!cfg.visibilityFrame)return;
    const bounds=getWarFogBounds(map,w,h);
    if(!bounds)return;
    const {x1,y1,x2,y2}=bounds;
    ctx.save();ctx.beginPath();ctx.rect(ox,oy,w*scale,h*scale);ctx.clip();
    ctx.strokeStyle='#ffe45a';ctx.lineWidth=2;
    ctx.shadowColor='#ffd74a';ctx.shadowBlur=3;
    ctx.strokeRect(ox+x1*scale,oy+y1*scale,(x2-x1)*scale,(y2-y1)*scale);
    ctx.restore();
  }
  // Zbieranie stanu jest niezalezne od widocznosci okna Minimapa+.
  // Gdy okno jest zamkniete, nadal rejestrujemy odwiedzone respy,
  // obserwowane potwory i usuwamy nieaktualne zapamietane znaczniki.
  function sampleWorld(now=performance.now()){
    syncRespMap();installRespHook();
    const key=currentMapKey();
    if(key!==renderMapKey){
      renderMapKey=key;markerSnapshot=null;motion.clear();
      rememberedMonsters.clear();lastSampleAt=0;
    }
    const d=data();
    if(!d.e?.map||!key)return;
    if(!markerSnapshot||now-lastSampleAt>=SAMPLE_MS){
      markerSnapshot=getMarkers(d.e);lastSampleAt=now;
      for(const [id,state] of motion)if(now-state.seen>2000)motion.delete(id);
    }
    const ms=mapSize(d);
    const fogBounds=getWarFogBounds(d.e.map,ms.w,ms.h);
    if(cfg.rememberMonsters){
      // Nie usuwamy pamieci po zamknieciu okna: aktualizujemy ja w tle.
      syncRememberedMonsters(markerSnapshot.monsters,fogBounds,now,d.e);
    }else if(rememberedMonsters.size){
      rememberedMonsters.clear();
    }
    if(cfg.respawns!==false){
      markNearbyRespawns(d.hero,liveHeroesAtRespawns(d.e));
    }
  }
  // Niezalezny od requestAnimationFrame odczyt dziala takze po closeView().
  // Probkowanie co 150 ms jest wystarczajaco czeste dla ruchu po mapie.
  const worldSyncTimer=setInterval(()=>{
    try{sampleWorld()}catch(error){console.warn('[Minimapa+] Synchronizacja w tle:',error)}
  },150);
  sampleWorld();

  function paint(now=performance.now()){
    if(!canvas||!frame?.isConnected)return;
    sampleWorld(now);
    const d=data(),s=canvas.width,ms=mapSize(d);
    ctx.clearRect(0,0,s,s);ctx.fillStyle='#102027';ctx.fillRect(0,0,s,s);
    const w=ms.w,h=ms.h,valid=w>0&&h>0&&w<10000&&h<10000;
    const scale=valid?Math.min(s/w,s/h)*cfg.zoom:Math.max(5,s/45)*cfg.zoom;
    const ox=valid?(s-w*scale)/2:s/2-(Number(d.hero.x)||0)*scale;
    const oy=valid?(s-h*scale)/2:s/2-(Number(d.hero.y)||0)*scale;
    clickTransform=valid?{ox,oy,scale,w,h,mapId:String(d.e?.map?.getId?.()??d.e?.map?.d?.id??"")}:null;
    loadBackground(d.e);
    let terrain=false;
    if(cfg.terrain!==false&&bgImage&&bgState==="ready"){
      try{
        // Map image spans the entire tile grid. Draw using the exact same
        // tile-space transform as the custom markers (also when zoomed).
        ctx.drawImage(bgImage,ox,oy,w*scale,h*scale);
        terrain=true;
      }catch(error){bgState="error";console.warn("[Minimapa+] Tło mapy:",error)}
    }
    if(!terrain){
      ctx.strokeStyle='#24424a';ctx.lineWidth=.7;
      if(valid){const step=Math.max(1,Math.round(5/cfg.zoom));ctx.beginPath();
        for(let x=0;x<=w;x+=step){let px=ox+x*scale;ctx.moveTo(px,oy);ctx.lineTo(px,oy+h*scale)}
        for(let y=0;y<=h;y+=step){let py=oy+y*scale;ctx.moveTo(ox,py);ctx.lineTo(ox+w*scale,py)}ctx.stroke()}
    }
    drawWarFogDim(d.e?.map,ox,oy,scale,w,h);
    // Ramka warShadow jest wskaznikiem zasiegu efektu graficznego.
    // Oryginalna minimapa nie filtruje NPC na podstawie visibility,
    // wiec nie przycinamy tutaj znacznikow ani ich interakcji.
    hoverHits=[];
    // Jednakowy rozmiar wszystkich podstawowych znacznikow.
    // Rozmiar oparty na rzeczywistej szerokosci kratki: na gestych mapach male, na malych mapach wieksze.
    // Srednica <= 86% kratki ogranicza nachodzenie sasiadujacych znacznikow.
    const markerRadius=()=>Math.min(12,Math.max(1.15,scale*.43));
    const mark=(p,color,radius=3.6,type="object",dim=false)=>{
      radius=markerRadius();
      if(!p||!searchMatches(p,type))return;
      const x=ox+(p.x+.5)*scale,y=oy+(p.y+.5)*scale;
      if(x<0||x>s||y<0||y>s)return;
      hoverHits.push({p,x,y,radius,type});
      ctx.save();if(dim)ctx.globalAlpha=.40;
      ctx.fillStyle=color;ctx.strokeStyle='#081217';ctx.lineWidth=Math.min(1.2,Math.max(.7,radius*.22));
      if(type==='item'){
        // Przedmioty odradzajace sie i wyrzucone: okragle znaczniki.
        ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();ctx.stroke();
      }else{
        ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
        ctx.strokeRect(x-radius,y-radius,2*radius,2*radius);
      }
      if(cfg.labels&&p.name){ctx.font='10px Arial';ctx.fillStyle='#fff';ctx.fillText(p.name,x+radius+3,y-4)}
      ctx.restore();
    };
    if(!markerSnapshot||now-lastSampleAt>=SAMPLE_MS){
      markerSnapshot=getMarkers(d.e);lastSampleAt=now;
      // Usun nieobecne od dawna postacie, aby nie gromadzic wpisow.
      for(const [key,state] of motion)if(now-state.seen>2000)motion.delete(key);
    }
    const m=markerSnapshot;
    const fogBounds=getWarFogBounds(d.e?.map,w,h);
    // Pamiec byla juz zaktualizowana przez sampleWorld; tutaj tylko rysujemy duchy.
    const liveMonsterIds=new Set(m.monsters.map(rememberedMonsterKey).filter(id=>id!=null));
    const ghostMonsters=cfg.rememberMonsters?[...rememberedMonsters.values()]
      .filter(p=>!liveMonsterIds.has(p.id)&&!isInsideFog(p,fogBounds))
      .map(p=>({...p,remembered:true})):[];
    const occupiedHeroRespawns=liveHeroesAtRespawns(d.e);
    if(cfg.respawns!==false){
      for(const p of respPoints){
        if(respHasHero(p,occupiedHeroRespawns))continue;
        const marker={...p,name:p.nick,kind:'respawn'};
        mark(marker,color('respawn'),4,'respawn');
      }
    }
    if(cfg.gates!==false)for(const v of m.gates)mark(v,color('gateway'),3.6,'gateway');
    if(cfg.objects)for(const v of m.objects)mark(v,color('object'),2.5,'object');
    if(cfg.npcs)for(const v of m.npcs)mark(v,color('npc'),3,'npc');
    if(cfg.monsters!==false)for(const v of ghostMonsters){
      if(!['monsterHero','monsterColossus','monsterTitan'].includes(v.monsterClass))
        mark(v,color(v.monsterClass||'monsterNormal'),3.2,'monster',true);
    }
    if(cfg.monsters!==false)for(const v of m.monsters){
      if(!['monsterHero','monsterColossus','monsterTitan'].includes(v.monsterClass))
        mark(v,color(v.monsterClass||'monsterNormal'),3.2,"monster",cfg.rememberMonsters&&!!fogBounds&&!isInsideFog(v,fogBounds));
    }
    if(cfg.items!==false)for(const v of m.items){
      const key=v.source==='recovery'?'itemRecovery':v.rarity==='legendary'?'itemLegendary':v.rarity==='heroic'?'itemHeroic':v.rarity==='unique'?'itemUnique':'itemNormal';
      mark(v,color(key),3,"item");
    }
    if(cfg.monsters!==false)for(const v of ghostMonsters){
      if(['monsterHero','monsterColossus','monsterTitan'].includes(v.monsterClass))
        mark(v,color(v.monsterClass),3.2,'monster',true);
    }
    // Rangi heros/kolos/tytan sa rysowane nad innymi obiektami.
    if(cfg.monsters!==false)for(const v of m.monsters){
      if(['monsterHero','monsterColossus','monsterTitan'].includes(v.monsterClass))
        mark(v,color(v.monsterClass),3.2,'monster',cfg.rememberMonsters&&!!fogBounds&&!isInsideFog(v,fogBounds));
    }
    // Specjalne ikony sa niezalezne od widocznosci zwyklych kwadratow NPC.
    drawNpcIcons(m.npcs,ox,oy,scale,s);
    if(cfg.players)for(const v of m.players)mark(smoothPosition(v,'player',now),color(v.playerClass||'player'),3.5,'player');
    const own=coord(d.hero);
    if(own)mark(smoothPosition({...own,id:d.hero.id??'self',raw:{d:d.hero},kind:'hero'},'hero',now),color('hero'),5,'hero');
    // Rysuj ramki NA KONCU, aby NPC, przedmioty i gracze ich nie zaslaniali.
    if(cfg.respawns!==false){
      for(const p of respPoints){
        const key=respKey(p);
        if(!searchMatches({...p,name:p.nick},"respawn")||!checkedResp.has(key)||respHasHero(p,occupiedHeroRespawns))continue;
        const x=ox+(p.x+.5)*scale,y=oy+(p.y+.5)*scale;
        if(x<0||x>s||y<0||y>s)continue;
        ctx.save();
        // Ramka przylega do obwodu znacznika respa (bez duzego marginesu).
        const half=markerRadius()+1.2;
        ctx.strokeStyle=color('respawnCheckedBorder');ctx.lineWidth=2;
        ctx.shadowColor=color('respawnCheckedBorder');ctx.shadowBlur=1;
        ctx.strokeRect(x-half,y-half,half*2,half*2);
        ctx.restore();
      }
    }

    // Hover group outline is drawn above all markers; no permanent recoloring.
    if(cfg.highlightMonsterGroup!==false&&hoverPos&&cfg.monsters!==false){
      const rect=canvas.getBoundingClientRect();
      const px=(hoverPos.x-rect.left)*canvas.width/rect.width;
      const py=(hoverPos.y-rect.top)*canvas.height/rect.height;
      const hits=hoverHits.filter(hit=>hit.type==='monster'&&Math.hypot(hit.x-px,hit.y-py)<=Math.max(6,hit.radius+3));
      const selected=hits[hits.length-1]?.p;
      if(selected&&monsterGroupId(selected)!==null){
        const members=monsterGroupMembers(selected,[...ghostMonsters,...m.monsters]);
        const ids=new Set(members.map(rememberedMonsterKey));
        for(const hit of hoverHits){
          if(hit.type!=='monster'||!ids.has(rememberedMonsterKey(hit.p)))continue;
          const r=hit.radius+2;
          ctx.save();ctx.strokeStyle=color('monsterGroupBorder');ctx.lineWidth=2.4;
          ctx.shadowColor=color('monsterGroupBorder');ctx.shadowBlur=5;
          ctx.strokeRect(hit.x-r,hit.y-r,r*2,r*2);ctx.restore();
        }
      }
    }
    drawWarFogBorder(d.e?.map,ox,oy,scale,w,h);
    note=valid?`Mapa ${w}×${h} • NPC: ${m.npcs.length} • potwory: ${m.monsters.length} • przedmioty: ${m.items.length} • gracze: ${m.players.length} • przejścia: ${m.gates.length} • respy: ${respPoints.length}`:'Brak wymiarów mapy';
    updatePreview();
    const footer=frame.querySelector('.footer');
    if(footer)footer.textContent=(d.mapName||'Margonem')+' • '+(d.hero?.x??'?')+','+(d.hero?.y??'?')+' • '+note+(terrain?' • teren: grafika':` • teren: ${bgState==='loading'?'ładowanie':bgState==='error'?'błąd':'siatka'}`);
  }
  // requestAnimationFrame daje plynne odswiezanie (do 60 FPS),
  // podczas gdy kosztowne pobieranie list pozostaje ograniczone do 80 ms.
  function loop(time){
    if(!frame?.isConnected)return;
    paint(time);
    raf=requestAnimationFrame(loop);
  }
  function place(){
    if(!frame||!canvas)return;
    cfg.x=cfg.x==null?Math.max(5,innerWidth-cfg.size-300):Math.max(0,Math.min(innerWidth-cfg.size,cfg.x));
    cfg.y=Math.max(0,Math.min(innerHeight-50,cfg.y));
    frame.style.left=cfg.x+"px";frame.style.top=cfg.y+"px";
    frame.style.width=cfg.size+"px";
    // Zmiana width/height kasuje caly canvas, nawet przy tej samej wartosci.
    // Podczas przesuwania okna NIE resetujemy bufora rysowania.
    if(canvas.width!==cfg.size)canvas.width=cfg.size;
    if(canvas.height!==cfg.size)canvas.height=cfg.size;
  }
  function render(){
    if(frame)return;
    frame=document.createElement("div");frame.id="ta-mm";
    frame.innerHTML='<div class="head"><span class="ta-mm-head-title">MINIMAPA+</span><span class="ta-mm-search-wrap"><input class="ta-mm-search" type="search" placeholder="Szukaj..." aria-label="Szukaj na minimapie" autocomplete="off" spellcheck="false"><span class="ta-mm-search-help" tabindex="0" role="note" aria-label="Informacje o wyszukiwaniu">i</span></span><span class="ta-mm-head-actions"><button data-act="settings" title="Ustawienia">⚙</button> <button data-act="hide" title="Ukryj">×</button></span></div><canvas></canvas><div class="footer">Ładowanie…</div>';
    document.body.appendChild(frame);canvas=frame.querySelector("canvas");ctx=canvas.getContext("2d");lastNativeCursor="";syncNativeCursor();
    tip=document.createElement("div");tip.id="ta-mm-preview";document.body.appendChild(tip);
    canvas.addEventListener("pointermove",e=>{hoverPos={x:e.clientX,y:e.clientY};updatePreview()});
    canvas.addEventListener("pointerleave",()=>{hoverPos=null;hidePreview()});
    canvas.addEventListener('contextmenu',event=>{
      const player=playerAtPointer(event);
      if(player)showPlayerMenu(player,event);
    });
    // Use exactly the same tile-space transform as paint(), including zoom.
    canvas.addEventListener("click",e=>{
      if(e.button!==0||!clickTransform)return;
      const t=clickTransform,rect=canvas.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      const px=(e.clientX-rect.left)*canvas.width/rect.width;
      const py=(e.clientY-rect.top)*canvas.height/rect.height;
      const x=Math.floor((px-t.ox)/t.scale),y=Math.floor((py-t.oy)/t.scale);
      if(x<0||y<0||x>=t.w||y>=t.h)return;
      const eng=engine();
      if(typeof eng?.hero?.autoGoTo!=="function")return;
      const currentMap=String(eng?.map?.getId?.()??eng?.map?.d?.id??"");
      if(t.mapId!==currentMap)return;
      try{eng.hero.autoGoTo({x,y},false)}
      catch(error){console.warn("[Minimapa+] Nie udalo sie rozpoczac ruchu:",error)}
    });
    const searchInput=frame.querySelector(".ta-mm-search");
    searchInput.value=searchQuery;
    searchInput.addEventListener("input",()=>{searchQuery=searchInput.value;hoverPos=null;hidePreview()});
    frame.querySelector('[data-act="settings"]').onclick=openSettings;
    frame.querySelector('[data-act="hide"]').onclick=()=>{cfg.visible=false;save();closeView()};
    const head=frame.querySelector(".head");
    head.addEventListener("pointerdown",e=>{if(e.target.closest("button, input, .ta-mm-search-help"))return;drag={x:e.clientX,y:e.clientY,left:cfg.x,top:cfg.y};head.setPointerCapture(e.pointerId)});
    head.addEventListener("pointermove",e=>{if(!drag)return;cfg.x=drag.left+e.clientX-drag.x;cfg.y=drag.top+e.clientY-drag.y;place()});
    head.addEventListener("pointerup",()=>{drag=null;save()});
    // Scroll nie zmienia skali mapy; rozmiar okna reguluje tylko opcja Rozmiar (px).
    place();loop();
  }
  function closeView(){markerSnapshot=null;motion.clear();lastSampleAt=0;clickTransform=null;cancelAnimationFrame(raf);tip?.remove();tip=null;hoverPos=null;hoverHits=[];hoverKey="";frame?.remove();frame=null;canvas=null;ctx=null;closeSettings()}
  function openSettings(){
    if(menu){closeSettings();return}
    menu=document.createElement("div");menu.id="ta-mm-settings";document.body.appendChild(menu);
    menu.style.top=Math.max(12,Math.min(innerHeight-280,(cfg.y||90)))+"px";
    menu.style.left=Math.max(12,Math.min(innerWidth-282,(cfg.x||100)+cfg.size+8))+"px";
    const colorControls=Object.entries(COLOR_LABELS).map(([key,label])=>`<label>${escapeHtml(label)}<input type="color" data-color="${key}" value="${color(key)}"></label>`).join('');
    menu.innerHTML=`<div class="ta-settings-body"><strong>Minimapa+ — ustawienia</strong>
      <label>Klawisz otwierania minimapy<input type="text" data-k="hotkey" value="${keyLabel(cfg.hotkey)}" readonly title="Kliknij i nacisnij wybrany klawisz. Escape anuluje, Backspace ustawia Q."></label>
      <label>Rozmiar (px)<input type="number" data-k="size" min="160" max="1100" value="${cfg.size}"></label>
      <label>Gracze<input type="checkbox" data-k="players" ${cfg.players?"checked":""}></label>
      <label>NPC<input type="checkbox" data-k="npcs" ${cfg.npcs?"checked":""}></label>
      <label>Znaczniki nad NPC<input type="checkbox" data-k="npcIcons" ${cfg.npcIcons!==false?"checked":""}></label>
      <label>Potwory<input type="checkbox" data-k="monsters" ${cfg.monsters!==false?"checked":""}></label>
      <label>Przedmioty (odradzające się i wyrzucone)<input type="checkbox" data-k="items" ${cfg.items!==false?"checked":""}></label>
      <label>Grafika mapy<input type="checkbox" data-k="terrain" ${cfg.terrain!==false?"checked":""}></label>
      <label>Obiekty interaktywne<input type="checkbox" data-k="objects" ${cfg.objects?"checked":""}></label>
      <label>Respawny herosów<input type="checkbox" data-k="respawns" ${cfg.respawns!==false?"checked":""}></label>
      <label>Przejścia (fioletowe kwadraty)<input type="checkbox" data-k="gates" ${cfg.gates!==false?"checked":""}></label>
      <label>Podgląd elementów po najechaniu<input type="checkbox" data-k="hoverPreview" ${cfg.hoverPreview!==false?"checked":""}></label>
      <label>Ramka mgły wojny<input type="checkbox" data-k="visibilityFrame" ${cfg.visibilityFrame?"checked":""}></label>
      <label>Przyciemnij poza ramką<input type="checkbox" data-k="visibilityDim" ${cfg.visibilityDim?"checked":""}></label>
      <label>Zapamiętuj potwory poza mgłą<input type="checkbox" data-k="rememberMonsters" ${cfg.rememberMonsters?"checked":""}></label>
      <label>Podświetl grupę potworów po najechaniu<input type="checkbox" data-k="highlightMonsterGroup" ${cfg.highlightMonsterGroup!==false?"checked":""}></label>
      <label>Podpisy<input type="checkbox" data-k="labels" ${cfg.labels?"checked":""}></label>
      <strong>Kolory poszczególnych znaczników</strong><div class="ta-colors">${colorControls}</div></div>
      <div class="ta-settings-footer"><button data-a="resetcolors" type="button">Przywróć domyślne kolory</button>
      <button data-a="save">Zapisz</button><button data-a="close">Zamknij</button></div>
      `;
    const hotkeyInput=menu.querySelector('[data-k="hotkey"]');
    let pendingHotkey=cfg.hotkey;
    hotkeyInput.addEventListener("focus",()=>{hotkeyInput.value="Naciśnij klawisz…"});
    hotkeyInput.addEventListener("blur",()=>{hotkeyInput.value=keyLabel(pendingHotkey)});
    hotkeyInput.addEventListener("keydown",event=>{
      event.preventDefault();event.stopImmediatePropagation();
      if(event.code==="Escape"){hotkeyInput.blur();return}
      if(event.code==="Backspace"||event.code==="Delete"){
        pendingHotkey="KeyQ";hotkeyInput.value="Q";hotkeyInput.blur();return;
      }
      if(event.repeat||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey)return;
      if(!/^((Key[A-Z])|(Digit[0-9])|(F(?:[1-9]|1[0-2])))$/.test(event.code))return;
      pendingHotkey=event.code;hotkeyInput.value=keyLabel(pendingHotkey);hotkeyInput.blur();
    },true);
    menu.querySelector('[data-a="resetcolors"]').onclick=()=>{
      menu.querySelectorAll('[data-color]').forEach(input=>input.value=DEFAULT_COLORS[input.dataset.color]);
    };
    menu.querySelector('[data-a="close"]').onclick=closeSettings;
    menu.querySelector('[data-a="save"]').onclick=()=>{
      for(const k of ["players","npcs","monsters","items","gates","respawns","labels","terrain","objects","hoverPreview","npcIcons","visibilityFrame","visibilityDim","rememberMonsters","highlightMonsterGroup"])cfg[k]=menu.querySelector(`[data-k="${k}"]`).checked;
      cfg.hotkey=pendingHotkey;
      cfg.size=Math.max(160,Math.min(1100,Number(menu.querySelector('[data-k="size"]').value)||500));
       cfg.zoom=1;
      menu.querySelectorAll('[data-color]').forEach(input=>{cfg.colors[input.dataset.color]=input.value});
      save();place();
    };
  }
  function closeSettings(){menu?.remove();menu=null}
  function toggle(){cfg.visible=!cfg.visible;save();cfg.visible?render():closeView()}
  // Skrot konfigurowalny; dziala tylko w grze i nie przechwytuje pisania.
  function onKeyDown(event){
    if(event.code!==cfg.hotkey || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey)return;
    const el=event.target;
    if(el?.isContentEditable || el?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]'))return;
    if(!window.Engine)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    toggle();
  }
  document.addEventListener("keydown",onKeyDown,true);
  function destroy(){clearInterval(worldSyncTimer);clearInterval(respSyncTimer);if(respHookTarget&&respHookOriginal&&respHookTarget.updateWindowMiniMapRespPos===respHookOriginal.wrapped)respHookTarget.updateWindowMiniMapRespPos=respHookOriginal.fn;document.removeEventListener("keydown",onKeyDown,true);closeView();css.remove();delete window.TeriashMinimapPlus}
  function diagnostics(){
    const e=engine();const raw=safeDrawable(e?.npcs);
    const groups={};for(const o of raw){
      if(!o?.d)continue;
      let kind='BRAK';try{kind=String(o.getKind?.()||'BRAK')}catch{}
      groups[kind]=(groups[kind]||0)+1;
    }
    const m=getMarkers(e);
    const result={version:'0.5.43',map:e?.map?.d?.name,rawNpcs:raw.length,
      groups,monsters:m.monsters.length,npcs:m.npcs.length,
      groundItems:safeGroundItems(e).length,items:m.items.length};
    console.table(result.groups);console.log('[Minimapa+] Diagnostyka',result);
    return result;
  }
  window.TeriashMinimapPlus={openSettings,toggle,destroy,diagnostics,version:'0.5.43'};
  if(cfg.visible)render();
})();
