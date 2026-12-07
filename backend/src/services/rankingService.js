export function rankProducts(products, { sortBy = 'smart_score', onlyOfficial = false } = {}) {
  let list = [...products];

  if (onlyOfficial) {
    list = list.filter((p) => p.isOfficialStore);
  }

  if (list.length === 0) return [];

  if (sortBy === 'price_asc') {
    return list.sort((a, b) => a.priceRub - b.priceRub);
  }
  if (sortBy === 'rating_desc') {
    return list.sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount);
  }
  if (sortBy === 'reviews_desc') {
    return list.sort((a, b) => b.reviewsCount - a.reviewsCount);
  }
  if (sortBy === 'newest') {
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  const maxPrice = Math.max(...list.map((p) => p.priceRub), 1);

  return list
    .map((item) => {
      const priceScore = 1 - item.priceRub / (maxPrice * 1.1);
      const ratingScore = (item.rating || 0) / 5;
      const reviewsScore = Math.min(Math.log10((item.reviewsCount || 0) + 1) / 4, 1);
      const sellerBonus = item.isOfficialStore ? 0.15 : 0;

      const score = priceScore * 0.35 + ratingScore * 0.3 + reviewsScore * 0.2 + sellerBonus;
      return { ...item, _score: score };
    })
    .sort((a, b) => b._score - a._score);
}
