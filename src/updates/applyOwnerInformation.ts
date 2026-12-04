import type { Core } from '@strapi/strapi';
import { ownerInformation } from './ownerInformation';

export async function applyOwnerInformation(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'kitchen-master-owner-updates' });
  const updates = [
    ...Object.entries(ownerInformation).map(([slug, data]) => ({ uid: 'api::location.location', key: slug, filters: { slug }, data })),
    { uid: 'api::site-setting.site-setting', key: 'franchise', filters: {}, data: { franchiseEmail: 'admin@kitchenmasterga.com' } },
  ];
  for (const update of updates) {
    const key = `owner-info-2026-12-04-v1-${update.key}`;
    if (await store.get({ key })) continue;
    const documents = strapi.documents(update.uid as any);
    const published = await documents.findFirst({ filters: update.filters, status: 'published' } as any) as any;
    if (!published) continue;
    const draft = await documents.findOne({ documentId: published.documentId, status: 'draft' } as any) as any;
    // Document Service update(status: published) publishes the entire draft. These
    // approved scalar/JSON fields must change without publishing unrelated edits.
    // Resolve both versions through Document Service, then patch their exact row
    // IDs atomically. Never touch relations, publication state or other content.
    await strapi.db.transaction(async () => {
      const ids = [...new Set([published.id, draft?.id].filter(Boolean))];
      const result = await strapi.db.query(update.uid as any).updateMany({
        where: { id: { $in: ids } },
        data: { ...update.data, updatedAt: new Date() },
      });
      if (result.count !== ids.length) throw new Error(`Owner details: incomplete update for ${update.key}`);
      await store.set({ key, value: { appliedAt: new Date().toISOString() } });
    });
    strapi.log.info(`Owner details: published ${update.key}.`);
  }
}
