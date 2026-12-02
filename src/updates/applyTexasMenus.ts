import type { Core } from '@strapi/strapi';
import menuUpdate from './texas-menus-2026-12-02.json';

type ItemChange = { matchName: string; data: Record<string, any> };
type CategoryChange = { slug: string; data: Record<string, any>; items: ItemChange[]; unpublishItems?: string[] };

/** One-time, non-destructive content update from the owner's supplied menus. */
export async function applyTexasMenus(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'kitchen-master-menu-updates' });
  if (await store.get({ key: menuUpdate.key })) return;
  const categories = strapi.documents('api::menu-category.menu-category');
  const items = strapi.documents('api::menu-item.menu-item');
  const sections = strapi.documents('api::homepage-section.homepage-section');
  const locations = await strapi.documents('api::location.location').findMany({ limit: 100 });
  const changes = menuUpdate.categories as CategoryChange[];
  const plans: Array<{ change: CategoryChange; category: any; location: any; existingItems: any[] }> = [];

  // Resolve and validate the entire update before writing. A fresh CMS without
  // the restaurant-specific import should continue to boot without applying it.
  for (const change of changes) {
    const locationSlug = change.slug.includes('southlake') ? 'southlake' : 'frisco';
    const location = locations.find((entry) => entry.slug === locationSlug);
    const category = await categories.findFirst({ filters: { slug: change.slug }, populate: ['locations'] });
    if (!location || (!category && !change.data.menuType)) {
      strapi.log.warn(`Menu update ${menuUpdate.key} deferred: missing ${change.slug} or its location.`);
      return;
    }
    if (category && (category.restaurantScope !== locationSlug ||
      category.locations?.some((entry) => entry.slug !== locationSlug))) {
      throw new Error(`Refusing to modify a shared menu category: ${change.slug}`);
    }
    const existingItems = category ? await items.findMany({
      filters: { category: { documentId: category.documentId } }, limit: 1000,
    } as any) : [];
    for (const entry of change.items) {
      const existing = existingItems.find((item: any) => item.name === entry.matchName || item.name === entry.data.name);
      if (!existing && !(entry.data.name && entry.data.price)) {
        throw new Error(`Menu item missing: ${change.slug} / ${entry.matchName}`);
      }
    }
    plans.push({ change, category, location, existingItems });
  }

  // Strapi's document service preserves media and allergen relations when
  // these fields are omitted. Unpublishing retains the old drafts for recovery.
  for (const { change, category: previous, location, existingItems } of plans) {
    const category = previous ?? await categories.create({
      data: { ...change.data, slug: change.slug, restaurantScope: location.slug, locations: [location.documentId] } as any,
      status: 'published',
    });
    if (previous && Object.keys(change.data).length) {
      await categories.update({ documentId: category.documentId, data: change.data as any, status: 'published' });
    }
    for (const entry of change.items) {
      const existing = existingItems.find((item: any) => item.name === entry.matchName || item.name === entry.data.name);
      if (existing) {
        await items.update({ documentId: existing.documentId, data: entry.data as any, status: 'published' });
      } else {
        await items.create({ data: {
          ...entry.data, category: category.documentId,
          restaurantScope: location.slug, locations: [location.documentId],
          tags: [], allergensReviewed: false,
        } as any, status: 'published' });
      }
    }
    for (const name of change.unpublishItems ?? []) {
      const existing = existingItems.find((item: any) => item.name === name);
      if (existing) await items.unpublish({ documentId: existing.documentId });
    }
  }
  for (const slug of menuUpdate.unpublishCategories) {
    const category = await categories.findFirst({ filters: { slug } });
    if (category) await categories.unpublish({ documentId: category.documentId });
  }
  for (const section of menuUpdate.sections) {
    const existing = await sections.findFirst({ filters: {
      sectionKey: section.sectionKey, location: { slug: section.location },
    } as any });
    if (!existing) throw new Error(`Missing ${section.location} ${section.sectionKey} section`);
    await sections.update({ documentId: existing.documentId, data: section.data as any, status: 'published' });
  }
  await store.set({ key: menuUpdate.key, value: { appliedAt: new Date().toISOString() } });
  strapi.log.info(`Applied ${menuUpdate.key}: ${plans.length} menu categories.`);
}
