import { Request, Response } from "express";
import { ApiError, sendSuccess } from "../lib/api";
import { recommendBooks, RecommendationBook } from "../services/book-recommendation";
import { getPersonalizedBookRecommendations, getPopularSearchKeywords } from "../services/book-behavior";
import { loanQueries } from "../db/queries";
import { pool } from "../db/pool";
import { RowDataPacket } from "../db/types";

export const recommendForUser = async (req: Request, res: Response) => {
  const body = req.body ?? {};
  const topK = body.top_k ?? 5;
  if (!Number.isInteger(topK) || topK < 1 || topK > 20) throw new ApiError(400, 4001, "top_k는 1에서 20 사이여야 합니다.");
  if (body.books !== undefined && !Array.isArray(body.books)) throw new ApiError(400, 4001, "books 배열이 필요합니다.");
  if (body.user_id !== undefined && typeof body.user_id !== "string" && typeof body.user_id !== "number") throw new ApiError(400, 4001, "user_id 형식이 올바르지 않습니다.");
  if ((body.books ?? []).some((book: unknown) => !book || typeof book !== "object" || Array.isArray(book))) {
    throw new ApiError(400, 4001, "books 안의 책 데이터 형식이 올바르지 않습니다.");
  }
  const query = loanQueries.listBooksForRecommendation(req.userId!);
  const [loanBooks] = await pool.query<RowDataPacket[]>(query.sql, query.values);
  const books = [...loanBooks.map((book) => ({ title: book.title, author: book.author, publisher: book.publisher })), ...((body.books ?? []) as RecommendationBook[])];
  const result = recommendBooks(books, topK);
  sendSuccess(res, 200, "AI 도서 추천 조회 성공", { user_id: req.userId, ...result });
};

export const getUserBehaviorRecommendations = async (req: Request, res: Response) => {
  const topK = req.query.top_k === undefined ? 10 : Number(req.query.top_k);
  if (!Number.isInteger(topK) || topK < 1 || topK > 20) {
    throw new ApiError(400, 4001, "top_k must be between 1 and 20.");
  }
  const result = await getPersonalizedBookRecommendations(req.userId!, topK);
  sendSuccess(res, 200, "개인화 도서 추천 조회 성공", result);
};

export const getPopularKeywords = async (req: Request, res: Response) => {
  const limit = req.query.limit === undefined ? 10 : Number(req.query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
    throw new ApiError(400, 4001, "limit must be between 1 and 20.");
  }
  const items = await getPopularSearchKeywords(limit);
  sendSuccess(res, 200, "인기 검색어 조회 성공", { items, periodDays: 7 });
};
