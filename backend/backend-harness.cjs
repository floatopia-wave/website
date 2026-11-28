const fs=require('fs'), vm=require('vm');
const src=fs.readFileSync(require('path').join(__dirname,'website-booking-backend.gs'),'utf8');
function mkSheet(rows){return {rows, getLastRow(){return this.rows.length}, getLastColumn(){return Math.max(1,...this.rows.map(r=>r.length))},
 getRange(r,c,nr=1,nc=1){const sh=this;return {setValue(v){(sh.rows[r-1]=sh.rows[r-1]||[])[c-1]=v},getValue(){return (sh.rows[r-1]||[])[c-1]},getValues(){const out=[];for(let i=0;i<nr;i++){const row=sh.rows[r-1+i]||[];out.push(Array.from({length:nc},(_,j)=>row[c-1+j]===undefined?'':row[c-1+j]))}return out},
  setValues(v){v.forEach((row,i)=>{sh.rows[r-1+i]=row})}}},
 appendRow(r){this.rows.push(r)}}}
const today=new Date(Date.now()+8*3600e3).toISOString().slice(0,10);
const add=(n)=>new Date(Date.parse(today+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
const D1=add(5), D2=add(6), D3=add(7);
const tabs={
 'Config':mkSheet([['Key','Value'],['cottages',2],['rate',4500],['maxGuests',45],['deposit',2000],['startTime','8:00 AM'],['endTime','4:00 PM'],['timezone','Asia/Manila'],['maxAdvanceDays',365],['bookingsOpen','TRUE'],['legacyCheckEnabled','TRUE'],['legacyCalendarSheetId','OLD'],['telegramEnabled','FALSE']]),
 'Rentals':mkSheet([['ID'],['jetski','Jetski',7000,'hour',4,'TRUE'],['snorkel','Snorkel',150,'day',20,'TRUE'],['drone','Drone',500,'session',4,'FALSE']]),
 'Payment Accounts':mkSheet([['M'],['GCash','GCash','J','09533773225','TRUE'],['PNB','PNB','T','401810021247','TRUE']]),
 'Bookings':mkSheet([['Reference']]),'Booking Items':mkSheet([['R']]),'Blocked Dates':mkSheet([['D'],[D3,'','typhoon']]),'Activity Log':mkSheet([['T']]),
};
const legacy={'Bookings':mkSheet([['h'],['h2'],[new Date(D1+'T00:00:00+08:00'),...Array(13).fill(''),'Confirmed'],[D1,...Array(13).fill(''),'cancelled'],[D2,...Array(13).fill(''),'']])};
let files=[], telegram=0, tg=[];
const PROPS={WEBSITE_API_SECRET:'s3cret',PAYMENT_FOLDER_ID:'F'};
const ctx={console,
 SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:n=>tabs[n]}),openById:id=>{if(id!=='OLD')throw new Error('no access');return {getSheetByName:n=>legacy[n],getSpreadsheetTimeZone:()=>'Asia/Manila'}},flush(){}},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>PROPS[k]||null,setProperty(k,v){PROPS[k]=v}})},
 LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
 DriveApp:{getFolderById:()=>({createFile:b=>{files.push(b);return {getUrl:()=>'https://drive/x',setDescription(){}}}})},
 Utilities:{formatDate:(d,tz,f)=>new Date(d.getTime()+8*3600e3).toISOString().slice(0,10),base64Decode:s=>Buffer.from(s,'base64'),newBlob:(b,m,n)=>({b,m,n})},
 UrlFetchApp:{fetch(u,o){telegram++;tg.push({m:u.split('/').pop(),p:JSON.parse(o.payload)});return {getContentText:()=>'{}'}}},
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
tap('WB|APPROVE|'+ref); ok(rowOf()[4]==='Confirmed'&&rowOf()[5]==='Verified'&&rowOf()[25]==='@staff','approve sets Confirmed + reviewer');
tg=[]; tap('WB|REJECT|'+ref); tap('WB|CONFIRMREJECT|'+ref); ok(rowOf()[4]==='Confirmed'&&tg.some(x=>/already Confirmed/.test(x.p.text||'')),'second review refused');
r=post({action:'submitBooking',secret:'s3cret',booking:{...base,submissionId:'tgtest-0002',date:add(21)}}); const ref2=r.reference;
tap('WB|REJECT|'+ref2); ok(tabs.Bookings.rows.find(x=>x[0]===ref2)[4]==='Pending Payment Verification','reject asks to confirm first');
tap('WB|CONFIRMREJECT|'+ref2); ok(tabs.Bookings.rows.find(x=>x[0]===ref2)[4]==='Rejected','confirm reject sets Rejected');
ok(!(post({action:'getAvailability',secret:'s3cret'}).taken[add(21)]),'rejected date is free again');
tabs.Config.rows[11][1]='MISSING';
r=post({action:'getAvailability',secret:'s3cret'}); ok(r.success===false,'legacy unreadable -> availability fails closed');
console.log(JSON.stringify(tabs.Bookings.rows[1]));
