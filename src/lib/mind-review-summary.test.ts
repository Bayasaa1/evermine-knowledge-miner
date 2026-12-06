import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
import { filterReviews, summarizeRatings, validReviewRating } from "./mind-review-summary";

describe("Mind reviews", () => {
  test("requires an integer rating from 1 through 5", () => {
    for (const rating of [1, 2, 3, 4, 5]) assert.equal(validReviewRating(rating), true);
    for (const rating of [0, 6, 2.5, NaN]) assert.equal(validReviewRating(rating), false);
  });
  test("computes loaded review average and 5-to-1 percentage breakdown", () => {
    const summary = summarizeRatings([{ rating: 5 }, { rating: 5 }, { rating: 4 }, { rating: 2 }]);
    assert.equal(summary.average, 4);
    assert.deepEqual(summary.breakdown, [
      { rating: 5, count: 2, percent: 50 }, { rating: 4, count: 1, percent: 25 },
      { rating: 3, count: 0, percent: 0 }, { rating: 2, count: 1, percent: 25 },
      { rating: 1, count: 0, percent: 0 },
    ]);
    assert.equal(summarizeRatings([]).breakdown.every((row) => row.percent === 0), true);
  });
  test("All retains every review and star filters select only that rating", () => {
    const reviews = [{ rating: 5 }, { rating: 4 }, { rating: 1 }];
    assert.deepEqual(filterReviews(reviews, "all"), reviews);
    assert.deepEqual(filterReviews(reviews, 4), [{ rating: 4 }]);
    assert.deepEqual(filterReviews(reviews, 3), []);
  });
});