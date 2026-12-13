export function getListingTitle(listing) {
  const title = listing.title?.trim();
  if (title) return title;

  const description = listing.description?.trim();
  const descriptionTitle = description?.split(/[.!?\n]/, 1)[0].slice(0, 80);
  if (descriptionTitle) return descriptionTitle;

  return `${listing.cooperative?.name || 'Baringo'} Honey`;
}
