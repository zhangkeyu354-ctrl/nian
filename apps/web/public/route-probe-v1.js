/* Shared, standalone browser-only route probe. Kept independent of the game
 * bundle: only loaded when a visitor opens diagnostics, not while playing. */
(function(root) {
  "use strict";
  var lines = [
    { url:"https://43-132-188-224.sslip.io/", name:"主站" },
    { url:"https://152-175-245-117.sslip.io/", name:"备用线路 1" },
    { url:"https://152.175.245.117.nip.io/", name:"备用线路 2" }
  ];
  var timeout=2600, tries=3, cooldown=30000;
  function supported() {
    if(!(typeof root.fetch==="function" && typeof root.AbortController==="function" &&
      typeof root.Promise==="function" && typeof root.Request==="function" && root.crypto && typeof root.crypto.getRandomValues==="function"))return false;
    try{var r=new root.Request(lines[0].url,{credentials:"omit",referrer:"",referrerPolicy:"no-referrer"});return r.credentials==="omit" && r.referrer==="" && r.referrerPolicy==="no-referrer";}catch(e){return false;}
  }
  function clock() { return root.performance && typeof root.performance.now==="function" ? root.performance.now() : Date.now(); }
  function nonce() {
    var bytes=new Uint8Array(16), out="";
    root.crypto.getRandomValues(bytes);
    for(var i=0;i<bytes.length;i++) out+=("0"+bytes[i].toString(16)).slice(-2);
    return out;
  }
  function sample(line, signal) {
    if(signal && signal.aborted) return Promise.resolve(null);
    var controller=new root.AbortController(), n=nonce(), start=clock(), timer, stop;
    function clean() { clearTimeout(timer); if(signal) signal.removeEventListener("abort",stop); }
    return new Promise(function(resolve) {
      var done=false;
      function finish(value){if(done)return;done=true;clean();resolve(value);}
      stop=function(){finish(null);controller.abort();};
      if(signal) signal.addEventListener("abort",stop);
      timer=setTimeout(stop,timeout);
      // GET/simple CORS, no cookies even on the current origin, no room URL
      // or Referer, no custom headers, no redirects, unique random challenge.
      Promise.resolve().then(function() {
        return root.fetch(line.url+"route-probe/v1?n="+n,{
          method:"GET", mode:"cors", credentials:"omit", cache:"no-store",
          redirect:"error", referrer:"", referrerPolicy:"no-referrer", signal:controller.signal
        });
      }).then(function(r) {
        if(r.status!==200 || r.type==="opaque" || r.type==="opaqueredirect" || r.redirected ||
          !/^text\/plain(?:;|$)/i.test(r.headers.get("content-type")||"") ||
          Number(r.headers.get("content-length")||0)>100) return null;
        return r.text();
      }).then(function(body){
        finish(body==="zl-route-v1:"+n ? Math.max(0,Math.round(clock()-start)) : null);
      }).catch(function(){finish(null);});
    });
  }
  function summarize(line, samples) {
    var good=samples.filter(function(x){return typeof x==="number" && isFinite(x) && x>=0;}).sort(function(a,b){return a-b;});
    var m=good.length?Math.round((good[Math.floor((good.length-1)/2)]+good[Math.floor(good.length/2)])/2):null;
    return {url:line.url,name:line.name,passed:good.length,total:samples.length,ms:m};
  }
  function compare(a,b){return b.passed-a.passed||(a.ms===null?Infinity:a.ms)-(b.ms===null?Infinity:b.ms);}
  function clearlyFaster(a,b){return b.ms!==null && a.ms!==null && (b.ms-a.ms)>=Math.max(80,b.ms*0.20);}
  function choose(results,current) {
    var eligible=results.filter(function(x){return x.passed>=2;}).sort(compare);
    if(!eligible.length) return {url:null,kind:"none"};
    var best=eligible[0], here=eligible.filter(function(x){return x.url===current;})[0];
    // Keep a reliable current line when speed differences are small. Never
    // suggest a switch because of one lucky result or a negligible lead.
    if(here && here.passed===best.passed && !clearlyFaster(best,here)) {
      return {url:here.url,kind:"stay"};
    }
    var second=eligible[1];
    if(second && second.passed===best.passed && !clearlyFaster(best,second)) {
      return {url:null,kind:"similar"};
    }
    return {url:best.url,kind:best.passed===3?"recommend":"available"};
  }
  function resultText(result) {
    if(!result) return "待检测";
    if(!result.passed) return "未测通 · 0/"+result.total+" 次";
    return (result.passed===result.total?"已测通":"暂不稳定")+" · "+
      result.ms+" ms · "+result.passed+"/"+result.total+" 次";
  }
  function message(result,current) {
    if(!result) return "轻量检测只需少量流量，不影响手动打开网址。";
    var name=lines.filter(function(x){return x.url===result.url;})[0];
    if(result.kind==="stay") return "当前线路未明显落后，可继续使用。";
    if(result.kind==="recommend") return "本次建议："+name.name+"。你可以手动打开。";
    if(result.kind==="available") return "本次可尝试："+name.name+"，仍有超时，请实际体验。";
    if(result.kind==="similar") return "本次可用线路速度接近，可任选成功次数多的入口。";
    return "暂未测出稳定线路；可能是超时、浏览器限制或服务暂不可用，仍可手动尝试。";
  }
  function measure(signal) {
    if(!supported()) return Promise.resolve(null);
    // Each path is tested once per round, in parallel, 3 rounds total. All
    // outcomes counted; median of successful samples rather than lucky best.
    var samples=lines.map(function(){return [];});
    function round(i) {
      if(signal && signal.aborted) return Promise.resolve(null);
      if(i===tries) return Promise.resolve(lines.map(function(l,j){return summarize(l,samples[j]);}));
      return Promise.all(lines.map(function(l,j){return sample(l,signal).then(function(x){samples[j].push(x);});}))
        .then(function(){return round(i+1);});
    }
    return round(0);
  }

  // Optional plain HTML adapter for the light diagnostic page and migration
  // page. Links/readonly fields are ordinary HTML and remain without JS.
  function mount(section) {
    var current=section.getAttribute("data-current") || "";
    if(!current || current==="auto") current=location.origin+"/";
    var status=section.querySelector("[data-route-status]"),button=section.querySelector("[data-route-retry]");
    var cards=section.querySelectorAll("[data-route-url]"),last=0,controller,tick;
    function show(s){if(status)status.textContent=s;}
    function readyButton() {
      if(!button)return;
      var left=Math.max(0,Math.ceil((last+cooldown-Date.now())/1000));
      button.disabled=!!left;
      button.textContent=left?"重新检测 ("+left+"秒)":"重新检测";
      if(!left){clearInterval(tick);tick=undefined;}
    }
    function run() {
      if(last && Date.now()-last<cooldown)return;
      if(!supported()) {show("此浏览器暂不支持自动检测，请直接打开下方网址。");return;}
      last=Date.now();controller=new root.AbortController();
      if(button){readyButton();tick=setInterval(readyButton,1000);}
      show("正在进行 3 次短检测… 手动入口仍可直接使用。");
      var active=controller;
      measure(active.signal).then(function(results) {
        if(controller!==active || !results)return;
        controller=null;
        var decision=choose(results,current);
        for(var i=0;i<cards.length;i++){
          var card=cards[i], url=card.getAttribute("data-route-url"),
            r=results.filter(function(x){return x.url===url;})[0], text=card.querySelector("[data-route-result]");
          if(text)text.textContent=resultText(r);
          if(decision.url===url && decision.kind!=="stay")card.setAttribute("data-recommended","true");
          else card.removeAttribute("data-recommended");
        }
        show(message(decision,current));
      }).catch(function(){if(controller===active){controller=null;show("检测未完成，请手动尝试入口。");}});
    }
    for(var j=0;j<cards.length;j++) (function(card){
      var copy=card.querySelector("[data-route-copy]"),field=card.querySelector("input"),feedback=card.querySelector("[data-route-copy-status]");
      if(!copy||!field)return;
      copy.hidden=false;
      function notice(text){if(feedback)feedback.textContent=text;}
      function fallback(){field.focus();field.select();try{field.setSelectionRange(0,field.value.length);}catch(e){}
        var ok=false;try{ok=document.execCommand("copy");}catch(e){}
        notice(ok?"网址已复制":"请长按上方网址复制。");}
      copy.addEventListener("click",function(){
        if(navigator.clipboard && navigator.clipboard.writeText) {
          try {navigator.clipboard.writeText(field.value).then(function(){notice("网址已复制");},fallback);}
          catch(e){fallback();}
        }else fallback();
      });
    })(cards[j]);
    if(button){button.hidden=false;button.addEventListener("click",run);}
    root.addEventListener("pagehide",function(){
      if(controller){controller.abort();controller=null;show("检测已停止，请稍后重测或手动打开网址。");}
      clearInterval(tick);tick=undefined;
    });
    root.addEventListener("pageshow",function(e){if(e.persisted && last && button){readyButton();if(button.disabled)tick=setInterval(readyButton,1000);}});
    if(section.hasAttribute("data-auto-route-probe"))run();
  }
  root.ZailaiRouteProbe={lines:lines, supported:supported, measure:measure, summarize:summarize,
    choose:choose,resultText:resultText,message:message,mount:mount,cooldown:cooldown};
})(typeof window==="object"?window:globalThis);