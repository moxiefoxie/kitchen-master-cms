import type { Core } from '@strapi/strapi';
import update from './suwanee-menu-source-only-2026-12-03.json';

/** Remove the undocumented legacy drinks from Suwanee only. */
export async function pruneSuwaneeMenus(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'kitchen-master-menu-updates' });
  if (await store.get({ key: update.key })) return;
  const categories = strapi.documents('api::menu-category.menu-category');
  const imported = await categories.findFirst({ filters: { slug: 'suwanee-food-appetizers' } });
  if (!imported) return;
  const items = strapi.documents('api::menu-item.menu-item');
  const plans: Array<{ documentId: string; locationId: string }> = [];

  // These are shared legacy categories. Validate the complete reviewed set
  // before changing availability; never unpublish another restaurant's items.
  for (const change of update.categories) {
    const category = await categories.findFirst({
      status: 'published', filters: { slug: change.slug }, populate: ['locations'],
    });
    const locations = category?.locations ?? [];
    const midtown = locations.find((location) => location.slug === 'midtown');
    if (!category || !midtown || locations.some((location) => !['suwanee', 'midtown'].includes(location.slug ?? ''))) {
      throw new Error(`Unexpected restaurant assignments for ${change.slug}`);
    }
    const current = await items.findMany({
      status: 'published', filters: { category: { documentId: category.documentId } }, limit: 1000,
    } as any);
    const names = current.map((item) => item.name).sort();
    if (JSON.stringify(names) !== JSON.stringify([...change.items].sort())) {
      throw new Error(`Unreviewed menu changes in ${change.slug}`);
    }
    plans.push({ documentId: category.documentId, locationId: midtown.documentId });
  }
  for (const plan of plans) {
    await categories.update({ documentId: plan.documentId, data: {
      locations: [plan.locationId], restaurantScope: 'midtown',
    } as any, status: 'published' });
  }
  await store.set({ key: update.key, value: { appliedAt: new Date().toISOString() } });
  strapi.log.info(`Applied ${update.key}: removed six legacy drink categories from Suwanee.`);
}
