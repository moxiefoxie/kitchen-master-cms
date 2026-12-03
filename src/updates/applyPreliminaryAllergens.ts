import type { Core } from '@strapi/strapi';
import update from './preliminary-allergens-2026-12-03.json';
import corrections from './allergen-corrections-2026-12-03.json';

type Batch = { key: string; items: (typeof update.items[number] & { previousAllergens?: string[]; previousNotes?: string })[] };

/** One-time starter estimates. Owner edits and verification always win. */
export async function applyPreliminaryAllergens(strapi: Core.Strapi) {
  await applyBatch(strapi, update);
  await applyBatch(strapi, corrections);
}

async function applyBatch(strapi: Core.Strapi, update: Batch) {
  const store = strapi.store({ type: 'core', name: 'kitchen-master-menu-updates' });
  if (await store.get({ key: update.key })) return;
  const items = strapi.documents('api::menu-item.menu-item');
  const allergens = await strapi.documents('api::allergen.allergen').findMany({ status: 'published', limit: 100 });
  const ids = new Map(allergens.map(a => [a.slug, a.documentId]));
  let applied = 0;
  const skipped: string[] = [];
  for (const estimate of update.items) {
    const current = (await items.findOne({ documentId: estimate.documentId, status: 'published', populate: ['allergens', 'image', 'locations', 'category'] }) ?? await items.findFirst({ status: 'published', filters: { name: estimate.name, category: { slug: estimate.categorySlug } }, populate: ['allergens', 'image', 'locations', 'category'] } as any)) as any;
    const draft = current && await items.findOne({ documentId: current.documentId, status: 'draft', populate: ['allergens', 'image', 'locations', 'category'] }) as any;
    // Do not publish unrelated draft edits or overwrite owner verification.
    if (!current || current.allergensReviewed || draft?.allergensReviewed || (estimate.previousNotes !== undefined
        ? current.allergenNotes !== estimate.previousNotes || (draft && draft.allergenNotes !== estimate.previousNotes) || JSON.stringify((current.allergens || []).map((a: any) => a.slug).sort()) !== JSON.stringify([...estimate.previousAllergens!].sort())
        : current.allergenNotes || draft?.allergenNotes) ||
      current.name !== estimate.name || current.price !== estimate.price || (current.description || '') !== estimate.description ||
      (draft && ['name','price','description','tags','restaurantScope','sortOrder'].some(key => JSON.stringify(draft[key]) !== JSON.stringify(current[key]))) ||
      (draft && (draft.image?.documentId !== current.image?.documentId || draft.category?.documentId !== current.category?.documentId)) ||
      (draft && JSON.stringify((draft.locations || []).map((l: any) => l.documentId).sort()) !== JSON.stringify((current.locations || []).map((l: any) => l.documentId).sort())) ||
      (draft && JSON.stringify((draft.allergens || []).map((a: any) => a.documentId).sort()) !== JSON.stringify((current.allergens || []).map((a: any) => a.documentId).sort()))) {
      skipped.push(estimate.documentId); continue;
    }
    const slugs = [...new Set([...estimate.allergens, ...(estimate.previousNotes === undefined ? (current.allergens || []).map((a: any) => a.slug) : [])])] as string[];
    if (slugs.some(slug => !ids.has(slug))) throw new Error(`Missing allergen definition for ${estimate.name}`);
    await items.update({ documentId: current.documentId, status: 'published', data: {
      allergens: slugs.map(slug => ids.get(slug)), allergensReviewed: false, allergenNotes: estimate.notes,
    } as any });
    applied++;
  }
  await store.set({ key: update.key, value: { appliedAt: new Date().toISOString(), applied, skipped } });
  strapi.log.info(`Preliminary allergens: ${applied} updated, ${skipped.length} preserved for owner review.`);
}
