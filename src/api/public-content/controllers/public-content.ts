import type { Context } from 'koa';
import { publicContent } from '../../../utils/public-content';
import { timingSafeEqual } from 'node:crypto';

export default {
  async index(ctx: Context) {
    const requestedPreview = ctx.query.preview === '1';
    const supplied = typeof ctx.query.previewSecret === 'string' ? ctx.query.previewSecret : '';
    const expected = process.env.PREVIEW_SECRET || '';
    const validPreview = requestedPreview && Boolean(expected) && Buffer.byteLength(supplied) === Buffer.byteLength(expected) && timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
    if (requestedPreview && !validPreview) { ctx.status = 401; ctx.body = { error: 'Invalid preview secret' }; return; }
    if (validPreview) ctx.set('Cache-Control', 'private, no-store');
    const status = validPreview ? 'draft' : 'published';
    const [locations, settings, menuCategories, pages, homepageSections, campaigns, happenings] = await Promise.all([
      strapi.documents('api::location.location').findMany({
        status,
        sort: ['sortOrder:asc'],
        limit: 100,
        populate: ['heroImage', 'heroVideo', 'gallery'],
      }),
      strapi.documents('api::site-setting.site-setting').findFirst({ status }),
      strapi.documents('api::menu-category.menu-category').findMany({
        status,
        sort: ['sortOrder:asc'],
        limit: 100,
        populate: {
          items: {
            sort: ['sortOrder:asc'],
            populate: { allergens: { fields: ['name', 'slug', 'shortLabel'], sort: ['sortOrder:asc'] }, locations: { fields: ['slug'] }, image: true },
          },
          locations: { fields: ['slug'] },
        },
      } as any),
      strapi.documents('api::site-page.site-page').findMany({
        status,
        sort: ['sortOrder:asc'],
        limit: 100,
        populate: ['location', 'locations', 'heroImage', 'socialImage'],
      }),
      strapi.documents('api::homepage-section.homepage-section').findMany({ status, sort: ['sortOrder:asc'], limit: 100, populate: ['location', 'locations', 'image', 'images'] }),
      strapi.documents('api::campaign.campaign').findMany({ status, sort: ['priority:desc'], limit: 100, populate: ['locations', 'image'] }),
      strapi.documents('api::happening.happening').findMany({ status, sort: ['featured:desc', 'priority:desc', 'sortOrder:asc'], limit: 100, populate: ['locations', 'image'] }),
    ]);

    const payload = publicContent({ locations, settings, menuCategories, pages, homepageSections, campaigns, happenings, preview: validPreview });
    // Compact JSON also avoids framework indentation multiplying cache entry size.
    ctx.type = 'application/json';
    ctx.set('Cache-Control', validPreview ? 'private, no-store' : 'public, max-age=60');
    ctx.body = JSON.stringify(payload);
  },
};
