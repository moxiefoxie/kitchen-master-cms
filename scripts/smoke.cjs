// Boot an empty, disposable SQLite CMS. No production database, credentials or outbound mail.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
if(!process.argv.includes('--worker')){
 const {spawnSync}=require('node:child_process');
 fs.mkdirSync('.tmp',{recursive:true});
 const dir=fs.mkdtempSync(path.resolve('.tmp/ci-smoke-'));
 const env=Object.fromEntries(['PATH','HOME','TMPDIR','SystemRoot'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
 Object.assign(env,{NODE_ENV:'production',ENV_PATH:path.join(dir,'absent.env'),DATABASE_CLIENT:'sqlite',DATABASE_FILENAME:path.relative(process.cwd(),path.join(dir,'data.db')),HOST:'127.0.0.1',PORT:'0',STRAPI_TELEMETRY_DISABLED:'true',STRAPI_DISABLE_UPDATE_NOTIFICATION:'true',FRONTEND_URL:'http://127.0.0.1:3000',KITCHEN_MASTER_MAIL_ACCOUNT_TRANSFER:''});
 for(const key of ['APP_KEYS','API_TOKEN_SALT','ADMIN_JWT_SECRET','TRANSFER_TOKEN_SALT','JWT_SECRET','ENCRYPTION_KEY','MAGIC_MAIL_ENCRYPTION_KEY','WEBSITE_MAIL_TOKEN','PREVIEW_SECRET','INSIDERS_UNSUBSCRIBE_SECRET'])env[key]=crypto.randomBytes(32).toString('hex');
 const result=spawnSync(process.execPath,[__filename,'--worker'],{env,stdio:'inherit',timeout:180000});
 fs.rmSync(dir,{recursive:true,force:true});process.exit(result.status??1);
}
(async()=>{
 const {compileStrapi,createStrapi}=require('@strapi/strapi');
 const app=createStrapi(await compileStrapi());
 try {
  await app.start();
  const base=`http://127.0.0.1:${app.server.httpServer.address().port}`;
  const get=(route)=>fetch(base+route,{signal:AbortSignal.timeout(10000)});
  const published=await get('/api/kitchen-master-content');assert.equal(published.status,200);
  const text=await published.text();const data=JSON.parse(text);
  assert.ok(data.locations.length>=3);assert.ok(data.menuCategories.length>0);
  const suwanee=data.locations.find(l=>l.slug==='suwanee');
  assert.equal(suwanee.contactEmail,'management@kitchenmasterga.com');
  assert.deepEqual(suwanee.hiringRoles,['Server','Host','Line Cook','Prep Cook','Server Assistant']);
  assert.match(suwanee.privateDiningCapacity,/48 guests/);
  assert.equal(suwanee.formCcEmails,undefined); // routing-only data is not exposed publicly
  assert.equal(data.settings.franchiseEmail,'admin@kitchenmasterga.com');
  const {applyOwnerInformation}=require('../dist/src/updates/applyOwnerInformation');
  const ownerStore=app.store({type:'core',name:'kitchen-master-owner-updates'});
  const ownerKey='owner-info-2026-12-04-v1-suwanee';
  const ownerFlag=await ownerStore.get({key:ownerKey});assert.ok(ownerFlag);
  await applyOwnerInformation(app);assert.deepEqual(await ownerStore.get({key:ownerKey}),ownerFlag);
  await app.documents('api::location.location').update({documentId:suwanee.documentId,data:{heroTitle:'Unpublished owner draft',contactEmail:'draft@example.test'}});
  await ownerStore.delete({key:ownerKey});
  await applyOwnerInformation(app);
  assert.notEqual((await app.documents('api::location.location').findOne({documentId:suwanee.documentId,status:'published'})).heroTitle,'Unpublished owner draft');
  assert.equal((await app.documents('api::location.location').findOne({documentId:suwanee.documentId,status:'draft'})).heroTitle,'Unpublished owner draft');
  assert.ok(await ownerStore.get({key:ownerKey}));
  for(const status of ['draft','published'])assert.equal((await app.documents('api::location.location').findOne({documentId:suwanee.documentId,status})).contactEmail,'management@kitchenmasterga.com');
  // A completed one-time migration must not reset later owner edits.
  await app.documents('api::location.location').update({documentId:suwanee.documentId,data:{contactEmail:'later-owner-edit@example.test'}});
  await applyOwnerInformation(app);
  assert.equal((await app.documents('api::location.location').findOne({documentId:suwanee.documentId,status:'draft'})).contactEmail,'later-owner-edit@example.test');
  // The demo import changes only Midtown's video relation, including published
  // media, without publishing unrelated draft copy or replacing fallback images.
  const {applyMidtownHeroVideo}=require('../dist/src/updates/applyMidtownHeroVideo');
  const demoKey='midtown-hero-video-demo-2026-12-07-v1';
  const midtown=data.locations.find(l=>l.slug==='midtown');
  assert.equal(midtown.heroVideo.mime,'video/mp4');
  assert.ok(midtown.heroImage.url);
  for(const other of data.locations.filter(l=>l.slug!=='midtown'))assert.equal(other.heroVideo,null);
  const videoId=(await ownerStore.get({key:demoKey})).mediaId;
  const uid='api::location.location';
  const readVersion=status=>app.documents(uid).findOne({documentId:midtown.documentId,status,populate:['heroImage','heroVideo']});
  const beforePublished=await readVersion('published');
  await app.documents(uid).update({documentId:midtown.documentId,data:{heroTitle:'Unpublished Midtown copy'}});
  const rows=[await readVersion('draft'),await readVersion('published')];
  for(const row of rows)await app.db.query(uid).update({where:{id:row.id},data:{heroVideo:null}});
  await ownerStore.delete({key:demoKey});
  await applyMidtownHeroVideo(app);
  assert.equal((await readVersion('published')).heroTitle,beforePublished.heroTitle);
  assert.equal((await readVersion('draft')).heroTitle,'Unpublished Midtown copy');
  for(const status of ['draft','published']){
   const row=await readVersion(status);
   assert.equal(row.heroImage.id,beforePublished.heroImage.id);
   assert.equal(row.heroVideo.id,videoId);
  }
  assert.equal(await app.db.query('plugin::upload.file').count({where:{name:'midtown-sushi-fire-demo-2026-12-07.mp4'}}),1);
  // Owner removal after import must survive subsequent starts.
  for(const row of rows)await app.db.query(uid).update({where:{id:row.id},data:{heroVideo:null}});
  await applyMidtownHeroVideo(app);
  for(const status of ['draft','published'])assert.equal((await readVersion(status)).heroVideo,null);
  const encodedBytes=Buffer.byteLength(Buffer.from(text).toString('base64'));
  assert.ok(encodedBytes<1_500_000,`CMS cache entry budget: ${encodedBytes} bytes`);
  assert.equal(data.preview,false);assert.match(published.headers.get('cache-control'),/public/);
  for(const c of data.menuCategories){assert.ok(!c.locations?.some(l=>l.contactEmail));for(const i of c.items)assert.equal(i.allergenNotes,undefined);}
  assert.equal((await get('/api/kitchen-master-content?preview=1')).status,401);
  const preview=await get('/api/kitchen-master-content?preview=1&previewSecret='+process.env.PREVIEW_SECRET);assert.equal(preview.status,200);assert.match(preview.headers.get('cache-control'),/no-store/);assert.equal((await preview.json()).preview,true);
  // Anonymous CRUD/admin/email endpoints must be denied; public aggregate is intentional.
  for(const route of ['/api/menu-items','/api/subscribers','/content-manager/collection-types/api::location.location','/insiders/dashboard'])assert.ok([401,403,404].includes((await get(route)).status),route);
  for(const route of ['email','subscribe','unsubscribe','authorize']){
   const res=await fetch(base+'/api/insiders/website/'+route,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});assert.equal(res.status,403,route);
  }
  const burst=await Promise.all(Array.from({length:14},()=>fetch(base+'/api/insiders/website/authorize',{method:'POST',headers:{'content-type':'application/json','x-website-mail-token':process.env.WEBSITE_MAIL_TOKEN},body:JSON.stringify({key:'a'.repeat(64)})})));
  assert.equal(burst.filter(r=>r.status===200).length,10);assert.equal(burst.filter(r=>r.status===429).length,4);
  const mail=await fetch(base+'/api/insiders/website/email',{method:'POST',headers:{'content-type':'application/json','x-website-mail-token':process.env.WEBSITE_MAIL_TOKEN},body:JSON.stringify({to:'nobody@example.test',subject:'test',html:'test',text:'test'})});assert.equal(mail.status,400);
  assert.equal((await app.db.connection('magic_mail_accounts').where('is_active',true)).length,0);
  assert.equal((await app.db.connection('magic_mail_outbox')).length,0);
  const backup=path.resolve(path.dirname(process.env.DATABASE_FILENAME),'restored.db');
  const Database=require('better-sqlite3');const original=new Database(path.resolve(process.env.DATABASE_FILENAME),{readonly:true});await original.backup(backup);
  const restored=new Database(backup,{readonly:true});assert.equal(restored.pragma('integrity_check',{simple:true}),'ok');
  for(const table of ['locations','menu_categories','menu_items'])assert.equal(restored.prepare(`SELECT count(*) AS n FROM ${table}`).get().n,original.prepare(`SELECT count(*) AS n FROM ${table}`).get().n);
  restored.close();original.close();
  console.log(`PASS: isolated CMS boot, public payload (${Buffer.byteLength(text)} bytes), preview/auth boundaries, disabled outbound mail and SQLite backup/restore integrity. Production backup verification remains separate.`);
 } finally {await app.destroy();}
})().catch(error=>{console.error(error);process.exitCode=1});
