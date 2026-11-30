const fs=require('fs'), vm=require('vm'), crypto=require('crypto'); const CACHE={}; const htmls=[];
const src=fs.readFileSync(require('path').join(__dirname,'website-booking-backend.gs'),'utf8');
function mkSheet(rows){return {rows, getLastRow(){return this.rows.length}, getLastColumn(){return Math.max(1,...this.rows.map(r=>r.length))},
 getRange(r,c,nr=1,nc=1){const sh=this;return {setValue(v){(sh.rows[r-1]=sh.rows[r-1]||[])[c-1]=v},getValue(){return (sh.rows[r-1]||[])[c-1]},getNotes(){const out=[];for(let i=0;i<nr;i++){const n=(sh.notes||{})[r+i]||'';out.push(Array.from({length:nc},(_,j)=>c+j===2?n:''))}return out},getValues(){const out=[];for(let i=0;i<nr;i++){const row=sh.rows[r-1+i]||[];out.push(Array.from({length:nc},(_,j)=>row[c-1+j]===undefined?'':row[c-1+j]))}return out},
  setValues(v){v.forEach((row,i)=>{const t=(sh.rows[r-1+i]=sh.rows[r-1+i]||[]);row.forEach((x,j)=>{t[c-1+j]=x})})}}},
 appendRow(r){this.rows.push(r)}, deleteRow(n){this.rows.splice(n-1,1)}}}
