const $=id=>document.getElementById(id),m=$('modal'),q=$('q'),sort=$('sort');
const cats=['All foods','Snacks','Chocolates','Noodles','Drinks','Biscuits'],emoji=['','🍿','🍫','🍜','🥤','🍪'];
const foods=[
["India’s Magic Masala","Lay’s",1,9.6,12845],["Dairy Milk Silk","Cadbury",2,9.5,11206],["2-Minute Masala Noodles","Maggi",3,9.4,18927],["Coca-Cola Original","Coca-Cola",4,9.3,9731],["Original Vanilla Crème","Oreo",5,9.2,7655],["Masala Munch","Kurkure",1,9.1,6888],["KitKat 4 Finger","Nestlé",2,9,10739],["Pepsi Original","Pepsi",4,8.9,9851],["Parle-G Original","Parle",5,8.8,7843],["American Style Cream & Onion","Lay’s",1,8.7,5578],["Magic Masala","Sunfeast YiPPee!",3,8.6,6899],["Mango Drink","Frooti",4,8.5,8943],["Bourbon","Britannia",5,8.4,6133],["Fanta Orange","Fanta",4,8.3,5820],["Dairy Milk Fruit & Nut","Cadbury",2,8.2,4069],["Aloo Bhujia","Haldiram’s",1,8.1,3578]];
const star='<svg viewBox="0 0 24 24"><path d="m12 2 3 6.5 7 1-5 5 .9 7-5.9-3.4-6 3.4 1-7-5-5 7-1Z"/></svg>';
function chips(){$('chips').innerHTML=cats.map((s,i)=>'<button class="chip '+(cat===i?'active':'')+'" aria-pressed="'+(cat===i)+'" onclick="choose('+i+')">'+(i?'<span>'+emoji[i]+'</span>':'<svg viewBox="0 0 24 24"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>')+s+'</button>').join('')}
function choose(i){cat=i;chips();render();$('chips').children[i].focus({preventScroll:true})}
function openBox(html){m.innerHTML='<button class="close" aria-label="Close" onclick="m.close()">×</button>'+html;if(!m.open)m.showModal();m.querySelector('.close').focus()}
m.onclick=e=>{if(e.target===m&& !m.getBoundingClientRect().toJSON().width)return;if(e.target===m){let b=m.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)m.close()}};
function method(){openBox('<h2>How scores work</h2><p>The star score is the average of all ratings from 1 to 10. The vote count shows how many people rated that product.</p><p>Products need five votes to rank. To reduce early swings, we add ten votes of 5.5 when calculating rank only. Equal scores favour the product with more votes.</p><p>Filters keep each product’s global rank. All figures here are illustrative.</p>')}
function policy(privacy){openBox(privacy?'<h2>Privacy · Preview</h2><p>This file does not contact Google or collect your identity. Demo ratings are stored locally when browser storage is available. Use Reset demo on the rankings page to remove them.</p>':'<h2>Terms · Preview</h2><p>Only rate products you have tried. One rating per product is allowed in this demo. All rankings and placements are illustrative. No accounts are registered or payments taken.</p>')}
$('authForm').onsubmit=e=>{
 e.preventDefault();let isBrand=$('authForm').elements.kind.value==='Brand';
 openBox('<span class="success"><svg viewBox="0 0 24 24"><path d="m4 12 5 5L20 6"/></svg></span><h2>Confirm your account type</h2><p>'+(isBrand?'You chose Brand. The next step is adding or claiming your brand for verification. Brand accounts cannot vote.':'You chose Individual. You can rate products and update your votes at any time.')+'</p><p class="muted">Simulated Google sign-in · No account will be created.</p><button class="btn hot" onclick="finishLogin()">Continue as '+(isBrand?'Brand':'Individual')+'</button><button class="btn" onclick="m.close()">Change account type</button>')
}
function notify(s){clearTimeout(timer);$('toast').textContent=s;timer=setTimeout(()=>$('toast').textContent='',2300)}
const fmt=n=>n.toLocaleString('en-US');
const icon=d=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+d+'"/></svg>';
const chev=icon('m9 6 6 6-6 6'),cup=icon('M6 3h12v6a6 6 0 0 1-12 0z M6 5H2q0 6 5 6m11-6h4q0 6-5 6m-5 4v5m-5 1h10');
function breakdown(i){
 const {avg:a,base:n}=db.products[i],votes=db.blocked?{}:db.votes,total=n+Number(!!votes[i]);if(!total)return '<p>No votes yet.</p>';
 let bins=Array(11).fill(0);
 for(let v=0;v<n;v++){
 const t=(v+.5)/n;
 const delta=Math.floor(Math.log(t)/Math.log((10-a)/(11-a)));
 bins[Math.max(1,10-delta)]++
 }
 let adjust=Math.round(a*n)-bins.reduce((s,k,j)=>s+k*j,0);
 while(adjust!==0){let j=adjust>0?9:10;bins[j]--;bins[j+Math.sign(adjust)]++;adjust-=Math.sign(adjust)}
 if(votes[i])bins[votes[i]]++;
 let rows='';
 for(let v=10;v>0;v--){
 let pct=bins[v]*100/total;
 rows+='<div class="bar" title="'+fmt(bins[v])+' votes" aria-label="'+v+' out of 10, '+fmt(bins[v])+' votes"><b>'+v+'</b><div><i style="width:'+pct+'%"></i></div><span>'+(pct>0&&pct<.1?'&lt;0.1':pct.toFixed(1))+'%</span></div>'
 }
 return rows
}
function validGTIN(s){return /^(?:\d{8}|\d{12,14})$/.test(s)&&!/^0+$/.test(s)&&[...s].reverse().reduce((t,v,i)=>t+Number(v)*(i%2?3:1),0)%10===0}
const images=['/assets/asset-3.webp', '/assets/asset-4.webp', '/assets/asset-5.webp'];

const soda=document.querySelector('#ad img').src,placeholder=images[0];

