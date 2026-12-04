import type { Core } from '@strapi/strapi';
import { ownerInformation } from './ownerInformation';

// Compare all populated content, ignoring database identity and publication metadata.
const metadata = new Set(['id', 'documentId', 'createdAt', 'updatedAt', 'publishedAt', 'createdBy', 'updatedBy']);
function content(value: any): any {
  if (Array.isArray(value)) return value.map(content);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).filter(key => !metadata.has(key)).sort().map(key => [key, content(value[key])]));
  return value;
}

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
    const published = await documents.findFirst({ filters: update.filters, status: 'published', populate: '*' } as any) as any;
    if (!published) continue;
    const draft = await documents.findOne({ documentId: published.documentId, status: 'draft', populate: '*' } as any) as any;
    const unrelated = (row: any) => content(Object.fromEntries(Object.entries(row).filter(([key]) => !(key in update.data))));
    if (draft && JSON.stringify(unrelated(draft)) !== JSON.stringify(unrelated(published))) {
      strapi.log.warn(`Owner details: ${update.key} has unrelated draft edits; preserved for manual review.`);
      continue;
    }
    await documents.update({ documentId: published.documentId, status: 'published', data: update.data } as any);
    await store.set({ key, value: { appliedAt: new Date().toISOString() } });
    strapi.log.info(`Owner details: published ${update.key}.`);
  }
}
