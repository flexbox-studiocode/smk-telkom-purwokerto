import express from 'express';
import { z } from 'zod';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { requireNexaPermission, NEXA_PERMISSIONS } from '../middleware/nexaPermission.js';
import { asyncHandler, badRequest } from '../utils/http.js';
import { listConversations, getConversation, deleteConversation } from '../services/nexa/conversationService.js';
import { getAnalyticsSummary, getDailySeries, getTopicDistribution, getProviderBreakdown } from '../services/nexa/analyticsService.js';
import { listProviderLogs, getProviderLogSummary } from '../services/nexa/aiLogService.js';

export const nexaAdminRouter = express.Router();
nexaAdminRouter.use(requireAuth, requireAdmin);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal(''));
const range = z.object({ startDate: date, endDate: date });
const valid = (q) => !q.startDate || !q.endDate || q.startDate <= q.endDate;

nexaAdminRouter.get('/conversations', requireNexaPermission(NEXA_PERMISSIONS.CONVERSATIONS_READ), asyncHandler(async (req, res) => {
  const q = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), search: z.string().max(100).default(''), organization: z.string().max(100).default(''), startDate: date, endDate: date, provider: z.string().max(40).default(''), model: z.string().max(180).default(''), status: z.string().max(30).default(''), sort: z.enum(['newest', 'oldest']).default('newest') }).parse(req.query);
  if (!valid(q)) throw badRequest('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'invalid_date_range');
  res.json(await listConversations(q));
}));

nexaAdminRouter.get('/conversations/:id', requireNexaPermission(NEXA_PERMISSIONS.CONVERSATIONS_READ), asyncHandler(async (req, res) => {
  const data = await getConversation(req.params.id);
  if (!data) throw badRequest('Percakapan tidak ditemukan.', 'not_found');
  res.json({ data });
}));

nexaAdminRouter.delete('/conversations/:id', requireNexaPermission(NEXA_PERMISSIONS.CONVERSATIONS_DELETE), asyncHandler(async (req, res) => {
  const data = await deleteConversation({ id: req.params.id, actorUserId: req.user.id });
  if (!data) throw badRequest('Percakapan tidak ditemukan.', 'not_found');
  res.json({ data });
}));

nexaAdminRouter.get('/analytics', requireNexaPermission(NEXA_PERMISSIONS.ANALYTICS_READ), asyncHandler(async (req, res) => {
  const q = range.parse(req.query);
  if (!valid(q)) throw badRequest('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'invalid_date_range');
  const [summary, series, topics, providers] = await Promise.all([getAnalyticsSummary(q), getDailySeries(q), getTopicDistribution(q), getProviderBreakdown(q)]);
  res.json({ data: { summary, series, topics, providers } });
}));

nexaAdminRouter.get('/logs', requireNexaPermission(NEXA_PERMISSIONS.LOGS_READ), asyncHandler(async (req, res) => {
  const q = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), feature: z.string().max(30).default(''), operation: z.string().max(40).default(''), provider: z.string().max(40).default(''), status: z.string().max(20).default(''), startDate: date, endDate: date, sort: z.enum(['newest', 'oldest']).default('newest') }).parse(req.query);
  res.json(await listProviderLogs(q));
}));

nexaAdminRouter.get('/logs/summary', requireNexaPermission(NEXA_PERMISSIONS.LOGS_READ), asyncHandler(async (req, res) => {
  res.json({ data: await getProviderLogSummary(range.parse(req.query)) });
}));
