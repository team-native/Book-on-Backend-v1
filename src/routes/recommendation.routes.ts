import { Router } from "express";
import { getPopularKeywords, getUserBehaviorRecommendations, recommendForUser } from "../controllers/recommendation.controller";
import { asyncHandler } from "../lib/api";
import { requireAuth } from "../middleware/auth";

export const recommendationRouter = Router();
recommendationRouter.post("/user", requireAuth, asyncHandler(recommendForUser));
recommendationRouter.get("/user", requireAuth, asyncHandler(getUserBehaviorRecommendations));
recommendationRouter.get("/popular-keywords", asyncHandler(getPopularKeywords));
