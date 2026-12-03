const assert = require('node:assert/strict');
const fs = require('node:fs');
if (!fs.existsSync('.tmp/launch-review.db')) throw new Error('Prepare an isolated launch-review.db copy with accounts inactive and the outbox empty before running this check.');
const db = new (require('better-sqlite3'))('.tmp/launch-review.db', { readonly: true });
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM magic_mail_accounts WHERE is_active = 1').get().n, 0);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM magic_mail_outbox').get().n, 0);
db.close();
process.env.DATABASE_CLIENT = 'sqlite';
process.env.DATABASE_FILENAME = '.tmp/launch-review.db';
process.env.STRAPI_TELEMETRY_DISABLED = 'true';
process.env.KITCHEN_MASTER_MAIL_ACCOUNT_TRANSFER = '';
(async()=>{
 const {compileStrapi,createStrapi}=require('@strapi/strapi');
 const app=createStrapi(await compileStrapi()); await app.load();
 try {
  const accounts=await app.db.connection('magic_mail_accounts').where('is_active',true);
  assert.equal(accounts.length,0);
  const categories=await app.documents('api::menu-category.menu-category').findMany({status:'published',limit:100,populate:{items:{populate:['allergens']},locations:true}});
  const report={};
  for(const slug of ['suwanee','frisco','southlake']){
   const items=categories.filter(c=>c.locations.some(l=>l.slug===slug)).flatMap(c=>c.items);
   report[slug]={items:items.length,tagged:items.filter(i=>i.allergens.length).length,notes:items.filter(i=>i.allergenNotes).length};
  }
  const state=await app.store({type:'core',name:'kitchen-master-menu-updates'}).get({key:'preliminary-allergens-2026-12-03-v1'});
  assert.ok(state);console.log(JSON.stringify({report,migration:state}));
  const {applyPreliminaryAllergens}=require('../dist/src/updates/applyPreliminaryAllergens');
  await applyPreliminaryAllergens(app);
  assert.deepEqual(await app.store({type:'core',name:'kitchen-master-menu-updates'}).get({key:'preliminary-allergens-2026-12-03-v1'}),state);
  const tar=require('tar');const fs=require('node:fs/promises');
  await fs.mkdir('.tmp/launch-archive-in',{recursive:true});await fs.mkdir('.tmp/launch-archive-out',{recursive:true});
  await fs.writeFile('.tmp/launch-archive-in/check.txt','Kitchen Master');
  await tar.create({cwd:'.tmp/launch-archive-in',file:'.tmp/launch-check.tgz',gzip:true},['check.txt']);
  await tar.extract({cwd:'.tmp/launch-archive-out',file:'.tmp/launch-check.tgz'});
  assert.equal(await fs.readFile('.tmp/launch-archive-out/check.txt','utf8'),'Kitchen Master');
  assert.equal(typeof tar.Parser,'function');
 }finally{await app.destroy();}
})().catch(e=>{console.error(e);process.exitCode=1});