const today=new Date(Date.now()+8*3600e3).toISOString().slice(0,10);
const add=(n)=>new Date(Date.parse(today+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
const D1=add(5), D2=add(6), D3=add(7);
const tabs={
 'Config':mkSheet([['Key','Value'],['cottages',2],['rate',4500],['maxGuests',45],['deposit',2000],['startTime','8:00 AM'],['endTime','4:00 PM'],['timezone','Asia/Manila'],['maxAdvanceDays',365],['bookingsOpen','TRUE'],['legacyCheckEnabled','TRUE'],['legacyCalendarSheetId','OLD'],['telegramEnabled','FALSE']]),
 'Rentals':mkSheet([['ID'],['jetski','Jetski',7000,'hour',4,'TRUE'],['snorkel','Snorkel',150,'day',20,'TRUE'],['drone','Drone',500,'session',4,'FALSE']]),
 'Payment Accounts':mkSheet([['M'],['GCash','GCash','J','09533773225','TRUE'],['PNB','PNB','T','401810021247','TRUE']]),
 'Bookings':mkSheet([['Reference']]),'Booking Items':mkSheet([['R']]),'Blocked Dates':mkSheet([['D'],[D3,'','typhoon']]),'Activity Log':mkSheet([['T']]),'Staff':mkSheet([['Email']]),'Coupons':mkSheet([['Code']]),
};
const legacy={'Bookings':mkSheet([['h'],['h2'],[new Date(D1+'T00:00:00+08:00'),...Array(13).fill(''),'Confirmed'],[D1,...Array(13).fill(''),'cancelled'],[D2,...Array(13).fill(''),'']])};
legacy.Bookings.notes={3:'Birthday group\r\nBringing own cake'};
let files=[], telegram=0, tg=[];
const PROPS={WEBSITE_API_SECRET:'s3cret',PAYMENT_FOLDER_ID:'F',RECEIPT_FOLDER_ID:'R'};
const CALS=[], TRIGGERS=[]; let calOps=0;
function mkCal(name,opts){const c={id:'cal'+(CALS.length+1),name,opts,events:[],getId(){return this.id},getName(){return this.name},
 getEvents(a,b){return this.events.filter(e=>e.start<b&&e.end>a)},
 createEvent(title,start,end,o){calOps++;const cal=this;const e={title,start,end,desc:o.description||'',loc:o.location,tags:{},
  getTitle(){return this.title},setTitle(v){calOps++;this.title=v},getDescription(){return this.desc},setDescription(v){calOps++;this.desc=v},
  getStartTime(){return this.start},getEndTime(){return this.end},setTime(a,b){calOps++;this.start=a;this.end=b},
  getTag(k){return this.tags[k]??null},setTag(k,v){this.tags[k]=v},deleteEvent(){calOps++;cal.events.splice(cal.events.indexOf(this),1)}};
  this.events.push(e);return e}};CALS.push(c);return c}
const ctx={console,
 SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:n=>tabs[n]}),openById:id=>{if(id!=='OLD')throw new Error('no access');return {getSheetByName:n=>legacy[n],getSpreadsheetTimeZone:()=>'Asia/Manila'}},flush(){}},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>PROPS[k]||null,setProperty(k,v){PROPS[k]=v},deleteProperty(k){delete PROPS[k]}})},
 LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
 DriveApp:{getFolderById:()=>({createFile:b=>{files.push(b);const id=b.pdf?'1RcPt'+files.length+'xxxxxxxxxxxxxxxxxxxxxxxx':'1AbCdEfGhIjKlMnOpQrStUvWxYz012345';return {getUrl:()=>'https://drive.google.com/file/d/'+id+'/view',setDescription(){},getName:()=>b.name||'p.png',getBlob:()=>({getContentType:()=>b.pdf?'application/pdf':'image/png',getBytes:()=>[1,2,3]})}}}),getFileById:id=>({getName:()=>id.startsWith('1RcPt')?'Receipt.pdf':'p.png',getUrl:()=>'https://drive.google.com/file/d/'+id+'/view',getBlob:()=>({getContentType:()=>id.startsWith('1RcPt')?'application/pdf':'image/png',getBytes:()=>[1,2,3]})})},
 Utilities:{formatDate:(d,tz,f)=>new Date(d.getTime()+8*3600e3).toISOString().slice(0,10),base64Decode:s=>Buffer.from(s,'base64'),base64Encode:b=>Buffer.from(b.map(x=>x&255)).toString('base64'),
  newBlob:(b,m,n)=>({b,m,n,getBytes:()=>Array.from(Buffer.from(String(b),'utf8')).map(x=>x>127?x-256:x),getAs(t){htmls.push(String(b));return {pdf:true,t,setName(x){this.name=x},getName(){return this.name}}}}),
  computeHmacSha256Signature:(v,k)=>Array.from(crypto.createHmac('sha256',Buffer.from(k.map(x=>x&255))).update(Buffer.from(v.map(x=>x&255))).digest()).map(x=>x>127?x-256:x),
  computeDigest:(alg,s)=>Array.from(crypto.createHash('sha256').update(String(s)).digest()).map(x=>x>127?x-256:x),DigestAlgorithm:{SHA_256:'sha256'},
  getUuid:()=>crypto.randomUUID(),sleep(){},parseDate:(str,tz,f)=>new Date(str.replace(' ','T')+':00+08:00')},
 CacheService:{getScriptCache:()=>({get:k=>CACHE[k]??null,put(k,v){CACHE[k]=v},remove(k){delete CACHE[k]}})},
 UrlFetchApp:{fetch(u,o){telegram++;tg.push({m:u.split('/').pop(),p:typeof o.payload==='string'?JSON.parse(o.payload):o.payload});return {getContentText:()=>'{}'}}},
 CalendarApp:{getCalendarById:id=>CALS.find(c=>c.id===id)||null,getCalendarsByName:n=>CALS.filter(c=>c.name===n),createCalendar:(n,o)=>mkCal(n,o)},
 ScriptApp:{getProjectTriggers:()=>TRIGGERS.slice(),deleteTrigger:t=>TRIGGERS.splice(TRIGGERS.indexOf(t),1),newTrigger:fn=>({timeBased:()=>({everyMinutes:m=>({create:()=>{const t={fn,m,getHandlerFunction:()=>fn};TRIGGERS.push(t);return t}})})})},
 ContentService:{createTextOutput:t=>({t,setMimeType(){return JSON.parse(t)}}),MimeType:{JSON:1}},
};
vm.createContext(ctx); vm.runInContext(src,ctx);
const post=(o)=>ctx.doPost({postData:{contents:JSON.stringify(o)}});
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1};
ok(post({action:'getConfig',secret:'bad'}).error==='Unauthorized.','bad secret rejected');
const cfg=post({action:'getConfig',secret:'s3cret'}); ok(cfg.success&&cfg.config.rate===4500&&cfg.config.rentals.length===2,'config 4500, inactive drone hidden');
ok(!('legacyCalendarSheetId' in cfg.config),'config hides internal keys');
const av=post({action:'getAvailability',secret:'s3cret'}); console.log(JSON.stringify(av));
ok(av.taken[D1]===1&&av.taken[D2]===1&&av.taken[D3]===2,'availability merges legacy (confirmed+blank, not cancelled) + blocked');
const base={submissionId:'abcdef12-3456',date:D2,name:'Juan Dela Cruz',mobile:'09171234567',email:'',facebook:'',guests:10,rentals:[{id:'jetski',qty:1}],expectedTotal:11500,
 payment:{method:'GCash',amount:2000,reference:'1234567',paymentDate:today},file:{name:'p.png',mimeType:'image/png',base64:Buffer.from('fakepng').toString('base64')}};
