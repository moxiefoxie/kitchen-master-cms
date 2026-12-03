import type { Context } from 'koa';

export default {
  async index(ctx: Context) {
    const requestedPreview = ctx.query.preview === '1';
    const validPreview = requestedPreview && Boolean(process.env.PREVIEW_SECRET) && ctx.query.previewSecret === process.env.PREVIEW_SECRET;
    if (requestedPreview && !validPreview) { ctx.status = 401; ctx.body = { error: 'Invalid preview secret' }; return; }
    if (validPreview) ctx.set('Cache-Control', 'private, no-store');
    const status = validPreview ? 'draft' : 'published';
    const [locations, settings, menuCategories, pages, homepageSections, campaigns, happenings] = await Promise.all([
      strapi.documents('api::location.location').findMany({
        status,
        sort: ['sortOrder:asc'],
        limit: 100,
        populate: ['heroImage', 'gallery'],
      }),
      strapi.documents('api::site-setting.site-setting').findFirst({ status }),
      strapi.documents('api::menu-category.menu-category').findMany({
        status,
        sort: ['sortOrder:asc'],
        limit: 100,
        populate: {
          items: {
            sort: ['sortOrder:asc'],
            populate: { allergens: { sort: ['sortOrder:asc'] }, locations: true, image: true },
          },
          locations: true,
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

    // Review rationale is internal CMS content, not public menu copy.
    const publicMenus = menuCategories.map((category: any) => ({ ...category, items: (category.items || []).map((item: any) => {
      const { allergenNotes, ...publicItem } = item;
      return publicItem;
    }) }));
    ctx.body = { locations, settings, menuCategories: publicMenus, pages, homepageSections, campaigns, happenings, preview: validPreview };
  },
};
