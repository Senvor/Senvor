(function(){
  var tree=document.getElementById('tree'),trait=document.getElementById('trait');
  var TRAITS=['Quick learner','Night owl','Stubborn','Lucky','Curious','Steady hands','Restless','Cheerful'];
  var line=[],counter=0;
  function rnd(n){return Math.floor(Math.random()*n)}
  function first(){
    var bits=[];for(var i=0;i<32;i++)bits.push(Math.random()<.5);
    return {bits:bits,hue:rnd(360),trait:TRAITS[rnd(TRAITS.length)],founder:true};
  }
  function child(p){
    var bits=p.bits.map(function(b){return Math.random()<.12?!b:b});
    var mutated=false;
    var hue=(p.hue+rnd(41)-20+360)%360;
    var t=p.trait;
    if(Math.random()<.35){t=TRAITS[rnd(TRAITS.length)];mutated=true}
    return {bits:bits,hue:hue,trait:t,mutated:mutated};
  }
  function draw(c,g){
    var x=c.getContext('2d');x.clearRect(0,0,8,8);
    x.fillStyle='hsl('+g.hue+' 70% 58%)';
    for(var y=0;y<8;y++)for(var i=0;i<4;i++){
      if(g.bits[y*4+i]){x.fillRect(i,y,1,1);x.fillRect(7-i,y,1,1)}
    }
    x.fillStyle='#0f0f0f';x.fillRect(2,3,1,1);x.fillRect(5,3,1,1);
  }
  var sel=0;
  function describe(g){
    if(g.founder)return 'Gen '+g.n+' starts a new line: '+g.trait.toLowerCase()+'.';
    return g.mutated?'Gen '+g.n+' mutated: now '+g.trait.toLowerCase()+'.':'Gen '+g.n+' inherited: '+g.trait.toLowerCase()+'.';
  }
  // Tapping a creature shows its details without rebuilding (and re-animating) the whole tree.
  function select(idx){
    sel=idx;
    var kids=tree.children;
    for(var i=0;i<kids.length;i++)kids[i].classList.toggle('sel',i===idx);
    var g=line[idx];
    trait.textContent=describe(g)+' Colour hue '+g.hue+'°.';
  }
  function render(mode){
    tree.innerHTML='';
    line.forEach(function(g,idx){
      var d=document.createElement('div');d.className='gen';
      if(mode==='intro'){d.className+=' intro';d.style.setProperty('--i',idx)}
      if(mode==='new'){
        if(idx===line.length-1)d.className+=' new'+(g.mutated?' mut':'');
        else if(idx===line.length-2)d.className+=' linking';
      }
      var c=document.createElement('canvas');c.width=8;c.height=8;
      c.setAttribute('role','button');c.tabIndex=0;
      c.setAttribute('aria-label','Generation '+g.n+', trait: '+g.trait+'. Press to inspect.');
      draw(c,g);
      c.addEventListener('click',function(){select(idx)});
      c.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();select(idx)}});
      var s=document.createElement('small');s.textContent='Gen '+g.n;
      d.appendChild(c);d.appendChild(s);tree.appendChild(d);
    });
    sel=line.length-1;
    tree.lastChild.classList.add('sel');
    trait.textContent=describe(line[sel]);
  }
  function add(g){g.n=++counter;line.push(g);if(line.length>6)line.shift()}
  function startLine(){line=[];counter=0;add(first());add(child(line[0]));add(child(line[1]))}
  startLine();
  render('intro');
  document.getElementById('next').addEventListener('click',function(){add(child(line[line.length-1]));render('new')});
  document.getElementById('reset').addEventListener('click',function(){
    startLine();
    tree.style.setProperty('--b','0s');   // fresh creatures pop in straight away instead of after the page-load delay
    render('intro');
  });
  // Save the selected creature as a crisp 256x256 PNG (8x8 pixels scaled up with no smoothing).
  document.getElementById('save').addEventListener('click',function(){
    var g=line[sel];if(!g)return;
    var small=document.createElement('canvas');small.width=small.height=8;draw(small,g);
    var big=document.createElement('canvas');big.width=big.height=256;
    var x=big.getContext('2d');x.imageSmoothingEnabled=false;
    x.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--card').trim()||'#171717';
    x.fillRect(0,0,256,256);x.drawImage(small,0,0,256,256);
    big.toBlob(function(blob){
      var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='senvor-bloodline-gen-'+g.n+'.png';
      document.body.appendChild(a);a.click();document.body.removeChild(a);
      setTimeout(function(){URL.revokeObjectURL(a.href)},1000);
      if(window.senvorToast)window.senvorToast('Saved Gen '+g.n+' as a PNG');
    });
  });

  // Icons taken from pixelarticons (https://github.com/halfmage/pixelarticons), MIT License, (c) 2019 Gerrit Halfmann.
  // Every icon is drawn on pixelarticons' 24x24 grid (one art pixel = 2 units), so they all share one viewBox and scale together.
  var RAW={
    web:'<path d="M6 2h12v2H6zm0 18h12v2H6zM4 4h2v2H4zm5 0h2v2H9zm0 14h2v2H9zm4 0h2v2h-2zM7 6h2v12H7zm8 0h2v12h-2zm-2-2h2v2h-2zm7 0h-2v2h2zM2 6h2v12H2zm20 0h-2v12h2zM4 18h2v2H4zm16 0h-2v2h2z"/><path d="M3 11h18v2H3z"/>',
    css:'<path d="M2 2h20v2h-20zM2 4h2v2h-2zM20 4h2v2h-2zM2 6h2v2h-2zM8 6h8v2h-8zM20 6h2v2h-2zM2 8h2v2h-2zM14 8h2v2h-2zM20 8h2v2h-2zM2 10h2v2h-2zM10 10h6v2h-6zM20 10h2v2h-2zM2 12h2v2h-2zM14 12h2v2h-2zM20 12h2v2h-2zM4 14h2v2h-2zM8 14h8v2h-8zM18 14h2v2h-2zM4 16h2v2h-2zM18 16h2v2h-2zM6 18h2v2h-2zM16 18h2v2h-2zM8 20h8v2h-8z"/>',
    js:'<path d="M6 4h4v2H6zm12 0h-4v2h4zM6 20h4v-2H6zm12 0h-4v-2h4zM4 6h2v5H4zm16 0h-2v5h2zM4 18h2v-5H4zm16 0h-2v-5h2zM2 11h2v2H2zm20 0h-2v2h2z"/>',
    java:'<path d="M4 4h16v2H4zm0 2h2v8H4zm2 8h10v2H6zm14-8h2v4h-2zm-2 4h2v2h-2zm-2-4h2v8h-2zM2 18h18v2H2z"/>',
    godot:'<path d="M4 4h16v2H4zm0 14h16v2H4zM2 6h2v12H2zm18 0h2v12h-2zM8 9h2v6H8z"/><path d="M6 11h6v2H6zm8-2h2v2h-2zm2 4h2v2h-2z"/>',
    py:'<path d="M4 20H20V22H2V18H4V20ZM8 8H12V12H14V4H16V12H18V16H20V8H22V20H20V18H4V14H6V16H16V14H6V12H10V10H6V8H4V6H6V4H8V8ZM4 10H2V8H4V10ZM4 6H2V4H4V6ZM12 6H10V4H8V2H14V4H12V6Z"/>',
    cpp:'<path d="M7 3h2v2H7zm8 10h2v2h-2zM5 5h2v4H5zm8 10h2v4h-2zM9 5h2v4H9zm8 10h2v4h-2zM7 9h2v2H7zm8 10h2v2h-2zM13 3h4v2h-4zM5 13h4v2H5zm10-8h2v4h-2zM7 15h2v4H7zm6-6h6v2h-6zM5 19h6v2H5z"/>',
    board:'<path d="M4 2h16v2H4zm0 18h16v2H4zM2 4h2v16H2zm18 0h2v16h-2zM8 6h2v2H8zm8 12h-2v-2h2zM6 8h2v2H6zm12 8h-2v-2h2zM8 10h2v2H8zm8 4h-2v-2h2zm-6-6h6v2h-6zm4 8H8v-2h6zm2-12h2v4h-2zM8 20H6v-4h2z"/>',
    zap:'<path d="M4 13h8v6h2v2h-2v2h-2v-8H2v-4h2v2Zm12 6h-2v-2h2v2Zm2-2h-2v-2h2v2Zm2-2h-2v-2h2v2Zm-6-6h8v4h-2v-2h-8V5h-2V3h2V1h2v8Zm-8 2H4V9h2v2Zm2-2H6V7h2v2Zm2-2H8V5h2v2Z"/>',
    shapes:'<path d="M2 13h9v2H2zm0 2h2v5H2zm0 5h9v2H2zm7-5h2v5H9zm6-2h5v2h-5zm-2 2h2v5h-2zm2 5h5v2h-5zm5-5h2v5h-2zM7 9h10v2H7zm0-2h2v2H7zm2-3h2v3H9zm2-2h2v2h-2zm2 2h2v3h-2zm2 3h2v2h-2z"/>',
    ghost:'<path d="M8 2h8v2h-8zM6 4h2v2h-2zM16 4h2v2h-2zM4 6h2v2h-2zM18 6h2v2h-2zM4 8h2v2h-2zM8 8h2v2h-2zM14 8h2v2h-2zM18 8h2v2h-2zM2 10h2v2h-2zM8 10h2v2h-2zM14 10h2v2h-2zM20 10h2v2h-2zM2 12h2v2h-2zM20 12h2v2h-2zM2 14h2v2h-2zM20 14h2v2h-2zM2 16h2v2h-2zM20 16h2v2h-2zM2 18h2v2h-2zM6 18h2v2h-2zM16 18h2v2h-2zM20 18h2v2h-2zM2 20h4v2h-4zM8 20h8v2h-8zM18 20h4v2h-4z"/>',
    scissors:'<path d="M5 2h4v2H5zm0 12h4v2H5zm0-6h4v2H5zm0 12h4v2H5zM3 4h2v4H3zm0 12h2v4H3zM9 4h2v4H9zm0 12h2v4H9zm0-8h2v2H9zm2 2h2v2h-2zm-2 4h2v2H9zm2-2h2v2h-2zm2-2h2v2h-2zm2 4h2v2h-2zm2 2h2v2h-2zm2 2h2v2h-2zM15 8h2v2h-2zm2-2h2v2h-2zm2-2h2v2h-2z"/>',
    usb:'<path d="M19 22H5V20H19V22ZM7 13H17V4H19V13H21V20H19V15H5V20H3V13H5V4H7V13ZM11 11H9V6H11V11ZM15 11H13V6H15V11ZM17 4H7V2H17V4Z"/>'
  };
  function ic(n){return'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" shape-rendering="crispEdges" fill="currentColor">'+RAW[n]+'</svg>'}
  function tag(sel,map){document.querySelectorAll(sel).forEach(function(el){var k=el.textContent.trim();if(map[k])el.insertAdjacentHTML('afterbegin',ic(map[k]))})}
  tag('.chips li',{HTML:'web',CSS:'css',JavaScript:'js',Java:'java',GDScript:'godot',Python:'py','C++':'cpp',Aseprite:'ghost',Canva:'shapes',CapCut:'scissors',KiCad:'board',Arduino:'usb',EasyEDA:'zap'});

  // Discord profile links need a numeric user ID, so instead of linking, these copy the username.
  document.querySelectorAll('[data-copy]').forEach(function(a){
    a.addEventListener('click',function(e){
      e.preventDefault();
      var text=a.getAttribute('data-copy'),t=a.querySelector('span')||a,old=t.textContent;
      function done(){
        t.setAttribute('aria-live','polite');t.textContent='Copied!';
        setTimeout(function(){t.textContent=old},1500);
      }
      function fallback(){
        var ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');
        ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();
        var ok=false;try{ok=document.execCommand('copy')}catch(err){}
        document.body.removeChild(ta);
        if(ok)done();else window.open(a.href,'_blank','noopener');
      }
      if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(text).then(done,fallback);
      else fallback();
    });
  });

})();

