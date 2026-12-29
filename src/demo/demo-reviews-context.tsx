import { createContext, useContext } from "react";
import type { ReviewComment, ReviewSummary } from "../lib/reviews";
import type { DemoReview } from "./demo-data";

export type DemoReviewsContextValue = {
  reviews: DemoReview[];
  getSummaries: (ids: string[]) => ReviewSummary[];
  getComments: (producerId: string) => ReviewComment[];
  getOwnReview: (
    orderId: string,
  ) => { rating: number; comment: string } | null;
  submitReview: (orderId: string, rating: number, comment: string) => void;
};

export const DemoReviewsContext = createContext<DemoReviewsContextValue | null>(
  null,
);

export function useDemoReviews(): DemoReviewsContextValue | null {
  return useContext(DemoReviewsContext);
}

export const DemoOrderRepliesContext = createContext<Record<
  string,
  string
> | null>(null);

export function useDemoOrderReplies(): Record<string, string> | null {
  return useContext(DemoOrderRepliesContext);
}
