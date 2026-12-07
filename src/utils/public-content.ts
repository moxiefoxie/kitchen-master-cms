// Explicit public payload: adding an internal CMS field must not expose it by default.
type Row = Record<string, any>;
const pick = (value: Row | null | undefined, fields: string[]) => value ? Object.fromEntries(fields.filter(key => value[key] !== undefined).map(key => [key, value[key]])) : null;
const list = (value: unknown): Row[] => Array.isArray(value) ? value : [];
const fields = (value: string) => value.split(' ');
const media = (value: Row | null) => {
  const result = pick(value, fields('url alternativeText width height mime'));
  if (result && value?.formats) result.formats = Object.fromEntries(Object.entries(value.formats).map(([key, format]) => [key, pick(format as Row, fields('url width height mime'))]));
  return result;
};
const scope = (row: Row) => ({
  ...pick(row, fields('id documentId restaurantScope')),
  ...(row.location !== undefined ? { location: pick(row.location, ['slug']) } : {}),
  ...(row.locations !== undefined ? { locations: list(row.locations).map(location => pick(location, ['slug'])) } : {}),
});
const images = (row: Row) => Object.fromEntries(['image','heroImage','socialImage'].filter(key => row[key] !== undefined).map(key => [key, media(row[key])]));
export function publicContent(input: Row) {
  return {
    locations: list(input.locations).map(row => ({ ...pick(row, fields('id documentId name slug state address city phone contactEmail privateDiningEmail hiringEmail hiringRoles privateDiningCapacity legalEntity privacyEmail websiteUrl latitude longitude locationStatus comingSoonLabel comingSoonTitle comingSoonAccent comingSoonDescription hours orderUrl reservationUrl instagramUrl facebookUrl googleReviewsUrl googleRating googleReviewCount reviews sortOrder heroEyebrow heroTitle heroAccent heroDescription seoTitle seoDescription seoKeywords')), heroImage: media(row.heroImage), heroVideo: media(row.heroVideo), gallery: list(row.gallery).map(media) })),
    settings: pick(input.settings, fields('heroEyebrow heroTitle heroAccent heroDescription contactEmail franchiseEmail instagramUrl facebookUrl defaultReservationUrl')),
    menuCategories: list(input.menuCategories).map(row => ({ ...scope(row), ...pick(row, fields('name slug menuType note sortOrder')), items: list(row.items).map(item => ({ ...scope(item), ...pick(item, fields('name price description tags allergensReviewed sortOrder')), allergens: list(item.allergens).map(a => pick(a, fields('name slug shortLabel'))), image: media(item.image) })) })),
    pages: list(input.pages).map(row => ({ ...scope(row), ...pick(row, fields('title slug pageType heroEyebrow heroTitle heroAccent heroDescription sections seoTitle seoDescription seoKeywords canonicalUrl noIndex structuredData sortOrder formConfig')), ...images(row) })),
    homepageSections: list(input.homepageSections).map(row => ({ ...scope(row), ...pick(row, fields('name sectionKey eyebrow title accent body caption items linkLabel linkUrl sortOrder')), ...images(row), images: list(row.images).map(media) })),
    campaigns: list(input.campaigns).map(row => ({ ...scope(row), ...pick(row, fields('name campaignType enabled startsAt endsAt priority eyebrow title accent body buttonLabel buttonUrl finePrint dismissalKey delayMs')), ...images(row) })),
    happenings: list(input.happenings).map(row => ({ ...scope(row), ...pick(row, fields('title slug happeningType eyebrow summary details startsAt endsAt schedule buttonLabel buttonUrl enabled featured priority sortOrder showInBanner dismissalKey')), ...images(row) })),
    preview: input.preview === true,
  };
}
