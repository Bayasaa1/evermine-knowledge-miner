import { describe, expect, test } from "bun:test";
import { filterReviews, summarizeRatings, validReviewRating } from "./mind-review-summary";

describe("Mind reviews", () => {
  test("requires an integer rating from 1 through 5", () => {
    for (const rating of [1, 2, 3, 4, 5]) expect(validReviewRating(rating)).toBe(true);
    for (const rating of [0, 6, 2.5, NaN]) expect(validReviewRating(rating)).toBe(false);
  });
  test("computes loaded review average and 5-to-1 percentage breakdown", () => {
    const summary = summarizeRatings([{ rating: 5 }, { rating: 5 }, { rating: 4 }, { rating: 2 }]);
    expect(summary.average).toBe(4);
    expect(summary.breakdown).toEqual([
      { rating: 5, count: 2, percent: 50 }, { rating: 4, count: 1, percent: 25 },
      { rating: 3, count: 0, percent: 0 }, { rating: 2, count: 1, percent: 25 },
      { rating: 1, count: 0, percent: 0 },
    ]);
    expect(summarizeRatings([]).breakdown.every((row) => row.percent === 0)).toBe(true);
  });
  test("All retains every review and star filters select only that rating", () => {
    const reviews = [{ rating: 5 }, { rating: 4 }, { rating: 1 }];
    expect(filterReviews(reviews, "all")).toEqual(reviews);
    expect(filterReviews(reviews, 4)).toEqual([{ rating: 4 }]);
    expect(filterReviews(reviews, 3)).toEqual([]);
  });
});