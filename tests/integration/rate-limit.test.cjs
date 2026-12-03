const test=require('node:test');const assert=require('node:assert/strict');
const knex=require('knex');const {consumeRateLimit}=require('../../src/plugins/insiders/server/rate-limit');
test('shared SQL limiter handles concurrent callers, isolates keys, and expires identifiers',async()=>{
 const db=knex({client:'better-sqlite3',connection:{filename:':memory:'},useNullAsDefault:true});
 try{
  await db.schema.createTable('buckets',t=>{t.string('bucket_key').unique();t.integer('hits');t.string('expires_at');});
  const now=new Date('2026-12-03T12:00:00Z');
  const results=await Promise.all(Array.from({length:20},()=>consumeRateLimit(db,'buckets','first',now)));
  assert.equal(results.filter(Boolean).length,10);assert.equal(await consumeRateLimit(db,'buckets','second',now),true);
  assert.equal(await consumeRateLimit(db,'buckets','first',new Date(now.getTime()+600001)),true);
  assert.equal((await db('buckets')).length,1);
 } finally{await db.destroy();}
});