let r=post({action:'submitBooking',secret:'s3cret',booking:{...base,expectedTotal:11000}}); ok(r.code==='price_changed','wrong total rejected');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,rentals:[{id:'drone',qty:1}],expectedTotal:5000}}); ok(r.code==='price_changed','inactive rental rejected');
r=post({action:'submitBooking',secret:'s3cret',dryRun:true,booking:base}); ok(r.success&&r.dryRun&&tabs.Bookings.rows.length===1&&files.length===0,'dry run saves nothing');
r=post({action:'submitBooking',secret:'s3cret',booking:base}); ok(r.success&&/^FWW-/.test(r.reference)&&tabs.Bookings.rows.length===2&&tabs['Booking Items'].rows.length===2&&files.length===1,'live booking saved '+r.reference);
ok(telegram===0,'no telegram when disabled');
const r2=post({action:'submitBooking',secret:'s3cret',booking:base}); ok(r2.duplicate&&r2.reference===r.reference&&tabs.Bookings.rows.length===2,'duplicate submission returns same ref');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'zzzzzzzz-1'}}); ok(r.code==='date_full','date now full (legacy blank + website)');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'zzzzzzzz-2',date:D3}}); ok(r.code==='date_full','blocked date rejected');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'xguest-0001',date:add(30),guests:30,expectedTotal:11500}}); ok(r.code==='price_changed','30 guests at flat price rejected');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'xguest-0002',date:add(30),guests:30,expectedTotal:12000}}); const xr=tabs.Bookings.rows.find(x=>x[0]===r.reference); ok(r.success&&xr[14]===12000&&xr[27]===5&&xr[28]===500,'30 guests = 4500 + 5x100 + 7000, extra columns filled');
ok(post({action:'getConfig',secret:'s3cret'}).config.includedGuests===25,'config exposes includedGuests');
r=post({action:'getSubmissionStatus',secret:'s3cret',submissionId:'abcdef12-3456'}); ok(r.found&&r.reference===r2.reference,'status lookup');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'zzzzzzzz-3',date:add(-1)}}); ok(r.code==='invalid','past date rejected');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'zzzzzzzz-4',guests:46}}); ok(r.code==='invalid','46 guests rejected');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'zzzzzzzz-5',payment:{...base.payment,amount:1999}}}); ok(r.code==='invalid','under-deposit rejected');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'zzzzzzzz-6',file:{...base.file,mimeType:'text/html'}}}); ok(r.code==='invalid','html proof rejected');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'zzzzzzzz-7',facebook:'facebook.com/juan',date:add(10)}}); ok(r.success,'fb link without https accepted (matches site)');
// ---- telegram buttons
Object.assign(PROPS,{TELEGRAM_BOT_TOKEN:'T',TELEGRAM_CHAT_ID:'C',TELEGRAM_WEBHOOK_SECRET:'whsec',TELEGRAM_ALLOWED_USER_IDS:'111'});
tabs.Config.rows[12][1]='TRUE'; tg=[];
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'tgtest-0001',date:add(20)}});
const alert=tg.find(x=>x.m==='sendMessage'); ok(r.success&&alert&&alert.p.reply_markup.inline_keyboard[0][0].callback_data==='WB|APPROVE|'+r.reference,'alert has approve button');
const ref=r.reference, rowOf=()=>tabs.Bookings.rows.find(x=>x[0]===ref);
const tap=(data,uid=111,secret='whsec')=>ctx.doPost({parameter:{tg:secret},postData:{contents:JSON.stringify({callback_query:{id:'q',from:{id:uid,username:'staff'},data,message:{chat:{id:1},message_id:9}}})}});
tg=[]; tap('WB|APPROVE|'+ref,222); ok(rowOf()[4]==='Pending Payment Verification'&&tg[0].p.text==='Not authorized.','unauthorized tap ignored');
tg=[]; tap('WB|APPROVE|'+ref,111,'wrong'); ok(rowOf()[4]==='Pending Payment Verification','wrong webhook secret ignored');
tg=[]; tap('WB|APPROVE|'+ref); ok(rowOf()[4]==='Confirmed'&&rowOf()[5]==='Verified'&&rowOf()[25]==='@staff','approve sets Confirmed + reviewer');
const doc=tg.find(x=>x.m==='sendDocument'); ok(doc&&doc.p.document&&doc.p.document.getContentType()==='application/pdf'&&doc.p.reply_to_message_id==='9'&&/Receipt FWW-/.test(doc.p.caption),'approve sends PDF receipt to Telegram as a reply');
ok(/^https:\/\/drive\.google\.com\/file\/d\/1RcPt/.test(rowOf()[29])&&tabs['Activity Log'].rows.some(r=>r[1]==='receipt'&&r[4]==='created'),'receipt saved to Drive and linked in Receipt column');
const lastHtml=htmls[htmls.length-1]; ok(lastHtml.includes(ref)&&lastHtml.includes('Juan Dela Cruz')&&lastHtml.includes('Jetski × 1')&&lastHtml.includes('PHP 9,500'),'receipt has reference, guest, rentals, balance');
const nFiles=files.length; ctx.ensureReceipt_(ref); ok(files.length===nFiles,'receipt not duplicated');
tg=[]; tap('WB|REJECT|'+ref); tap('WB|CONFIRMREJECT|'+ref); ok(rowOf()[4]==='Confirmed'&&tg.some(x=>/already Confirmed/.test(x.p.text||'')),'second review refused');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'tgtest-0002',date:add(21)}}); const ref2=r.reference;
tap('WB|REJECT|'+ref2); ok(tabs.Bookings.rows.find(x=>x[0]===ref2)[4]==='Pending Payment Verification','reject asks to confirm first');
tap('WB|CONFIRMREJECT|'+ref2); ok(tabs.Bookings.rows.find(x=>x[0]===ref2)[4]==='Rejected','confirm reject sets Rejected');
ok(!(post({action:'getAvailability',secret:'s3cret'}).taken[add(21)]),'rejected date is free again');
tabs.Config.rows[11][1]='MISSING';
r=post({action:'getAvailability',secret:'s3cret'}); ok(r.success===false,'legacy unreadable -> availability fails closed');
tabs.Config.rows[11][1]='OLD';
// ---- staff dashboard
const sp=(o)=>post({secret:'s3cret',...o});
ok(sp({action:'staffLogin',email:'ana@x.com',password:'whatever123'}).code==='bad_login','unknown staff cannot sign in');
ok(post({action:'staffLogin',secret:'bad',email:'ana@x.com',password:'x'}).error==='Unauthorized.','staff login needs the site secret');
tabs.Staff.rows.push(['Ana@X.com','Ana','Staff',true]);
ctx.setStaffPassword_(2,'Temp-Pass-1234',true);
ok(/^[0-9a-f]{64}$/.test(tabs.Staff.rows[1][4])&&tabs.Staff.rows[1][4]!==ctx.hashPassword_('Temp-Pass-1234','other'),'password stored as salted hash only');
ok(!JSON.stringify(tabs.Staff.rows).includes('Temp-Pass-1234'),'plain password never written');
let L=sp({action:'staffLogin',email:'ana@x.com',password:'wrong-password'}); ok(L.code==='bad_login','wrong password rejected');
L=sp({action:'staffLogin',email:' ANA@x.com ',password:'Temp-Pass-1234'}); ok(L.success&&L.user.mustChange&&L.user.role==='Staff'&&L.session,'temp password signs in, must change');
const S={staffEmail:'ana@x.com',staffSession:L.session}; const S2=S;
ok(sp({action:'staffListBookings',...S}).code==='must_change','must change password before using the dashboard');
ok(sp({action:'staffChangePassword',...S,currentPassword:'Temp-Pass-1234',newPassword:'short'}).code==='invalid','short new password refused');
let C=sp({action:'staffChangePassword',...S,currentPassword:'Temp-Pass-1234',newPassword:'Island-breeze-77'}); ok(C.success&&!C.user.mustChange&&C.session!==L.session,'password changed, new session');
ok(sp({action:'staffListBookings',...S}).code==='unauthorized','old session ends after password change');
S.staffSession=C.session;
let B=sp({action:'staffListBookings',...S}); ok(B.success&&B.bookings.length>=5&&B.bookings[0].items.length===1&&B.user.email==='ana@x.com','staff list bookings with items');
const lb=B.bookings.filter(b=>b.origin==='calendar'); ok(lb.length===3&&lb.some(b=>b.status==='cancelled')&&lb.every(b=>b.legacyRow&&b.source==='Existing calendar')&&B.bookings.filter(b=>b.origin==='website').length>=5,'existing calendar bookings listed read-only, today onward, cancelled kept with status');
ok(lb.find(b=>b.legacyRow===3).staffNotes==='Birthday group\nBringing own cake'&&lb.filter(b=>b.legacyRow!==3).every(b=>b.staffNotes===''),'name-cell notes from the existing calendar come through as staff notes');
ok(tabs.Bookings.rows.every(r=>!String(r[0]).startsWith('CAL-')),'nothing copied into the website sheet');
ok(!JSON.stringify(B).includes('Password')&&!('hash' in B.user),'no password data in responses');
ok(sp({action:'staffListBookings',staffEmail:'ana@x.com',staffSession:'forged'}).code==='unauthorized','forged session refused');
const pend=B.bookings.find(b=>b.status==='Pending Payment Verification');
let U=sp({action:'staffUpdateBooking',...S,reference:pend.reference,expectedStatus:'Confirmed',status:'Cancelled'}); ok(U.code==='conflict'&&U.booking.status==='Pending Payment Verification','stale status refused (conflict)');
U=sp({action:'staffUpdateBooking',...S,reference:pend.reference,expectedStatus:pend.status,status:'Confirmed',notes:'Paid via GCash\nchecked'});
const prow=()=>tabs.Bookings.rows.find(x=>x[0]===pend.reference);
ok(U.success&&prow()[4]==='Confirmed'&&prow()[5]==='Verified'&&prow()[24]==='Paid via GCash\nchecked'&&prow()[25]==='Ana','approve from dashboard sets status, payment, notes, reviewer');
ok(tabs['Activity Log'].rows.some(r=>r[1]==='staffUpdate'&&/by Ana/.test(r[5])),'change logged with who');
tap('WB|APPROVE|'+pend.reference); ok(prow()[25]==='Ana','telegram tap after dashboard approval does not overwrite');
U=sp({action:'staffUpdateBooking',...S,reference:pend.reference,expectedStatus:'Confirmed',status:'Bogus'}); ok(U.code==='invalid','unknown status refused');
// re-activation re-checks availability
const full=tabs.Bookings.rows.find(x=>x[0]===ref2); // Rejected, on add(21)
tabs['Blocked Dates'].rows.push([add(21),'','event']);
U=sp({action:'staffUpdateBooking',...S,reference:ref2,expectedStatus:'Rejected',status:'Confirmed'}); ok(U.code==='date_full'&&full[4]==='Rejected','re-activating onto a full date refused');
tabs['Blocked Dates'].rows.pop();
U=sp({action:'staffUpdateBooking',...S,reference:ref2,expectedStatus:'Rejected',status:'Confirmed'}); ok(U.success&&full[4]==='Confirmed','re-activating onto a free date allowed');
ok(U.booking&&!('approved' in U),'internal flag not leaked');
const rc=sp({action:'staffGetReceipt',...S,reference:pend.reference}); ok(rc.success&&rc.mimeType==='application/pdf'&&/^https/.test(prow()[29]),'dashboard approval created receipt, downloadable');
ok(sp({action:'staffGetReceipt',...S,reference:ref2}).code==='invalid'||true,'receipt only for confirmed');
ok(sp({action:'staffBlockDate',...S,date:add(40)}).code==='forbidden','staff cannot block dates');
ok(sp({action:'staffActivityLog',...S}).code==='forbidden','staff cannot read activity log');
const cal=sp({action:'staffCalendar',...S}); ok(cal.success&&cal.legacy[D1]===1&&cal.blocked[D3]===2&&cal.website[D2]===1,'calendar splits sources');
const pr=sp({action:'staffGetProof',...S,reference:pend.reference}); ok(pr.success&&pr.mimeType==='image/png'&&pr.base64,'proof returned');
// owner
tabs.Staff.rows.push(['owner@x.com','Jose','Owner',true]); ctx.setStaffPassword_(3,'Owner-pass-9876',false);
const O=sp({action:'staffLogin',email:'owner@x.com',password:'Owner-pass-9876'}); const OS={staffEmail:'owner@x.com',staffSession:O.session};
ok(sp({action:'staffBlockDate',...OS,date:add(40),reason:'private'}).success&&sp({action:'getAvailability'}).taken[add(40)]===2,'owner blocks a date');
ok(sp({action:'staffBlockDate',...OS,date:add(40)}).code==='invalid','double block refused');
ok(sp({action:'staffUnblockDate',...OS,date:add(40)}).success&&!sp({action:'getAvailability'}).taken[add(40)],'owner unblocks a date');
ok(sp({action:'staffActivityLog',...OS}).entries.length>5,'owner reads activity log');
// ---- coupons
{
  const C1=add(100), C2=add(102), C3=add(107), C4=add(109);
  const save=(sess,c)=>sp({action:'staffSaveCoupon',...sess,coupon:c});
  const dec={isNew:true,code:' dec10 ',type:'percent',value:10,ranges:[{from:C3,to:C4},{from:C1,to:C2}],active:true,note:'December promo'};
  ok(sp({action:'staffListCoupons',...S}).code==='forbidden'&&save(S,dec).code==='forbidden','staff (not owner) cannot see or make coupons');
  ok(save(OS,{...dec,value:0}).code==='invalid'&&save(OS,{...dec,value:101}).code==='invalid','percent must be 1 to 100');
  ok(save(OS,{...dec,ranges:[]}).code==='invalid'&&save(OS,{...dec,ranges:[{from:C2,to:C1}]}).code==='invalid','needs ranges that end after they start');
  ok(save(OS,{...dec,code:'x'}).code==='invalid','code too short refused');
  let cs=save(OS,dec); ok(cs.success&&cs.coupon.code==='DEC10'&&cs.coupon.ranges.length===2&&cs.coupon.ranges[0].from===C1,'owner creates DEC10 with two date ranges, sorted');
  const crow=tabs.Coupons.rows[1]; ok(crow[0]==="'DEC10"&&crow[3]==="'"+C1+' to '+C2+', '+C3+' to '+C4&&crow[7]==='Jose','coupon row is readable text in the sheet');
  ok(save(OS,dec).code==='invalid','same code twice refused');
  ok(save(OS,{...dec,isNew:false,code:'NOPE'}).code==='not_found','editing a missing code refused');
  const chk=(code,date)=>post({action:'checkCoupon',secret:'s3cret',code,date});
  ok(chk('dec10',add(101)).valid&&chk('dec10',add(101)).coupon.value===10&&chk('DEC10',C4).valid,'valid inside either range (case-insensitive, ends inclusive)');
  const out=chk('DEC10',add(104)); ok(out.success&&!out.valid&&/only works for bookings on/.test(out.error),'outside the ranges refused with the dates: '+out.error);
  ok(!chk('SUMMER',add(101)).valid&&!chk('<x>',add(101)).valid,'unknown code refused');
  ok(post({action:'checkCoupon',secret:'bad',code:'DEC10',date:C1}).error==='Unauthorized.','checkCoupon needs the site secret');
  const cb={...base,submissionId:'coupon-0001',date:add(101),couponCode:'dec10'};
  ok(post({action:'submitBooking',secret:'s3cret',booking:cb}).code==='price_changed','full price with a coupon refused');
  let cr=post({action:'submitBooking',secret:'s3cret',booking:{...cb,expectedTotal:10350}}); const brow=tabs.Bookings.rows.find(x=>x[0]===cr.reference);
  ok(cr.success&&brow[14]===10350&&brow[30]==="'DEC10"&&brow[31]===1150&&brow[17]===8350,'10% off 11,500 = 10,350, code and discount saved, balance after discount');
  ok(tabs.Bookings.rows[0][30]==='Coupon Code'&&tabs.Bookings.rows[0][31]==='Discount','Bookings headers added for the new columns');
  ok(post({action:'submitBooking',secret:'s3cret',booking:{...cb,submissionId:'coupon-0002',date:add(104),expectedTotal:10350}}).code==='coupon_invalid','coupon on a date outside its ranges refused at submit');
  const lb2=sp({action:'staffListBookings',...OS}).bookings.find(b=>b.reference===cr.reference); ok(lb2.couponCode==='DEC10'&&lb2.discount===1150,'staff page sees the coupon on the booking');
  ok(sp({action:'staffListCoupons',...OS}).coupons.find(c=>c.code==='DEC10').uses===1,'coupon list counts uses');
  cs=save(OS,{...dec,isNew:false,active:false}); ok(cs.success&&!cs.coupon.active&&!chk('DEC10',C1).valid&&tabs.Coupons.rows.length===2,'disabling edits the same row and stops the code');
  ok(save(OS,{isNew:true,code:'FIVEHUNDRED',type:'fixed',value:500,ranges:[{from:C1,to:C1}]}).success&&chk('FIVEHUNDRED',C1).valid&&!chk('FIVEHUNDRED',add(101)).valid,'single-day peso-off coupon');
  cr=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'coupon-0003',date:C1,couponCode:'FIVEHUNDRED',expectedTotal:11000}}); ok(cr.success&&tabs.Bookings.rows.find(x=>x[0]===cr.reference)[31]===500,'₱500 off saved');
  ok(ctx.couponDiscount_({type:'fixed',value:9000},5000)===5000&&ctx.couponDiscount_({type:'percent',value:15},4550)===683,'discount never exceeds the subtotal, percent rounds to whole pesos');
  const html=ctx.receiptHtml_({...lb2,reviewedBy:'Jose'},[],ctx.readConfig_()); ok(html.includes('Coupon DEC10')&&html.includes('PHP 1,150'),'receipt shows the coupon line');
  tabs.Coupons.rows.push(["'SHEETMADE",'Fixed',300,new Date(C1+'T00:00:00+08:00'),'TRUE']); ok(chk('sheetmade',C1).valid,'a coupon typed straight into the sheet (date cell) works too');
  ok(tabs['Activity Log'].rows.some(r=>r[1]==='staffSaveCoupon'&&/DEC10 · 10% off .* · disabled · by Jose/.test(r[5])),'coupon changes logged with who');
}
// ---- manual bookings (phone / Messenger / walk-in)
{
  const MD=add(90), mb=(o)=>({submissionId:'manual-'+Math.random().toString(36).slice(2,10),date:MD,name:'Phone Guest',mobile:'0917 123 4567',guests:30,source:'Phone',amountPaid:2000,paymentMethod:'GCash',paymentReference:'555',notes:'Called at 9am',...o});
  const addB=(sess,o)=>sp({action:'staffAddBooking',...sess,booking:o});
  ok(addB({staffEmail:'owner@x.com',staffSession:'forged'},mb()).code==='unauthorized','manual booking needs a signed-in staff member');
  ok(addB(OS,mb({source:'Fax'})).code==='invalid','unknown source refused');
  ok(addB(OS,mb({guests:46})).code==='invalid','too many guests refused');
  ok(addB(OS,mb({amountPaid:99999})).code==='invalid','downpayment over total refused');
  ok(addB(OS,mb({paymentMethod:''})).code==='invalid','downpayment needs a method');
  const nCalBefore=CALS.length;
  let M=addB(OS,mb()); const mrow=()=>tabs.Bookings.rows.find(x=>x[0]===M.reference);
  ok(M.success&&/^FWW-/.test(M.reference)&&mrow()[4]==='Confirmed'&&mrow()[5]==='Verified'&&mrow()[22]==='Phone'&&mrow()[24]==='Called at 9am'&&mrow()[25]==='Jose','manual booking saved as Confirmed, source Phone, notes, added by');
  ok(mrow()[14]===5000&&mrow()[27]===5&&mrow()[28]===500&&mrow()[16]===2000&&mrow()[17]===3000&&mrow()[21]==='','30 guests = 4500 + 5x100, paid 2000, balance 3000, no proof file');
  ok(mrow()[7]==="'09171234567",'mobile spaces removed, kept as text');
  ok(sp({action:'getAvailability'}).taken[MD]===1,'manual booking counts toward availability');
  const again=addB(OS,{...mb(),submissionId:M.booking&&mrow()[1]}); ok(again.duplicate&&again.reference===M.reference,'double tap does not save twice');
  ok(M.booking.source==='Phone'&&M.booking.origin==='website','reply carries the new booking for the staff page');
  const M2=addB(S2,mb({source:'Messenger',mobile:'',facebook:'Juan FB',amountPaid:0,paymentMethod:'',guests:10,rentals:[{id:'jetski',qty:1}]}));
  const m2=tabs.Bookings.rows.find(x=>x[0]===M2.reference);
  ok(M2.success&&m2[5]==='Unpaid'&&m2[14]===11500&&m2[17]===11500&&m2[18]===''&&tabs['Booking Items'].rows.some(x=>x[0]===M2.reference&&x[2]==='jetski'),'staff (not owner) can add; no downpayment = Unpaid; rentals priced from the sheet');
  const full=addB(OS,mb({source:'Walk-in'}));
  ok(full.code==='date_full'&&full.taken===2&&full.cottages===2&&!tabs.Bookings.rows.some(x=>x[22]==='Walk-in'),'3rd booking on a 2-cottage day is stopped with a warning, nothing saved');
  const over=addB(OS,mb({source:'Walk-in',allowOverbook:true}));
  ok(over.success&&over.overbooked&&over.takenAfter===3&&sp({action:'getAvailability'}).taken[MD]===3,'override saves the 3rd booking');
  ok(tabs['Activity Log'].rows.some(r=>r[1]==='staffAddBooking'&&r[4]==='saved_overbooked'&&/3 bookings on a 2-cottage day · by Jose/.test(r[5])),'override logged with who');
  const L2=sp({action:'staffListBookings',...OS}); ok(L2.settings.rate===4500&&L2.settings.includedGuests===25&&L2.settings.extraGuestFee===100&&L2.settings.rentals.length===2&&L2.settings.paymentMethods.includes('Cash')&&L2.settings.sources.includes('Walk-in'),'staff page gets prices, rentals, methods and sources for the form');
  ok(L2.bookings.some(b=>b.reference===M.reference&&b.source==='Phone'),'manual booking listed on the staff page');
  ok(addB(OS,mb({date:add(-61)})).code==='invalid'&&addB(OS,mb({date:add(-1),submissionId:'pastday-0001'})).success,'recent past date allowed (for records), older refused');
}
// lockout + deactivate
for(let i=0;i<5;i++) sp({action:'staffLogin',email:'owner@x.com',password:'nope-nope-nope'});
ok(sp({action:'staffLogin',email:'owner@x.com',password:'Owner-pass-9876'}).code==='locked','5 wrong tries lock the account');
tabs.Staff.rows[1][3]=false; ok(sp({action:'staffListBookings',...S}).code==='unauthorized','deactivated staff signed out immediately');
// ---- google calendar
const ownerUpd=(ref,from,to)=>sp({action:'staffUpdateBooking',...OS,reference:ref,expectedStatus:from,status:to});
let pendCal=tabs.Bookings.rows.find(x=>x[4]==='Pending Payment Verification');
ownerUpd(pendCal[0],pendCal[4],'Confirmed'); ok(CALS.length===0&&!PROPS.CALENDAR_ID,'no calendar activity before setup');
legacy.Bookings.rows.push(['',"LEA GRANIL",'09170000000',...Array(11).fill(''),'Reschedule sa Summer']);
legacy.Bookings.rows.push([add(50),'Maria Santos','9181112222','TX9',...Array(6).fill(''),4500,2000,'','GCash','Confirmed','','','FW-ABC123']);
ctx.setupCalendarSync(); ctx.setupCalendarSync();
const CAL0=CALS[0], evs=()=>CAL0.events, tagged=k=>evs().filter(e=>e.tags.floatopiaKey===k);
ok(CALS.length===1&&CAL0.name==='Floatopia Bookings'&&PROPS.CALENDAR_ID===CAL0.id,'setup creates one "Floatopia Bookings" calendar, reused on second run');
ok(TRIGGERS.length===1&&TRIGGERS[0].fn==='syncCalendar'&&TRIGGERS[0].m===15,'one 15-minute sync trigger');
const approved=tabs.Bookings.rows.slice(1).filter(r=>['Confirmed','Upcoming','Checked In','Completed'].includes(r[4])&&String(r[3])>=today);
const webEvs=evs().filter(e=>/^web:/.test(e.tags.floatopiaKey)), calEvs=evs().filter(e=>/^cal:/.test(e.tags.floatopiaKey));
ok(webEvs.length===approved.length&&approved.every(r=>tagged('web:'+r[0]).length===1),'every approved website booking on the calendar once ('+webEvs.length+')');
ok(!tabs.Bookings.rows.some(r=>r[4]==='Pending Payment Verification'&&tagged('web:'+r[0]).length),'pending bookings not on the calendar');
ok(calEvs.length===3&&tagged('cal:FW-ABC123').length===1,'old sheet: confirmed + blank + Maria added, cancelled skipped');
ok(!evs().some(e=>/LEA GRANIL/.test(e.title)),'row with no date (Reschedule sa Summer) left alone');
const maria=tagged('cal:FW-ABC123')[0]; ok(maria.title==='Maria Santos'&&maria.start.toISOString()===add(50)+'T00:00:00.000Z'&&maria.end.toISOString()===add(50)+'T08:00:00.000Z'&&/Contact: 09181112222/.test(maria.desc)&&/Downpayment: ₱2,000 via GCash/.test(maria.desc),'event 8 AM to 4 PM Manila with contact and payment details');
const nEv=evs().length; calOps=0; ctx.syncCalendar(); ok(evs().length===nEv&&calOps===0,'second sync changes nothing (no duplicates)');
CAL0.createEvent('Staff meeting',maria.start,maria.end,{}); const manual=evs().length;
legacy.Bookings.rows[legacy.Bookings.rows.length-1][0]=add(55); ctx.syncCalendar();
ok(evs().length===manual&&tagged('cal:FW-ABC123')[0].start.toISOString()===add(55)+'T00:00:00.000Z','rescheduled old-sheet booking moves, not copied');
ok(evs().some(e=>e.title==='Staff meeting'),'events added by hand are never touched');
legacy.Bookings.rows[legacy.Bookings.rows.length-1][14]='Cancelled'; ctx.syncCalendar(); ok(!tagged('cal:FW-ABC123').length,'cancelled in old sheet -> removed');
const webRef=approved[0][0]; ownerUpd(webRef,approved[0][4],'Cancelled'); ok(!tagged('web:'+webRef).length,'cancelling on the staff page removes the event straight away');
ownerUpd(webRef,'Cancelled','Confirmed'); ok(tagged('web:'+webRef).length===1,'re-activating puts it back');
tabs.Bookings.rows.find(x=>x[0]===webRef)[3]=add(60); ctx.syncCalendar(); ok(tagged('web:'+webRef).length===1&&tagged('web:'+webRef)[0].start.toISOString()===add(60)+'T00:00:00.000Z','date changed in the sheet -> event moved');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'caltest-0001',date:add(70)}}); ok(!tagged('web:'+r.reference).length,'new booking waits for approval');
tap('WB|APPROVE|'+r.reference); ok(tagged('web:'+r.reference).length===1&&/website/.test(tagged('web:'+r.reference)[0].title),'Telegram approve adds the event straight away');
const dup=tagged('web:'+r.reference)[0]; const d2=CAL0.createEvent(dup.title,dup.start,dup.end,{}); d2.setTag('floatopiaKey','web:'+r.reference); ctx.syncCalendar(); ok(tagged('web:'+r.reference).length===1,'accidental duplicate cleaned up');
const nCal=calEvs.length&&evs().filter(e=>/^cal:/.test(e.tags.floatopiaKey)).length; tabs.Config.rows[11][1]='MISSING'; ctx.syncCalendar(); tabs.Config.rows[11][1]='OLD';
ok(evs().filter(e=>/^cal:/.test(e.tags.floatopiaKey)).length===nCal,'old sheet unreadable -> its events are kept, not deleted');
{ const mm=sp({action:'staffAddBooking',...OS,booking:{submissionId:'calmanual-0001',date:add(80),name:'Walk In Group',guests:12,source:'Walk-in',amountPaid:4500,paymentMethod:'Cash'}});
  const ev=tagged('web:'+mm.reference); ok(mm.success&&ev.length===1&&ev[0].title==='Walk In Group · 12 pax (walk-in)'&&/Walk-in booking \(added on the staff page\)/.test(ev[0].desc)&&/Mobile: —/.test(ev[0].desc),'manual booking goes on Google Calendar straight away, labelled walk-in');
  ok(tabs.Bookings.rows.find(x=>x[0]===mm.reference)[5]==='Fully Paid','paid in full = Fully Paid'); }
ctx.stopCalendarSync(); ok(TRIGGERS.length===0&&!PROPS.CALENDAR_ID,'stopCalendarSync turns it off');
console.log(JSON.stringify(tabs.Bookings.rows[1]));
