import type { Core } from '@strapi/strapi';
import update from './texas-menu-source-only-2026-12-03.json';

/** Remove only the entries reviewed against the owner's supplied pages. */
export async function pruneTexasMenus(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'kitchen-master-menu-updates' });
  if (await store.get({ key: update.key })) return;
  // Wait for the preceding import; never apply this plan to the starter seed.
  if (!(await store.get({ key: 'texas-menu-documents-2026-12-02-v1' }))) return;

  const categories = strapi.documents('api::menu-category.menu-category');
  const items = strapi.documents('api::menu-item.menu-item');
  const sections = strapi.documents('api::homepage-section.homepage-section');
  const plans: Array<{ category: any; items: any[]; unpublishCategory: boolean }> = [];
  const assertFrisco = (entry: any) => {
    if (entry.restaurantScope !== 'frisco' || entry.locations?.length !== 1 || entry.locations[0].slug !== 'frisco') {
      throw new Error(`Refusing to unpublish a shared or incorrectly scoped entry: ${entry.name}`);
    }
  };

  // Resolve every target before writing, including retained drafts on a retry.
  for (const change of update.categories) {
    const category = await categories.findFirst({ filters: { slug: change.slug }, populate: ['locations'] });
    if (!category) throw new Error(`Missing category for ${update.key}: ${change.slug}`);
    assertFrisco(category);
    const existing = await items.findMany({
      filters: { category: { documentId: category.documentId } }, populate: ['locations'], limit: 1000,
    } as any);
    const targets = change.items.map((name) => {
      const matches = existing.filter((item: any) => item.name === name);
      if (matches.length !== 1) throw new Error(`Ambiguous or missing menu item: ${change.slug} / ${name}`);
      assertFrisco(matches[0]);
      return matches[0];
    });
    // Do not conceal newly added published entries that were not reviewed.
    if (change.unpublishCategory) {
      const published = await items.findMany({
        status: 'published', filters: { category: { documentId: category.documentId } }, limit: 1000,
      } as any);
      if (published.some((item: any) => !targets.some((target) => target.documentId === item.documentId))) {
        throw new Error(`Unreviewed published items in ${change.slug}`);
      }
    }
    plans.push({ category, items: targets, unpublishCategory: change.unpublishCategory });
  }
  const happyHour = await sections.findFirst({ filters: {
    sectionKey: 'happy-hour', location: { slug: 'frisco' },
  } as any });
  if (!happyHour || happyHour.restaurantScope !== 'frisco') throw new Error('Missing Frisco happy-hour section');

  for (const plan of plans) {
    for (const item of plan.items) await items.unpublish({ documentId: item.documentId });
    if (plan.unpublishCategory) await categories.unpublish({ documentId: plan.category.documentId });
  }
  await sections.update({ documentId: happyHour.documentId, data: {
    body: 'Please contact our Frisco restaurant for current happy hour availability.',
    items: ['Must be 21+ for alcoholic beverages'],
  } as any, status: 'published' });
  await store.set({ key: update.key, value: { appliedAt: new Date().toISOString() } });
  strapi.log.info(`Applied ${update.key}: unpublished ${plans.reduce((count, plan) => count + plan.items.length, 0)} items.`);
}
