import express from 'express';
import { z } from 'zod';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { requireNexaPermission, NEXA_PERMISSIONS } from '../middleware/nexaPermission.js';
import { asyncHandler, HttpError, notFound } from '../utils/http.js';
import { listConversations, getConversation, deleteConversation } from '../services/nexa/conversationService.js';
import { getAnalyticsSummary, getDailySeries, getTopicDistribution, getProviderBreakdown } from '../services/nexa/analyticsService.js';
import { listProviderLogs, getProviderLogSummary, deleteProviderLogs, deleteAllProviderLogs } from '../services/nexa/aiLogService.js';
import { recordNexaAudit } from '../services/nexa/auditService.js';

export const nexaAdminRouter = express.Router();
nexaAdminRouter.use(requireAuth, requireAdmin);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal(''));
const range = z.object({ startDate: date, endDate: date });
const valid = (q) => !q.startDate || !q.endDate || q.startDate <= q.endDate;

nexaAdminRouter.get('/conversations', requireNexaPermission(NEXA_PERMISSIONS.CONVERSATIONS_READ), asyncHandler(async (req, res) => {
  const q = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), search: z.string().max(100).default(''), organization: z.string().max(100).default(''), startDate: date, endDate: date, provider: z.string().max(40).default(''), model: z.string().max(180).default(''), status: z.string().max(30).default(''), sort: z.enum(['newest', 'oldest']).default('newest') }).parse(req.query);
  if (!valid(q)) throw new HttpError(400, 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'invalid_date_range');
  res.json(await listConversations(q));
}));

nexaAdminRouter.get('/conversations/:id', requireNexaPermission(NEXA_PERMISSIONS.CONVERSATIONS_READ), asyncHandler(async (req, res) => {
  const data = await getConversation(req.params.id);
  if (!data) throw notFound('Percakapan tidak ditemukan.');
  res.json({ data });
}));

nexaAdminRouter.delete('/conversations/:id', requireNexaPermission(NEXA_PERMISSIONS.CONVERSATIONS_DELETE), asyncHandler(async (req, res) => {
  const data = await deleteConversation({ id: req.params.id, actorUserId: req.user.id });
  if (!data) throw notFound('Percakapan tidak ditemukan.');
  res.json({ data });
}));

nexaAdminRouter.get('/analytics', requireNexaPermission(NEXA_PERMISSIONS.ANALYTICS_READ), asyncHandler(async (req, res) => {
  const q = range.parse(req.query);
  if (!valid(q)) throw new HttpError(400, 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'invalid_date_range');
  const [summary, series, topics, providers] = await Promise.all([getAnalyticsSummary(q), getDailySeries(q), getTopicDistribution(q), getProviderBreakdown(q)]);
  res.json({ data: { summary, series, topics, providers } });
}));

nexaAdminRouter.get('/logs', requireNexaPermission(NEXA_PERMISSIONS.LOGS_READ), asyncHandler(async (req, res) => {
  const q = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), feature: z.string().max(30).default(''), operation: z.string().max(40).default(''), provider: z.string().max(40).default(''), status: z.string().max(20).default(''), errorCategory: z.string().max(60).default(''), startDate: date, endDate: date, sort: z.enum(['newest', 'oldest']).default('newest') }).parse(req.query);
  res.json(await listProviderLogs(q));
}));

nexaAdminRouter.get('/logs/summary', requireNexaPermission(NEXA_PERMISSIONS.LOGS_READ), asyncHandler(async (req, res) => {
  res.json({ data: await getProviderLogSummary(range.parse(req.query)) });
}));

nexaAdminRouter.post('/logs/bulk-delete', requireNexaPermission(NEXA_PERMISSIONS.LOGS_DELETE), asyncHandler(async (req, res) => {
  const body = z.object({ ids: z.array(z.string().uuid()).min(1).max(1000) }).parse(req.body);
  const result = await deleteProviderLogs(body);
  await recordNexaAudit({ actorUserId: req.user.id, action: 'provider-log.delete', targetType: 'provider-log', detail: { requested: body.ids.length, deletedCount: result.count } }).catch(() => {});
  res.json({ data: { deletedCount: result.count } });
}));

nexaAdminRouter.post('/logs/delete-all', requireNexaPermission(NEXA_PERMISSIONS.LOGS_DELETE), asyncHandler(async (req, res) => {
  z.object({ confirmation: z.literal(true) }).parse(req.body);
  const result = await deleteAllProviderLogs();
  await recordNexaAudit({ actorUserId: req.user.id, action: 'provider-log.bulk-delete', targetType: 'provider-log', detail: { deletedCount: result.count } }).catch(() => {});
  res.json({ data: { deletedCount: result.count } });
}));