const key='rtp-suite-v1',work=$('work'),day=86400000,now=()=>Date.now()
const money=n=>'₹'+n.toLocaleString('en-IN'), clean=s=>String(s).toLowerCase().replace(/[’']/g,'').trim(),norm=s=>clean(s).replaceAll('&','and').replace(/[^\p{L}\p{N}]/gu,'')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const date=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}),ist=t=>new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST'
const monday=()=>Math.floor((now()-4*day)/(7*day))*7*day+4*day
const times=()=>Array.from({length:8},(_,i)=>monday()+7*day*(i+(monday()+7*day-now()<2*day?2:1)))
function seed(){
 const products=foods.map(([name,brand,c,avg,base],i)=>({name,brand,c,avg,base,market:'India',i,status:'Published'}))
 ;['Smoky Paprika Potato Chips','Cream & Onion Chips','Peri Peri Makhana','Dark Chocolate Bites'].forEach((name,k)=>products.push({i:16+k,name,c:k===3?2:1,brand:'CrunchBite',market:'India',base:[4820,3670,0,0][k],avg:[9.4,9.1,0,0][k],status:k<2?'Published':'Pending',img:k<2?k:null}))
 const brands=[{name:'CrunchBite',status:'Approved',site:'https://crunchbite.example',country:'India',about:'Indian snacks with bold flavours.'},{name:'Grain & Co.',country:'India',site:'https://grain.example',code:'DEMO-G82',status:'Pending',type:'New brand',expires:now()+7*day}]
 const books=Array.from({length:16},(_,j)=>({id:101+j,i:j===0?13:16+j%2,t:monday()-(j+Math.floor(j/2))*7*day,status:'Confirmed',paid:monday()-(j+Math.floor(j/2))*7*day,views:24500-j*826,clicks:1400-j*47}))
 books.push({id:117,i:17,t:times()[1],status:'Verify',views:0,clicks:0},{id:118,i:16,t:times()[2],status:'Requested',views:0,clicks:0})
 return {role:'',votes:{1:9,2:10,4:9,5:8,7:8,16:9},favs:[1,4,16],order:[16,1,2,4,5,7],products,brands,books,owner:0,log:[],tickets:[{text:'Check the flavour label on the snack pack.',status:'Open'}],blocked:false,flag:true,drafts:{},signed:false}
}
let db,cat=0,current=null,lastListTop=0,timer,screen='',arg='',targetProduct=-1,historyY=0,uploading=false
try{db=JSON.parse(localStorage.getItem(key))}catch{}if(!db)db=seed()
let temporary=false;function persist(){try{localStorage.setItem(key,JSON.stringify(db));temporary=false}catch{temporary=true;if($('storage'))$('storage').hidden=false}}
function clearDemo(){if(confirm('Reset all demo accounts, votes, bookings and changes?')){db=seed();persist();q.value='';cat=0;sort.selectedIndex=0;go('home')}}
const product=i=>db.products[Number(i)],owner=()=>db.brands[db.owner],mine=()=>db.products.filter(p=>p.brand===owner().name),brandNames=()=>[...new Set(db.products.filter(x=>x.status==='Published').map(p=>p.brand))]
function src(p){return Number.isInteger(p.img)?images[p.img]:p.photo||''}
function pack(i){
 let p=product(i)
 if(src(p))return `<img class="pack thumb" alt="" src="${esc(src(p))}">`
 if(i>=16)return `<span class="token">${esc(p.brand.slice(0,2).toUpperCase())}</span>`
 return '<span class="pack" style="background-position:'+i%4*100/3+'% '+Math.floor(i/4)*100/3+'%"></span>'
}
function photo(i){return i===0?`<img src="${images[2]}" alt="Magic Masala">`:i===13?`<img src="${soda}" alt="Fanta Orange">`:pack(i)}
function zoomPhoto(){openBox('<div class="bigpack">'+photo(current)+'</div>')}
function ranked(){
 return db.products.filter(p=>p.status==='Published').map(p=>{
 let v=db.blocked?0:db.votes[p.i]||0,sum=Math.round(p.avg*p.base)+v,count=p.base+Number(!!v)
 return {...p,v,count,mean:count?(sum/count).toFixed(1):'—',score:(sum+55)/(count+10)}
 }).sort((a,b)=>a.count>=5&&b.count>=5?b.score-a.score||b.count-a.count||a.i-b.i:a.count>=5?-1:b.count>=5?1:b.count-a.count||a.name.localeCompare(b.name)).map((x,j)=>({...x,r:x.count>=5?j+1:0}))
}
const button=(label,fn,cl='')=>`<button type="button" class="btn ${cl}" onclick="${fn}">${label}</button>`
const hot=(label,fn)=>button(label,fn,'hot')
const kv=(label,v)=>`<div class="kv"><span>${label}</span><b>${esc(v)}</b></div>`
const pill=s=>`<span class="tag ${['Live','Paid','Resolved','Published','Approved','Active','Confirmed','Scheduled','Completed'].includes(s)?'ok':['Rejected','Suspended','Expired','Cancelled','Refunded'].includes(s)?'bad':''}">${esc(s)}</span>`
const title=(h,p='',b='')=>`<div class="between"><div><h1>${esc(h)}</h1><p>${esc(p)}</p></div>${b}</div>`
const panel=(s,c='')=>`<section class="box panel ${c}">${s}</section>`
const record=(n,d,actions='',pic='',s='')=>`<div class="record">${pic}<div class="maintext"><b>${esc(n)}</b><small>${esc(d)}</small></div>${s?pill(s):''}${actions}</div>`
const group=html=>`<div class="box">${html||'<div class="empty">No matching records.</div>'}</div>`
const tabs=(items,active,fn)=>`<div class="tabs">${items.map(t=>`<button class="${t===active?'on':''}" onclick="${fn}('${t}')">${t}</button>`).join('')}</div>`
const metrics=items=>`<div class="metrics">${items.map(([k,v,d])=>`<div class="box metric"><span>${k}</span><strong>${esc(v)}</strong><small>${esc(d)}</small></div>`).join('')}</div>`
const inp=(id,label,v='',extra='')=>`<label>${label}<input class="field" id="${id}" value="${esc(v)}" ${extra}></label>`
const ck=(id,t)=>`<label class="ck"><input type="checkbox" id="${id}" required>${t}</label>`
const opts=(a,v)=>a.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')
const select=(id,t,a,v)=>`<label>${t}<select class="field" id="${id}">${opts(a,v)}</select></label>`
const val=id=>$(id).value.trim(),err=t=>{$('error').textContent=t;return false}
const url=s=>{try{let u=new URL(s);return u.protocol==='https:'&&u.hostname.includes('.')&&!u.username&&!u.password}catch{return false}}
const error='<div role="alert" class="err" id="error"></div>'
const role=r=>db.role===r
function go(dest){m.close();const path=dest==='home'?'/':'/'+dest;if(location.pathname!==path)history.pushState(null,'',path);route()}
window.addEventListener('popstate',route)
function switchRole(r,dest){
 db.role=r;db.signed=!!r;persist();go(dest||({Individual:'me',Brand:'brand',Admin:'admin'}[r]||'home'))
}
function demoNav(){
 $('demoBar').innerHTML=`<div class="wrap"><b>Demo mode</b>${[['Rankings','home'],['Individual','me'],['Brand','brand'],['Admin','admin']].map(([l,d],i)=>`<button class="${(i===0?['home','product'].includes(screen):role(l)&&!['home','product'].includes(screen))?'on':''}" onclick="${i?`switchRole('${l}','${d}')`:"go('home')"}">${l}</button>`).join('')}<button class="end" onclick="guide()">How to test</button></div><div class="wrap" id="storage" ${temporary?'':'hidden'}>Browser storage unavailable. Changes are in memory only.</div>`
}
function guide(){openBox(`<h2>Explore all 10 screens</h2><p>Use the dark bar to switch demo accounts. Votes, approvals and payments share this browser’s data. Google, ownership and money transfers are simulations.</p><div class="menu">${['Rankings','Google sign-in','Product details','Vote','Individual dashboard','Brand registration','Brand dashboard','Add product','Promotion & payment','Admin dashboard'].map((l,i)=>button((i+1)+'. '+l,'jump('+i+')')).join('')}${button('Reset all demo data','clearDemo()')}</div>`)}
function jump(i){let d=['home','login','product/0','vote/0','me','register','brand','add','promo','admin'][i];if(i>=3&&i<=4)switchRole('Individual',d);else if(i>=5&&i<=8){if(i>=6&&owner().status!=='Approved')db.owner=0;switchRole('Brand',d)}else if(i===9)switchRole('Admin',d);else if(i===1){targetProduct=-1;switchRole('',d)}else go(d)}
function account(i=-1,b=false){
 if(!db.role||b){targetProduct=i;go(b?'login/brand':'login');return}
 openBox(`<div class="menu"><h2>${db.role} preview</h2>${hot('My dashboard',`go('${role('Admin')?'admin':role('Brand')?'brand':'me'}')`)}${button('Switch account',`targetProduct=-1;go('login')`)}${button('Sign out',"switchRole('','home')")}</div>`)
}
function brands(){if(role('Brand'))go('brand');else account(-1,true)}
function finishLogin(){let r=$('authForm').elements.kind.value;switchRole(r,r==='Brand'?'brand':targetProduct>=0?'vote/'+targetProduct:'me');targetProduct=-1}
function route(){
 m.close();$('toast').textContent='';[screen,arg='']=(location.pathname.replace(/^\/+|\/+$/g,'')||'home').split('/')
 if(['brand','add','promo','register','preview'].includes(screen)&&!role('Brand'))return go('login/brand')
 if(['me','vote'].includes(screen)&&!role('Individual')){targetProduct=screen==='vote'?+arg:-1;return go('login')}
 if(screen==='admin'&&!role('Admin'))return go('home')
 demoNav();$('auth').hidden=screen!=='login';$('home').hidden=screen==='login';$('catalog').hidden=screen!=='home';$('pd').hidden=screen!=='product';work.hidden=['product','login','home'].includes(screen)
 work.innerHTML='';current=null;uploading=false;document.title='RankTheProduct · '+screen;scrollTo(0,0)
 $('login').textContent=db.role||'Sign in';$('forbrand').textContent=role('Brand')?'Dashboard':'For brands'
 if(screen==='login'){
 $('authForm').elements.kind.value=arg==='brand'?'Brand':'Individual'
 $('examples').innerHTML=ranked().slice(0,3).map(x=>`<div class="mini"><b class="rank r${x.r}">${x.r}</b>${pack(x.i)}<b>${esc(x.name)}</b><b class="score">${star}${x.mean}</b></div>`).join('')
 $('intro').textContent=targetProduct>=0&&product(targetProduct)?'Sign in as an individual to rate '+product(targetProduct).name+'.':'Use Google to sign in or create your account.';return
 }
 if(screen==='preview'){
 const r=booking(arg)
 if(!r||product(r.i).brand!==owner().name||state(r)!=='Scheduled')return go('brand/Promotions')
 q.value='';cat=0;sort.selectedIndex=0;$('catalog').hidden=false;work.hidden=false
 work.innerHTML=panel('<div class="flow"><b>Scheduled preview · '+date(r.t)+'</b>'+button('Return to campaign',`go('promo/${r.id}')`)+'</div>','soft');chips();render();return
 }
 if(screen==='home'){chips();render();scrollTo(0,lastListTop);return}
 if(screen==='product'||screen==='vote'){
 if(!/^\d+$/.test(arg)||product(arg)?.status!=='Published')return go('home')
 current=+arg;if(screen==='product')drawProduct();else vote(current);return
 }
 if(screen==='me')personal()
 else if(screen==='brand')brand()
 else if(screen==='register')register()
 else if(screen==='add')addProduct()
 else if(screen==='promo')promotion()
 else if(screen==='admin')admin()
 else go('home')
}
function detail(i){if(screen==='home')lastListTop=scrollY;go('product/'+i)}
function listView(all=false){if(all){q.value='';sort.selectedIndex=0;cat=0;lastListTop=0}go('home')}
function reset(){listView(true)}
function byCategory(c){q.value='';sort.selectedIndex=0;cat=c;lastListTop=0;go('home')}
function showBrand(i){q.value=product(i).brand;sort.selectedIndex=cat=lastListTop=0;go('home')}
function rate(i){if(!db.role)return account(i);if(!role('Individual'))return openBox('<h2>Individual accounts only</h2><p>Brands and administrators cannot vote.</p>'+hot('Switch to individual demo',`switchRole('Individual','vote/${i}')`));go('vote/'+i)}
function render(){
 let term=clean(q.value),items=ranked().filter(x=>(!cat||x.c===cat)&&clean(x.name+' '+x.brand).includes(term))
 if(sort.selectedIndex===1)items.sort((a,b)=>b.count-a.count)
 if(sort.selectedIndex===2)items=items.filter(x=>role('Individual')&&x.v)
 $('list').innerHTML=items.map(({i,r,name,brand,c,v,count,mean})=>`<div class="item"><b class="rank r${r}">${r||'—'}</b><button class="row prod" onclick="detail(${i})">${pack(i)}<span>${esc(name)}<small>${esc(brand)} · ${cats[c]}</small></span></button><div><b class="score">${star}${mean}<em>/10</em></b><small>${fmt(count)} votes${r?'':' · New'}</small></div>${button(star+(role('Individual')&&v?v+'/10':'Rate'),`rate(${i})`,'rate')}</div>`).join('')||`<div class="empty">${sort.selectedIndex===2?'No ratings to show.':'No products found.'}${button('Show all foods','reset()')}</div>`
 const ad=screen==='preview'?booking(arg):liveAd();$('ad').hidden=!!(cat||term||sort.selectedIndex===2||!ad)
 if(!$('ad').hidden){const x=product(ad.i);$('ad').innerHTML=`<img src="${esc(ad.i===13?soda:src(x)||fallback(x.brand))}" alt="${esc(x.name)}"><span class="badge">Sponsored</span><div class="pad"><h2>${esc(x.name)}</h2><p>${esc(x.brand)} · ${cats[x.c]}</p>${button('View brand ↗','visitAd()','dark')}</div>`;if(screen!=='preview')track(ad,'views')}
}
q.oninput=()=>{lastListTop=cat=sort.selectedIndex=0;if(screen==='home'){chips();render()}else go('home')}
sort.onchange=()=>{if(sort.selectedIndex===2&&!role('Individual')){sort.selectedIndex=0;account();return}render()}
document.onkeydown=e=>{if(e.key==='/'&&!m.open&&!$('home').hidden&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();q.focus()}}
function visitAd(){let b=screen==='preview'?booking(arg):liveAd();if(b){if(screen!=='preview')track(b,'clicks');showBrand(b.i)}}
function fallback(name){return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 180"><rect width="300" height="180" fill="#ffe3d2"/><text x="150" y="110" font-size="54" font-family="sans-serif" fill="#ba391f" text-anchor="middle">'+esc(name.slice(0,2).toUpperCase())+'</text></svg>')}
const seen=new Set()
function track(b,type){let k=b.id+type;if(!seen.has(k)){b[type]++;seen.add(k);persist()}}


function vote(i){
 if(db.blocked)return work.innerHTML=panel('<h2>Voting is suspended</h2><p>Ask support to review your account.</p>'+button('Account settings','settings()','full'))
 const p=product(i),v=db.votes[i]
 work.innerHTML=`<button class="back" onclick="detail(${i})">← Back to product</button><div class="box votePage"><div><div class="pre">${photo(i)}</div><div class="panel"><small>${esc(p.brand)} · ${cats[p.c]}</small><h2>${esc(p.name)}</h2></div></div><div id="ballot" class="panel"></div></div>`
 const moods=['⭐','😖','😣','🙁','😕','😐','🙂','😊','😋','😍','🤩']
 $('ballot').innerHTML=`<div class="flow"><span id="face" class="face"></span><h2 id="feedback" aria-live="polite"></h2></div><h1>How did it taste?</h1><p>Choose a score from 1 to 10.</p><div class="nums">${moods.slice(1).map((_,k)=>`<button>${k+1}</button>`).join('')}</div><div class="between help"><span>1 · Disliked it</span><span>10 · Loved it</span></div>${ck('tried','I’ve tried this product')}<button class="btn full hot" id="save">${v?'Update':'Save'} rating</button>${v?button('Remove rating',`removeVote(${i})`,'full'):''}`
 let choice=v||0
 function update(){ $('face').textContent=moods[choice];$('feedback').textContent=choice?choice+'/10':'';$('save').disabled=!choice||!$('tried').checked||v===choice
 document.querySelectorAll('.nums button').forEach((b,k)=>{b.classList.toggle('on',choice===k+1);b.setAttribute('aria-pressed',choice===k+1);b.onclick=()=>{choice=k+1;update()}})}
 $('tried').onchange=update;update();$('save').onclick=()=>saveVote(i,choice)
}
function removeVote(i){openBox('<h2>Remove your rating?</h2><p>The product will lose your vote.</p>'+hot('Remove rating',`saveVote(${i},0)`)+button('Keep rating','m.close()'))}
function saveVote(i,v){
 if(!role('Individual')||db.blocked)return
 m.close();db.order=db.order.filter(j=>j!==i);if(v){db.votes[i]=v;db.order.unshift(i)}else delete db.votes[i];persist()
 let x=ranked().find(r=>r.i===i)
 $('ballot').innerHTML=`<div class="face">✓</div><h1>Rating ${v?'saved':'removed'}</h1>${kv('Your rating',v?v+'/10':'Unrated')}${kv('Community score',x.mean+'/10')}${kv('Votes',fmt(x.count))}<div class="actions">${hot('View product',`detail(${i})`)}${button('My ratings',"go('me')")}</div>`;scrollTo(0,0)
}
function fav(i){if(!role('Individual'))return account();db.favs=db.favs.includes(i)?db.favs.filter(j=>j!==i):[i,...db.favs];persist();if(screen==='product')drawProduct();else personalList();if($('favcount'))$('favcount').textContent=db.favs.length}
const tool=(filters,fn)=>`<div class="tools"><input class="field" type="search" id="find" placeholder="Search…" aria-label="Search records" oninput="${fn}()"><select aria-label="Filter records" id="filter" onchange="${fn}()">${opts(filters)}</select></div>`
function results(a){return a.filter(x=>clean(x.name+' '+x.brand).includes(clean(val('find'))))}
function personal(){
 const a=Object.values(db.votes),groups=cats.slice(1).map((c,j)=>[c,db.order.filter(i=>product(i).c===j+1).length])
 const tab=['Favourites','Discover'].includes(arg)?arg:'Ratings'
 work.innerHTML=title('Welcome back, Bharat','Your ratings and saved products.',hot('＋ Rate a product',"go('me/Discover')"))+metrics([['Products rated',a.length,'One vote per product'],['Average score',a.length?(a.reduce((a,b)=>a+b,0)/a.length).toFixed(1):'—','Out of 10'],['Favourites',db.favs.length,'Saved products'],['Categories tried',groups.filter(x=>x[1]).length,'Across five categories']])+`<div class="split"><div>${tabs(['Ratings','Favourites','Discover'],tab,'mineTab')}${tool(cats,'personalList')}<select id="userSort" aria-label="Sort products" onchange="personalList()">${opts(['Most recent','Highest rated','Lowest rated','Product name'])}</select><div style="margin-top:12px" id="mineList"></div></div><div>${panel('<div class="brandbadge"><span class="token">BB</span><div><b>Bharat Bhushan</b><small>Individual · '+(db.blocked?'Suspended':'Demo')+'</small></div></div>'+button('Account settings','settings()','full'))}${panel('<h2>Your taste profile</h2>'+groups.map(([c,n])=>kv(c,n)).join(''))}</div></div>`
 document.querySelectorAll('.metric strong')[2].id='favcount';personalList()
}
function mineTab(t){go('me/'+t)}
function personalList(){
 const discover=arg==='Discover',ids=discover?ranked().filter(p=>!db.votes[p.i]).map(p=>p.i):arg==='Favourites'?db.favs:db.order
 let a=results(ids.map(i=>ranked().find(x=>x.i===i)).filter(x=>x&&(!$('filter').selectedIndex||x.c===$('filter').selectedIndex)))
 const k=$('userSort').selectedIndex;if(k===3)a.sort((x,y)=>x.name.localeCompare(y.name));else if(k)a.sort((x,y)=>((db.votes[y.i]||+y.mean)-(db.votes[x.i]||+x.mean))*(k===1?1:-1))
 $('mineList').innerHTML=group(a.map(x=>record(x.name,`${x.brand} · ★ ${x.mean}`,button(db.votes[x.i]?db.votes[x.i]+'/10 · Edit':'Rate',`rate(${x.i})`)+`<button aria-label="Favourite" onclick="fav(${x.i})" style="font-size:23px;color:var(--c)">${db.favs.includes(x.i)?'♥':'♡'}</button>`,`<button aria-label="Open product" onclick="detail(${x.i})">${pack(x.i)}</button>`)).join(''))
}
function settings(){openBox('<h2>Individual account</h2><p>Ratings and favourites are saved in this browser when storage is available.</p>'+button('Contact support','ticket()')+button('Clear my ratings and favourites','clearMine()')+button('Sign out',"switchRole('','home')"))}
function clearMine(){if(confirm('Remove your personal votes and favourites?')){db.votes={};db.favs=[];db.order=[];persist();route()}}
function ticket(){openBox('<h2>Contact support</h2><form class="fm" id="ticket">'+inp('issue','How can we help?','','required minlength="4" maxlength="200"')+'<button class="btn hot">Send demo request</button></form>'+db.tickets.filter(t=>t.by===db.role).map(t=>kv(t.status,t.text+' '+(t.note||''))).join(''));$('ticket').onsubmit=e=>{e.preventDefault();if(!val('issue'))return;db.tickets.push({text:val('issue'),status:'Open',by:db.role});persist();m.close();notify('Added to Admin → Support')}}
const countries=['India','Singapore','United States','United Kingdom','Australia','Canada','United Arab Emirates','Germany','Malaysia','Indonesia','Japan','France','Nepal','Other']
const imgField=`<div><label for="file">Image (optional) · JPG, PNG or WebP</label><input class="field" type="file" id="file" accept="image/jpeg,image/webp,image/png"><small>Up to 2 MB and 12 megapixels. Drop a file here or browse.</small><button type="button" class="link" id="delPic">Remove image</button></div>`
function imageInput(fn){
 const field=$('file');let job=0
 field.ondragover=e=>e.preventDefault();field.ondrop=e=>{e.preventDefault();field.files=e.dataTransfer.files;field.onchange()}
 field.onchange=async()=>{
 const f=field.files[0];if(!f)return
 const j=++job;uploading=true
 try{if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>2097152)throw Error()
 const im=await createImageBitmap(f),scale=Math.min(1,800/Math.max(im.width,im.height));if(im.width*im.height>12000000){im.close();throw Error()}
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*scale));c.height=Math.max(1,Math.round(im.height*scale));c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.close()
 if(j===job&&field.isConnected){fn(c.toDataURL('image/webp',.85));$('error').textContent=''}
 }catch{if(field.isConnected){field.value='';err('Choose a valid image within the size limits.')}}finally{if(field.isConnected&&j===job)uploading=false}
 }
 $('delPic').onclick=()=>{job++;uploading=false;field.value='';fn('');$('error').textContent=''}
}
let application
function register(){
 let old=db.brands[+arg];if(arg===''||old?.status!=='Rejected')old=null
 application={...old};let a=application
 const choices=brandNames().filter(n=>!db.brands.some(x=>x.name===n&&x.status==='Approved'))
 work.innerHTML=title('Register your brand','1. Brand details   /   2. Verification   /   3. Review',button('Brand dashboard',"go('brand')"))+`<div class="split"><div id="steps"></div><div>${panel('<b>FREE REGISTRATION</b><h2 style="margin-top:12px">Grow your brand with us.</h2><p>List your products, follow genuine consumer ratings and request sponsored placements.</p>','soft')}${panel('<h3>Why verification?</h3><p>Google sign-in identifies the account. An operator separately checks ownership before you can publish products.</p>')}</div></div>`
 function first(){
 $('steps').innerHTML=panel(`<h2>Tell us about your brand</h2><form class="fm" id="reg">${select('type','Application',['New brand','Claim existing brand'],a.type)}<div id="newB">${inp('brandName','Brand name',a.name,'maxlength="80"')}</div><div id="oldB">${select('claim','Existing brand',choices,a.name)}</div>${imgField}<div id="logoPreview"></div><div class="pair">${select('country','Country',countries,a.country)}${select('primary','Primary category',cats.slice(1),a.primary)}</div>${inp('site','Official website or social profile',a.site,'required type="url" placeholder="https://example.com"')}${inp('about','About your brand',a.about,'maxlength="300"')}${error}<div class="actions">${button('Try sample data','fillBrand()')}<button class="btn hot">Continue →</button></div></form>`)
 const show=()=>{$('newB').hidden=!!$('type').selectedIndex;$('oldB').hidden=!$('type').selectedIndex}
 $('type').onchange=show;show()
 const icon=p=>{a.logo=p;$('logoPreview').innerHTML=p?`<img class="miniImg" src="${esc(p)}" alt="Brand logo">`:''};icon(a.logo);imageInput(icon)
 $('reg').onsubmit=e=>{e.preventDefault();if(uploading)return err('Please wait for the image.')
 let name=val($('type').selectedIndex?'claim':'brandName')
 if(name.length<2||!url(val('site')))return err('Enter a brand name and a valid public HTTPS URL.')
 if(db.brands.some(b=>b!==old&&norm(b.name)===norm(name)&&b.status!=='Rejected'))return err('This brand is already registered or under review.')
 if(!$('type').selectedIndex&&brandNames().some(b=>norm(b)===norm(name)))return err('Choose Claim existing brand to keep its current ratings.')
 Object.assign(a,{name,type:val('type'),primary:val('primary'),country:val('country'),site:val('site'),about:val('about'),code:'DEMO-'+Math.random().toString(36).slice(2,8).toUpperCase(),expires:now()+7*day});second()}
 }
 function second(){
 $('steps').innerHTML=panel(`<h2>Verify ownership</h2><p>${esc(a.name)} · Demo only. Do not publish this code.</p><form class="fm" id="proof">${select('channel','Verification method',['Website','Social media'],a.channel)}${inp('proofUrl','Public verification page',a.proof||a.site,'required type="url"')}<div class="between"><strong>${a.code}</strong>${button('Copy code','copyCode()')}</div><p>In the live flow the administrator checks this code on your official page within seven days.</p>${ck('owner','I am authorised to represent this brand.')}${error}<div class="actions"><button type="button" id="back">Back</button><button class="btn hot">Review application →</button></div></form>`)
 $('back').onclick=first;$('proof').onsubmit=e=>{e.preventDefault();if(!url(val('proofUrl')))return err('Use a public HTTPS URL.');a.proof=val('proofUrl');a.channel=val('channel');third()}
 }
 function third(){
 $('steps').innerHTML=panel(`<h2>Review application</h2>${kv('Brand',a.name)}${kv('Application',a.type)}${kv('Country',a.country)}${kv('Category',a.primary)}${kv('Website',a.site)}${kv(a.channel,a.proof)}${kv('Fee','Free')}<form class="fm" id="submitBrand">${ck('accuracy','I confirm the details and rights to the submitted artwork.')}${ck('independent','I understand that payment cannot change rankings.')}<div class="actions"><button type="button" id="back">Back</button><button class="btn hot">Submit application</button></div></form>`)
 $('back').onclick=second;$('submitBrand').onsubmit=e=>{e.preventDefault();a.status='Pending';a.note='';if(old)db.brands[+arg]=a;else db.brands.push(a);db.owner=db.brands.indexOf(a);persist();go('brand')}
 }
 first()
}
function fillBrand(){$('type').selectedIndex=0;$('type').onchange();$('brandName').value='Sunrise Foods';$('site').value='https://sunrise.example'}
async function copyCode(){try{await navigator.clipboard.writeText(application.code);notify('Demo code copied')}catch{prompt('Copy this demo code',application.code)}}


