export function validReviewRating(rating: number): boolean {
  return Number.isInteger(rating) && rating >= 1 && rating <= 5;
}

export function summarizeRatings(reviews: readonly { rating: number }[]) {
  const average = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0;
  const breakdown = [5, 4, 3, 2, 1].map((rating) => {
    const count = reviews.filter((review) => review.rating === rating).length;
    return { rating, count, percent: reviews.length ? (count / reviews.length) * 100 : 0 };
  });
  return { average, breakdown };
}

export function filterReviews<T extends { rating: number }>(reviews: readonly T[], rating: number | "all"): T[] {
  return reviews.filter((review) => rating === "all" || review.rating === rating);
}