// ---------- Toast (small pixel notification) ----------
(function(){
  var el=null,timer;
  window.senvorToast=function(msg){
    if(!el){el=document.createElement('div');el.className='toast';el.setAttribute('role','status');document.body.appendChild(el)}
    el.textContent=msg;el.classList.remove('show');void el.offsetWidth;el.classList.add('show');
    clearTimeout(timer);timer=setTimeout(function(){el.classList.remove('show')},2400);
  };
})();

// ---------- Easter egg: Konami code (or tap the name 5 times on a phone) ----------
(function(){
  var code=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'],pos=0;
  function party(){
    var on=document.documentElement.classList.toggle('party');
    if(window.senvorToast)window.senvorToast(on?'+30 XP':'Party mode off');
  }
  document.addEventListener('keydown',function(e){
    var k=e.key.length===1?e.key.toLowerCase():e.key;
    if(k===code[pos]){pos++;if(pos===code.length){pos=0;party()}}else pos=(k===code[0])?1:0;
  });
  var h1=document.querySelector('.hero h1'),taps=0,t0=0;
  if(h1)h1.addEventListener('click',function(){
    var now=Date.now();taps=(now-t0<2000)?taps+1:1;t0=now;
    if(taps>=5){taps=0;party()}
  });
})();

// ---------- DevRuler converter ----------
// Same categories as the table printed on the ruler. Every unit is stored as a factor to one base unit
// (metres, square metres, litres, kilograms); temperature is handled with formulas.
(function(){
  var box=document.querySelector('.conv'),kind=document.getElementById('cv-kind'),val=document.getElementById('cv-val'),
      from=document.getElementById('cv-from'),to=document.getElementById('cv-to'),out=document.getElementById('cv-out'),swap=document.getElementById('cv-swap');
  if(!box||!kind||!val||!from||!to||!out||!swap)return;
  var SETS={
    length:{u:[['mm',.001],['cm',.01],['m',1],['km',1000],['in',.0254],['ft',.3048],['yd',.9144],['mi',1609.344]],d:['in','cm']},
    area:{u:[['cm\u00b2',1e-4],['m\u00b2',1],['km\u00b2',1e6],['in\u00b2',6.4516e-4],['ft\u00b2',.09290304],['yd\u00b2',.83612736],['acre',4046.8564224]],d:['ft\u00b2','m\u00b2']},
    volume:{u:[['mL',.001],['L',1],['fl oz',.0295735295625],['cup',.2365882365],['qt',.946352946],['gal',3.785411784]],d:['L','qt']},
    mass:{u:[['g',.001],['kg',1],['oz',.028349523125],['lb',.45359237]],d:['kg','lb']},
    temp:{u:[['\u00b0C'],['\u00b0F'],['K']],d:['\u00b0F','\u00b0C']}
  };
  function toC(v,u){return u==='\u00b0C'?v:u==='\u00b0F'?(v-32)*5/9:v-273.15}
  function fromC(c,u){return u==='\u00b0C'?c:u==='\u00b0F'?c*9/5+32:c+273.15}
  function factor(set,name){for(var i=0;i<set.u.length;i++)if(set.u[i][0]===name)return set.u[i][1]}
  function fmt(n){return n.toLocaleString('en',{maximumSignificantDigits:6})}
  function fill(sel,set,pick){
    sel.innerHTML='';
    set.u.forEach(function(x){var o=document.createElement('option');o.value=o.textContent=x[0];sel.appendChild(o)});
    sel.value=pick;
  }
  function load(){var set=SETS[kind.value];fill(from,set,set.d[0]);fill(to,set,set.d[1]);calc()}
  function calc(){
    var set=SETS[kind.value],raw=val.value.trim(),v=parseFloat(raw);
    if(raw===''||!isFinite(v)){out.textContent='Enter a number to convert.';return}
    var r,c;
    if(kind.value==='temp'){
      c=toC(v,from.value);
      if(c<-273.15){out.textContent='That is below absolute zero.';return}
      r=fromC(c,to.value);
    }else r=v*factor(set,from.value)/factor(set,to.value);
    out.textContent=fmt(v)+' '+from.value+' = '+fmt(r)+' '+to.value;
  }
  kind.addEventListener('change',load);
  [val,from,to].forEach(function(e){e.addEventListener('input',calc);e.addEventListener('change',calc)});
  swap.addEventListener('click',function(){var a=from.value;from.value=to.value;to.value=a;calc()});
  load();
  box.hidden=false;
})();