const brandTabs=['Dashboard','Products','Analytics','Promotions','Payments','Settings']
function trends(){return panel('<div class="between"><h2>New votes</h2><select aria-label="Trend interval" onchange="trend(+this.value)"><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></div><div id="trend" class="chart"></div><small>Sample vote history grouped into seven periods.</small>')}
function trend(n){let v=owner().name!=='CrunchBite'?[0,0,0,0,0,0,mine().filter(x=>!db.blocked&&db.votes[x.i]).length]:n===7?[14,18,13,27,20,31,36]:n===30?[73,106,75,83,126,113,159]:[207,196,302,298,341,303,390];$('trend').innerHTML=v.map((x,i)=>`<div><small>${x}</small><i style="height:${x*95/Math.max(...v,1)}px"></i><small>Day ${Math.round((i+1)*n/7)}</small></div>`).join('')}
function brandTab(t){go('brand/'+t)}
function brand(){
 let b=owner(),t=brandTabs.includes(arg)?arg:'Dashboard'
 const a=mine(),pub=ranked().filter(x=>x.brand===b.name),count=pub.reduce((s,x)=>s+x.count,0),books=db.books.filter(x=>product(x.i).brand===b.name)
 work.innerHTML=title(b.name,b.status==='Approved'?'✓ Verified brand · '+b.country:b.status,button('Register another brand',"go('register')"))+`<div class="tools"><label>Brand workspace</label><select aria-label="Brand workspace" id="workspace" onchange="db.owner=+this.value;persist();go('brand')">${db.brands.map((v,j)=>`<option value="${j}" ${j===db.owner?'selected':''}>${esc(v.name)} · ${v.status}</option>`).join('')}</select>${button('Support','ticket()')}</div>`
 if(b.status!=='Approved'){work.innerHTML+=panel(`<h2>${b.status==='Pending'?'Application pending review':'Changes requested'}</h2><p>${esc(b.note||'An administrator needs to review your ownership proof before you can add products.')}</p>${kv('Brand',b.name)}${kv('Code',b.code)}${kv('Expires',date(b.expires))}<div class="actions">${b.status==='Pending'?hot('Open admin review demo',"switchRole('Admin','admin/Brands')"):hot('Edit and resubmit',`go('register/${db.owner}')`)}</div>`);return}
 work.innerHTML+=tabs(brandTabs,t,'brandTab')+'<div id="brandBody"></div>'
 const el=$('brandBody')
 const add=hot('＋ Add product',"go('add')"),prom=hot('Promote a product →',"go('promo')")
 const summary=metrics([['Total products',a.length,pub.length+' published'],['Average rating',count?(pub.reduce((s,x)=>s+x.avg*x.base+(x.v||0),0)/count).toFixed(1):'—','Weighted by votes'],['Total votes',fmt(count),'Across all products'],['Best global rank',pub.find(x=>x.r)?'#'+pub.find(x=>x.r).r:'—','Community rankings']])
 const productList=items=>group(items.map(p=>{const live=pub.find(x=>x.i===p.i)
 return record(p.name,(live?`★ ${live.mean} · ${live.count} votes · ${live.r?'#'+live.r:'Provisional'}`:cats[p.c])+(p.note?' · '+p.note:''),p.status==='Archived'?'':button('Edit',`go('add/${p.i}')`),live?`<button onclick="detail(${p.i})" aria-label="View product">${pack(p.i)}</button>`:pack(p.i),p.edit?'Edit pending':p.status)}).join(''))
 const graph=panel('<h2>Ratings by product</h2><p>Average score out of 10</p>'+pub.map(p=>`<div class="kv"><b>${esc(p.name)}</b><span>${p.mean} ★</span></div><div style="height:6px;border-radius:8px;background:#f1f2f5"><div style="height:100%;border-radius:8px;background:#ffb219;width:${(Number(p.mean)||0)*10}%"></div></div>`).join('')+(!pub.length?'<p>No published products yet.</p>':''))
 if(t==='Dashboard')el.innerHTML=summary+`<div class="split">${graph}${panel('<b>SPONSORED PLACEMENT</b><h2 style="margin-top:14px">Get your product noticed.</h2><p>One homepage spot for seven days.</p><div class="strong">₹999</div><div class="actions">'+prom+'</div>','soft')}</div><div class="between" style="margin-top:23px"><h2>My products</h2>${add}</div>`+productList(a)
 if(t==='Products'){el.innerHTML=add+tool(['All statuses','Published','Pending','Rejected'],'brandFilter')+'<div id="brandList"></div>';window.brandFilter=()=>$('brandList').innerHTML=productList(results(a).filter(p=>!$('filter').selectedIndex||p.status===val('filter')||p.edit&&val('filter')==='Pending'));window.brandFilter()}
 if(t==='Analytics')el.innerHTML=summary+trends()+graph+panel('<h2>Consumer insights</h2>'+kv('Most votes',[...pub].sort((x,y)=>y.count-x.count)[0]?.name||'—')+kv('Rated 9 or higher',pub.filter(x=>+x.mean>=9).length)+kv('Awaiting first rating',pub.filter(x=>!x.count).length))
 if(t==='Analytics')trend(7);if(t==='Promotions'||t==='Payments'){
 const pay=t==='Payments',a=books.filter(x=>!pay||x.paid||['Verify','Mismatch','Held'].includes(x.status))
 el.innerHTML=`<div class="between"><h2>${pay?'Payment history':'Promotion history'}</h2>${pay?button('Export CSV','exportBooks(true)'):prom}</div>`+group([...a].reverse().map(r=>record(product(r.i).name,`RTP-${r.id} · ₹999 · ${date(r.t)}${!pay?' · '+r.views+' views · '+r.clicks+' clicks · '+(r.views?100*r.clicks/r.views:0).toFixed(2)+'% CTR':''}`,button('View',`go('promo/${r.id}')`),pack(r.i),pay&&r.paid&&r.status==='Confirmed'?'Paid':state(r))).join(''))
 }
 if(t==='Settings'){el.innerHTML=panel(`<h2>Brand profile</h2><p>${b.edit?'Profile update pending approval.':'Changes go to the administrator for review.'}</p><form id="profile" class="fm">${inp('site','Official website',b.edit?.site||b.site,'type="url" required')}${inp('about','Description',b.edit?.about||b.about,'maxlength="300"')}${error}<button class="btn hot">Submit changes</button></form>`);$('profile').onsubmit=e=>{e.preventDefault();if(!url(val('site')))return err('Enter a valid HTTPS page.');b.edit={site:val('site'),about:val('about')};persist();brand()}}
}
function addProduct(){
 const b=owner(),id=arg===''?null:Number(arg),old=id===null?null:product(id),editing=id!==null
 if(b.status!=='Approved'||editing&&(!old||old.brand!==b.name||old.status==='Archived'))return go('brand')
 const key=db.owner+'-'+arg, data=db.drafts[key]||(editing?old.edit||old:{market:b.country,c:1})
 let image=data.photo||'',img=data.img
 work.innerHTML=title(editing?'Edit product':'Add product',b.name+' · Verified brand',button('My products',"go('brand/Products')")+button('Save draft','saveDraft()'))+`<div class="split">${panel(`<h2>Product details</h2><form id="productForm" class="fm">${inp('pname','Product name *',data.plain||data.name,'minlength="2" maxlength="100" required')}<div class="pair">${select('cat','Category',cats.slice(1),cats[data.c])}${inp('flavour','Flavour or variant',data.flavour,'maxlength="60"')}${select('market','Market',countries,data.market)}<div class="pair">${inp('amount','Pack size',data.amount,'type="number" min="0.01" step="0.01"')}${select('unit','Unit',['g','kg','ml','L','pieces'],data.unit)}</div></div>${inp('barcode','Barcode (optional)',data.barcode,'inputmode="numeric" maxlength="14" placeholder="GTIN"')}${imgField}${error}<div class="actions">${button('Load sample','loadSample()')}<button class="btn hot">Review product →</button></div></form>`)}<div class="stacked"><div id="preview"></div>${panel('<h3>One listing per flavour</h3><p>Keep pack sizes together so they share the same ratings. Separate flavours get their own listings.</p>','soft')}</div></div>`
 const read=()=>({brand:b.name,name:[val('flavour'),val('pname')].filter(Boolean).join(' '),plain:val('pname'),flavour:val('flavour'),market:val('market'),amount:val('amount'),unit:val('unit'),size:val('amount')?val('amount')+' '+val('unit'):'',barcode:val('barcode'),c:$('cat').selectedIndex+1,img,photo:image})
 const preview=()=>{let x=read();$('preview').innerHTML=panel(`<h2>Product preview</h2><div class="pre">${src(x)?`<img alt="" src="${esc(src(x))}">`:editing&&id<16?pack(id):'No image added'}</div><strong>${esc(x.brand)}</strong><h2>${esc(x.name||'Product name')}</h2><p>${esc([cats[x.c],x.market,x.size].filter(Boolean).join(' · '))}</p>`)}
 imageInput(p=>{img=null;image=p;preview()});$('productForm').oninput=preview;preview()
 window.saveDraft=()=>{if(uploading)return;db.drafts[key]=read();persist();notify('Draft saved')}
 window.loadSample=()=>{$('pname').value='Potato Chips';$('flavour').value='Smoky Paprika';$('amount').value='75';$('cat').selectedIndex=0;img=b.name==='CrunchBite'?0:null;image='';preview()}
 $('productForm').onsubmit=e=>{
 e.preventDefault();const x=read();if(uploading)return err('Wait for the upload.')
 if(x.plain.length<2||x.unit==='pieces'&&!Number.isInteger(+x.amount))return err('Check the name and quantity.')
 if(x.barcode&&!validGTIN(x.barcode))return err('Invalid barcode. Check length and check digit.')
 if(db.products.some(p=>p.i!==id&&p.status!=='Rejected'&&[p,p.edit].filter(Boolean).some(y=>x.barcode&&x.barcode===y.barcode||y.brand===b.name&&y.market===x.market&&norm(y.name)===norm(x.name))))return err('This listing or barcode already exists. Edit the existing product instead.')
 openBox(`<h2>Review product</h2>${kv('Brand',x.brand)}${kv('Product',x.name)}${kv('Category',cats[x.c])}${kv('Market',x.market)}${kv('Pack size',x.size||'—')}${kv('Barcode',x.barcode||'—')}<form id="confirm" class="fm">${ck('rights','I confirm the details and rights to the submitted artwork.')}<button class="btn hot">Submit for review</button></form>`+button('Edit details','m.close()'))
 $('confirm').onsubmit=e=>{e.preventDefault();if(editing&&old.status==='Published')old.edit=x;else if(editing)Object.assign(old,x,{status:'Pending',note:''});else db.products.push({...x,i:db.products.length,status:'Pending',avg:0,base:0});delete db.drafts[key];persist();go('brand/Products');notify('Submitted to Admin → Products')}
 }
}
function state(r){if(r.status==='Held'&&r.until<=now())return 'Expired hold';return r.status==='Confirmed'?(r.paused?'Paused':r.t>now()?'Scheduled':r.t+7*day>now()?'Live':'Completed'):r.status}
function liveAd(){return db.books.find(r=>state(r)==='Live'&&product(r.i).status==='Published')}
function conflict(t,id){return db.books.some(r=>r.id!==id&&r.t===t&&!['Rejected','Cancelled','Refunded','Requested','Expired'].includes(r.status))}
const receipt=r=>openBox(`<h2>Demo receipt</h2>${kv('Booking','RTP-'+r.id)}${kv('Payment ID','TEST-'+r.id)}${kv('Paid on',date(r.paid))}${kv('Total','₹999')}${kv('Status',state(r))}${r.ref?kv('Refund',r.ref):''}<p>Sample payment only. No money transferred.</p>`)
function booking(id){return db.books.find(b=>b.id===Number(id))}
function exportBooks(own=false){downloadRows([['Booking','Product','Start UTC','Status','Net INR','Payment'],...db.books.filter(r=>!own||product(r.i).brand===owner().name).map(r=>[r.id,product(r.i).name,date(r.t),state(r),r.paid&&r.status!=='Refunded'?999:0,r.paid?'TEST-'+r.id:''])])}
function downloadRows(rows){
 const a=document.createElement('a'),quote=v=>{let s=String(v??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
 a.href=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='RankTheProduct-'+screen+'-'+arg+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function promotion(){
 const b=owner(),a=mine().filter(x=>x.status==='Published'),r=booking(arg)
 if(b.status!=='Approved'||r&&product(r.i).brand!==b.name)return go('brand')
 work.innerHTML=title('Promote a product','One sponsored homepage placement · ₹999 for seven days',button('Campaign history',"go('brand/Promotions')"))
 if(!a.length)return work.innerHTML+=panel('<h2>Publish a product first</h2><p>Only approved products are eligible.</p>'+button('My products',"go('brand/Products')",'full'))
 work.innerHTML+='<div class="split"><section class="box panel" id="booking"></section><div id="creative"></div></div>'
 const ad=i=>{$('creative').innerHTML=`<div class="box heroAd"><div class="pad"><h2>Homepage preview</h2></div><div style="position:relative"><div class="pre">${photo(i)}</div><span class="badge">Sponsored</span></div><div class="pad"><h2>${esc(product(i).name)}</h2><p>${esc(b.name)} · ${cats[product(i).c]}</p>${button('View brand ↗',`showBrand(${i})`,'dark full')}</div></div>`+panel('<h3>Booking summary</h3>'+kv('Homepage spot','₹999')+kv('Duration','7 days')+'<p class="help">One payment. No auto-renewal. Ratings stay independent.</p>')}
 if(!r){
 const slots=times(),first=slots.find(t=>!conflict(t))
 $('booking').innerHTML=`<h2>Choose your product</h2><form class="fm" id="bookingForm"><select class="field" id="pick" aria-label="Product">${a.map(p=>`<option value="${p.i}">${esc(p.name)}</option>`).join('')}</select><h3>Choose a week</h3><div class="pair">${slots.map(t=>`<label class="week"><input type="radio" name="slot" required value="${t}" ${t===first?'checked':''} ${conflict(t)?'disabled':''}><span>${date(t)}<small>${conflict(t)?'Booked':'Available'}</small></span></label>`).join('')}</div><p class="help" id="range"></p>${ck('terms','I understand that sponsored placements cannot affect organic rankings.')}<button class="link" type="button" onclick="terms()">Booking and refund policy</button>${error}<button class="btn hot" ${!first?'disabled':''}>Request booking · ₹999</button><small>Payment follows operator approval. All steps are simulated.</small></form>`
 const update=()=>{ad(+$('pick').value);const t=+$('bookingForm').elements.slot.value;$('range').textContent=t?ist(t)+' to '+ist(t+day*7)+' · Monday 00:00 UTC':'No slots available.'}
 $('bookingForm').onchange=update;update()
 $('bookingForm').onsubmit=e=>{e.preventDefault();let t=+e.target.elements.slot.value;if(!t||conflict(t)||t<now()+2*day)return err('Week unavailable. Choose another date.');let id=101+db.books.length;db.books.push({id,t,i:+val('pick'),status:'Requested',views:0,clicks:0});persist();go('promo/'+id)};return
 }
 ad(r.i)
 const s=state(r),isPayment=['Verify','Mismatch','Refund requested'].includes(s)
 let html=pill(s)+`<h2 style="margin:12px 0">Booking RTP-${r.id}</h2>`+kv('Product',product(r.i).name)+kv('Starts',ist(r.t))+kv('Ends',ist(r.t+7*day))+kv('Amount','₹999 INR')+kv('Views / clicks',r.views+' / '+r.clicks)
 if(r.note)html+=kv('Operator note',r.note)
 if(s==='Held')html+=kv('Pay before',ist(r.until))+hot('Pay ₹999 · Demo',`pay(${r.id})`)
 if(s==='Requested'||isPayment||s==='Expired hold')html+=`<p>Waiting for administrator review.</p>`+button('Open admin review demo',`switchRole('Admin','admin/${isPayment?'Payments':'Promotions'}')`,'full')
 if(s==='Requested'||s==='Held')html+=button('Cancel request',`cancelBooking(${r.id})`,'full')
 if(s==='Scheduled')html+=button('Preview booked homepage',`go('preview/${r.id}')`,'full')
 if(r.paid)html+=button('View receipt',`receipt(booking(${r.id}))`,'full')
 if((s==='Scheduled'||s==='Paused')&&now()<r.t)html+=button('Request full refund',`cancelBooking(${r.id})`,'full')
 $('booking').innerHTML=html+button('New campaign',"go('promo')",'full')
}
function terms(){openBox('<h2>Booking and refunds</h2><p>Requests do not reserve a week. Approved requests have a 24-hour payment hold. Full refunds may be requested before the start or for non-delivery. After the start, contact support for any dispute. No traffic guarantees.</p>')}
function cancelBooking(id){let r=booking(id);if(!confirm(r.paid?'Request a full refund?':'Cancel this request?'))return;r.status=r.paid?'Refund requested':'Cancelled';persist();promotion()}
function pay(id){
 let r=booking(id);if(state(r)!=='Held')return promotion()
 openBox('<h2>Razorpay checkout demo</h2><p>No payment details are collected.</p>'+kv('Booking','RTP-'+id)+kv('Total','₹999 INR')+hot('Simulate successful payment',`paid(${id})`)+button('Simulate failed payment',`m.close();notify('Payment failed. Retry during the hold.')`))
}
function paid(id){const r=booking(id);m.close();if(state(r)==='Held'){r.status='Verify';r.note=''}persist();promotion()}


const sections=['Overview','Brands','Products','Promotions','Payments','Revenue','Users','Support','Activity']
function adminRecords(){
 let all=[]
 function rec(k,obj,n,s,d,pending,actions=[],pic='',more=''){all.push({k,obj,n,s,d,pending,actions,pic,more})}
 for(let b of db.brands){
 let s=b.edit?'Profile edit':b.status,active=b.edit||b
 rec('Brands',b,b.name,s,b.type||b.country,!!b.edit||s==='Pending',b.edit||s==='Pending'?['Reject','Approve']:[],b.logo?`<img alt="" class="miniImg" src="${esc(b.logo)}">`:'',kv('Official profile',active.site)+kv('Description',active.about||'—')+(b.code?kv('Proof page',b.proof||b.site)+kv('Demo code',b.code)+kv('Expires',date(b.expires)):''))
 }
 db.products.forEach(p=>{
 const x=p.edit||p
 rec('Products',p,x.name,p.edit?'Edit pending':p.status,p.brand+' · '+cats[x.c],!!p.edit||p.status==='Pending',p.edit||p.status==='Pending'?['Reject','Publish']:p.status==='Published'?['Archive']:p.status==='Archived'?['Restore']:[],pack(p.i),kv('Market',x.market)+kv('Size',x.size||'—')+kv('Barcode',x.barcode||'—')+(src(x)?`<img class="cover" src="${esc(src(x))}" alt="">`:''))
 })
 for(let r of [...db.books].reverse()){
 let p=product(r.i),s=state(r),details=kv('Start',ist(r.t))+kv('End',ist(r.t+7*day))+kv('Total','₹999 INR')
 let actions=s==='Requested'?['Reject','Hold 24 hours']:['Live','Scheduled'].includes(s)?['Pause']:s==='Paused'?['Resume']:['Held','Expired hold'].includes(s)?['Release unpaid hold']:[]
 rec('Promotions',r,p.name,s,'RTP-'+r.id+' · '+date(r.t),['Requested','Expired hold'].includes(s),actions,pack(p.i),details)
 if(r.paid||['Verify','Mismatch'].includes(s)){
 let st=['Refunded','Refund requested','Verify','Mismatch'].includes(s)?s:'Paid'
 rec('Payments',r,p.brand,st,'RTP-'+r.id+' · ₹999',['Verify','Mismatch','Refund requested'].includes(st),st==='Verify'?['Flag mismatch','Verify payment']:st==='Mismatch'?['Recheck']:st==='Refund requested'?['Confirm refund']:[],pack(p.i),details+kv('Demo provider ID','TEST-'+r.id)+kv('Capture','Full amount · INR')+(r.ref?kv('Refund ID',r.ref):''))
 }
 }
 rec('Users',db,'Bharat Bhushan',db.blocked?'Suspended':db.flag?'Flagged':'Active',db.order.length+' personal votes · Demo individual',db.flag,db.blocked?['Reinstate']:['Suspend',...(db.flag?['Dismiss flag']:[])],'','<p>Review the sample flag before acting. Suspension excludes personal ratings and blocks new votes.</p>')
 db.tickets.forEach((t,i)=>rec('Support',t,'Ticket #'+(501+i),t.status,t.text,t.status==='Open',t.status==='Open'?['Resolve']:[]))
 db.log.forEach(x=>rec('Activity',x,x.n,x.action,x.d,false))
 return all
}
let adminTab,adminList,adminRows,period=6
const net=r=>r.paid&&r.status!=='Refunded'?999:0
function admin(){
 adminTab=sections.includes(arg)?arg:'Overview';adminList=adminRecords()
 const n=adminList.filter(x=>x.pending).length,gross=db.books.filter(x=>x.paid).length*999,total=db.books.reduce((a,b)=>a+net(b),0)
 const nav=sections.map(k=>`<button class="${k===adminTab?'on':''}" onclick="go('admin/${k}')">${k} ${adminList.filter(x=>x.k===k&&x.pending).length||''}</button>`).join('')
 const k=adminTab
 const arr=k==='Revenue'?[['Gross receipts',money(gross),'All payments'],['Refunds',money(gross-total),'Completed'],['Net receipts',money(total),'Before fees'],['Live slots',liveAd()?1:0,'Homepage']]:[['Needs review',n,'Across all queues'],['Verified brands',db.brands.filter(x=>x.status==='Approved').length,'Managed brands'],['Published products',ranked().length,'Global catalogue'],['Net receipts',money(total),'After refunds']]
 const options=k==='Overview'?sections.slice(1,-1).filter(x=>x!=='Revenue'):[...new Set(adminList.filter(x=>x.k===(k==='Revenue'?'Payments':k)).map(x=>x.s))]
 work.innerHTML=`<div class="adminGrid"><div class="sideMenu">${nav}</div><div style="min-width:0">${title(k==='Overview'?'Admin overview':k,'Operator demo · Decisions update the shared catalogue.',button('Export CSV','adminCSV()'))}${metrics(arr)}<div class="split"><div style="min-width:0"><h2>${k==='Overview'?'Review queue':k==='Revenue'?'Payment ledger':k+' records'}</h2>${tool(['All',...options],'drawAdmin')}<div id="queue"></div></div><div id="charts"></div></div></div></div>`
 drawAdmin();charts()
}
function charts(){
 let months=Array.from({length:period},(_,i)=>new Date(Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth()-period+1+i,1)))
 const values=months.map(t=>db.books.reduce((s,r)=>s+(r.paid&&t.toISOString().slice(0,7)===new Date(r.paid).toISOString().slice(0,7)?net(r):0),0)),ad=liveAd()
 $('charts').innerHTML=panel(`<div class="between"><h3>Net receipts</h3><select aria-label="Period" onchange="period=+this.value;charts()"><option value="6">6 mo</option><option value="3" ${period===3?'selected':''}>3 mo</option></select></div><b class="strong">${money(values.reduce((a,b)=>a+b,0))}</b><small>By capture month · Before fees</small><div class="chart">${values.map((v,i)=>`<div title="${money(v)}"><i style="height:${112*v/Math.max(1,...values)}px"></i><small>${date(months[i]).split(' ')[1]}</small></div>`).join('')}</div>`)+panel('<h3>Homepage slot</h3>'+(ad?`<div class="pre">${photo(ad.i)}</div><b>${esc(product(ad.i).name)}</b><small>Sponsored · Live</small>`:'<p>No active placement</p>')+button('Manage placements',"go('admin/Promotions')",'full'))
}
function drawAdmin(){
 const k=adminTab
 adminRows=adminList.filter(x=>(k==='Overview'?x.pending:x.k===(k==='Revenue'?'Payments':k))&&(!$('filter').selectedIndex||val('filter')===(k==='Overview'?x.k:x.s))&&clean([x.k,x.n,x.d,x.s].join(' ')).includes(clean(val('find'))))
 $('queue').innerHTML=group(adminRows.map((x,i)=>record(x.n,(k==='Overview'?x.k+' · ':'')+x.d,k==='Activity'?'':button(x.actions.length?'Review':'View',`inspect(${i})`),x.pic||`<div class="token">${esc(x.n.slice(0,2))}</div>`,x.s)).join(''))
}
function adminCSV(){if(adminTab==='Revenue')return exportBooks();downloadRows([['Section','Record','Status','Details','Note'],...adminRows.map(x=>[x.k,x.n,x.s,x.d,x.obj.note])])}
function inspect(i){
 const x=adminRows[i],r=x.obj
 openBox(`${pill(x.s)}<h2 style="margin-top:12px">${esc(x.n)}</h2><p>${esc(x.d)}</p>${x.more||''}${r.note?kv('Previous note',r.note):''}${x.actions.length?`<div class="fm">${x.s==='Verify'?inp('proofId','Enter matching demo payment ID'):x.s==='Refund requested'?inp('proofId','Unique refund ID (REF-1234)'):''}${inp('note','Decision note','','maxlength="160"')}${ck('checked','I reviewed the sample evidence for this action.')}${error}</div><div class="actions">${x.actions.map((a,j)=>button(a,`decision(${i},${j})`,j===x.actions.length-1?'hot':'')).join('')}</div>`:button('Close','m.close()')}`)
}
function decision(i,j){
 if(!role('Admin'))return
 const x=adminRows[i],r=x.obj,a=x.actions[j],reason=val('note')
 if(!reason||!$('checked').checked)return err('Enter a decision note and confirm your review.')
 if(a==='Approve'&&!r.edit&&r.expires<now())return err('Challenge expired. Reject and request new evidence.')
 if(a==='Reject'){if(r.edit)delete r.edit;else r.status='Rejected'}
 if(a==='Approve'||a==='Publish'){if(r.edit){Object.assign(r,r.edit);delete r.edit}r.status=a==='Approve'?'Approved':'Published'}
 if(a==='Archive'){
 if(db.books.some(x=>x.i===r.i&&['Verify','Requested','Scheduled','Paused','Held','Live'].includes(state(x))))return err('Resolve active bookings before archiving this product.')
 r.status='Archived'
 }
 if(a==='Restore')r.status='Published'
 if(a==='Hold 24 hours'){
 if(conflict(r.t,r.id)||r.t<=now()+day||product(r.i).status!=='Published')return err('Slot or product unavailable. Reject this request.')
 r.status='Held';r.until=now()+day
 }
 if(a==='Release unpaid hold')r.status='Expired'
 if(a==='Pause'||a==='Resume')r.paused=a==='Pause'
 if(a==='Flag mismatch')r.status='Mismatch'
 if(a==='Recheck')r.status='Verify'
 if(a==='Verify payment'){
 if(val('proofId')!=='TEST-'+r.id)return err('Payment ID mismatch.')
 if(conflict(r.t,r.id)||r.t<=now())return err('This slot cannot be activated. Flag it for review.')
 r.status='Confirmed';r.paid=now()
 }
 if(a==='Confirm refund'){
 const ref=val('proofId')
 if(!/^REF-\d{4,10}$/.test(ref)||db.books.some(x=>x.ref===ref))return err('Use a unique reference like REF-1234.')
 r.ref=ref;r.status='Refunded'
 }
 if(x.k==='Users'){db.blocked=a==='Suspend';db.flag=false}
 if(a==='Resolve')r.status='Resolved'
 r.note=reason;db.log.unshift({n:x.n,action:a,d:x.k+' · '+reason+' · '+ist(now())})
 persist();m.close();admin();notify('Demo updated · '+a)
}

setInterval(()=>{if(screen==='home')render();if(screen==='promo'&&booking(arg)&&!m.open&&$('booking')?.querySelector('.tag')?.textContent!==state(booking(arg)))promotion()},30000)

function drawProduct(){
 if(current===null)return;
 const i=current,all=ranked(),x=all.find(z=>z.i===i),mine=db.role==="Individual"&&x.v,catName=cats[x.c];
 document.title=x.name+' · '+x.brand+' | RankTheProduct';
 $('pd').hidden=false;$('catalog').hidden=true;
 const similar=all.filter(p=>p.c===x.c&&p.i!==i).slice(0,3);
 $('pd').innerHTML=`
 <div id="crumb"><button onclick="listView()">Rankings</button>${chev}<button onclick="byCategory(${x.c})">${catName}</button>${chev}<span>${esc(x.name)}</span></div>
 <section class="feature box">
 <button class="photo" aria-label="Enlarge product image" onclick="zoomPhoto()">${photo(i)}<span class="expand">${icon('M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6')}</span></button>
 <div class="overview">
 <button class="brandlink" onclick="showBrand(${i})">${esc(x.brand)} ${chev}</button>
 <h1>${esc(x.name)}</h1>
 <div class="meta">${catName}<i></i>${esc(x.market)} ${esc(x.size||"")}</div>
 <div class="summary"><div><b class="score">${star}${x.mean}<em>/10</em></b><small id="total">${fmt(x.count)} votes</small></div><div><b class="score place">${cup}${x.r?"#"+x.r:"—"}</b><small>${x.r?"Global rank":"Provisional"}</small></div></div>
 <button class="btn hot" id="mainRate" onclick="rate(${i})">${star}${mine?'Edit your rating · '+mine+'/10':'Rate this product'}</button>
 <p class="hint">${db.role==='Brand'?'Voting is for individual accounts only.':!db.role?'Sign in with Google to vote.':mine?'You can update or remove your vote.':'Only rate products you’ve tried.'}</p><button class="link" onclick="fav(${i})">${db.favs.includes(i)?"♥ Saved":"♡ Save to favourites"}</button>
 </div>
 <div class="breakdown"><h2>Rating breakdown</h2>${breakdown(i)}<button class="link" onclick="method()">${icon('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5')} How rankings work</button></div>
 </section>
 <div class="more"><h2>More in ${catName}</h2><button class="link" onclick="byCategory(${x.c})">View all &nbsp; →</button></div>
 <div class="similar">${similar.map(z=>`<button class="box" onclick="detail(${z.i})">${pack(z.i)}<span><small>${esc(z.brand)}</small><strong>${esc(z.name)}</strong><b class="score">${star}${z.mean}<em>/10</em></b></span></button>`).join('')}</div>
 <footer><span>Interactive preview · Sample ratings and product artwork</span><button onclick="clearDemo()">Reset demo</button></footer>`;
}

route();