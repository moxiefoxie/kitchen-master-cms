import type { Core } from '@strapi/strapi';
import { statSync } from 'node:fs';
import { resolve } from 'node:path';

// Owner-requested demo import. The marker makes later editor changes permanent.
export async function applyMidtownHeroVideo(strapi: Core.Strapi) {
  const store = strapi.store({ type: 'core', name: 'kitchen-master-owner-updates' });
  const key = 'midtown-hero-video-demo-2026-12-07-v1';
  if (await store.get({ key })) return;
  const uid = 'api::location.location';
  const documents = strapi.documents(uid);
  const published = await documents.findFirst({ filters: { slug: 'midtown' }, status: 'published', populate: ['heroVideo'] });
  if (!published) return;
  const draft = await documents.findOne({ documentId: published.documentId, status: 'draft', populate: ['heroVideo'] });
  if (published.heroVideo || draft?.heroVideo) {
    await store.set({ key, value: { skipped: 'Existing editor video preserved', appliedAt: new Date().toISOString() } });
    return;
  }

  const fileName = 'midtown-sushi-fire-demo-2026-12-07.mp4';
  let media = await strapi.db.query('plugin::upload.file').findOne({ where: { name: fileName } });
  if (!media) {
    const filepath = resolve(process.cwd(), 'public/demo/midtown-sushi-fire-demo.mp4');
    const uploaded = await strapi.plugin('upload').service('upload').upload({
      data: { fileInfo: {
        name: fileName,
        alternativeText: 'Demo stock footage of a flame passing over sushi rolls',
        caption: 'Midtown demo only. Ivan S / Pexels: https://www.pexels.com/video/burning-sushi-using-blow-torch-8901902/ — Pexels License: https://www.pexels.com/license/ . Trimmed to 10 seconds, resized to 1280×720, audio removed.',
      } },
      files: { filepath, originalFilename: fileName, mimetype: 'video/mp4', size: statSync(filepath).size },
    });
    media = uploaded[0];
  }
  if (!media?.id) throw new Error('Midtown demo upload did not return a media ID');

  await strapi.db.transaction(async () => {
    // Patch only this media relation on the exact draft/published rows. Publishing
    // through Document Service would also publish unrelated, unfinished edits.
    for (const id of new Set([published.id, draft?.id].filter(Boolean))) {
      const updated = await strapi.db.query(uid).update({ where: { id }, data: { heroVideo: media.id, updatedAt: new Date() } });
      if (!updated) throw new Error('Midtown demo relation update failed');
    }
    await store.set({ key, value: { mediaId: media.id, appliedAt: new Date().toISOString() } });
  });
  strapi.log.info('Midtown demo hero video imported; fallback image and other content preserved.');
}
