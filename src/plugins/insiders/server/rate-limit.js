'use strict';
// Shared SQL counters cover every website/CMS instance. No raw IP or form data.
async function consumeRateLimit(connection, table, key, now = new Date()) {
  return connection.transaction(async trx => {
    await trx(table).where('expires_at', '<=', now.toISOString()).delete();
    await trx(table).insert({ bucket_key:key, hits:1, expires_at:new Date(now.getTime()+600000).toISOString() })
      .onConflict('bucket_key').merge({ hits:trx.raw('CASE WHEN ?? < 11 THEN ?? + 1 ELSE 11 END', [`${table}.hits`,`${table}.hits`]) });
    const row=await trx(table).where('bucket_key',key).first('hits');
    return Number(row.hits)<=10;
  });
}
module.exports={consumeRateLimit};
