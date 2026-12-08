import {
  apiErrorSchema,
  checkedCountSchema,
  closeInspectionSchema,
  closePreviewSchema,
  idSchema,
  inspectionFindingSchema,
  inspectionItemSchema,
  inspectionResultSchema,
  inspectionSchema,
  listInspectionsQuerySchema,
  photosInProtocolSchema,
  protocolIntroSchema,
  recordResultSchema,
  reopenInspectionSchema,
  saveFindingSchema,
  startInspectionSchema,
} from '@revize/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { authOf, requirePermission } from '../../auth/plugin.js';
import type { InspectionsService } from './service.js';

const params = z.object({ id: idSchema });
const resultParams = z.object({ id: idSchema, itemId: idSchema });
const errors = { 400: apiErrorSchema, 404: apiErrorSchema, 409: apiErrorSchema };

export const inspectionsRoutes: FastifyPluginAsyncZod<{ inspections: InspectionsService }> = async (
  app,
  { inspections },
) => {
  const read = requirePermission('inspection.read');
  const perform = requirePermission('inspection.perform');
  const tags = ['Kontroly'];

  app.get(
    '/inspections',
    {
      preHandler: read,
      schema: {
        tags,
        summary: 'Seznam kontrol (nejnovější první)',
        querystring: listInspectionsQuerySchema,
        response: { 200: z.array(inspectionSchema) },
      },
    },
    (req) => inspections.list(authOf(req), req.query),
  );
  app.get(
    '/inspections/:id',
    {
      preHandler: read,
      schema: {
        tags,
        summary: 'Detail kontroly',
        params,
        response: { 200: inspectionSchema, ...errors },
      },
    },
    (req) => inspections.get(authOf(req), req.params.id),
  );
  app.put(
    '/inspections/:id',
    {
      preHandler: perform,
      schema: {
        tags,
        summary: 'Zahájit kontrolu provozovny (ID volí klient, opakování nic nezmění)',
        params,
        body: startInspectionSchema,
        response: { 200: inspectionSchema, 201: inspectionSchema, ...errors },
      },
    },
    async (req, reply) => {
      const { created, inspection } = await inspections.start(authOf(req), req.params.id, req.body);
      return reply.code(created ? 201 : 200).send(inspection);
    },
  );
  app.post(
    '/inspections/:id/join',
    {
      preHandler: perform,
      schema: {
        tags,
        summary: 'Připojit se ke kontrole jako další technik',
        params,
        response: { 200: inspectionSchema, ...errors },
      },
    },
    (req) => inspections.join(authOf(req), req.params.id),
  );
  app.get(
    '/inspections/:id/items',
    {
      preHandler: read,
      schema: {
        tags,
        summary: 'Artikly kontroly s výsledky (řazeno podle umístění)',
        params,
        response: { 200: z.array(inspectionItemSchema), ...errors },
      },
    },
    (req) => inspections.items(authOf(req), req.params.id),
  );
  app.put(
    '/inspections/:id/results/:itemId',
    {
      preHandler: perform,
      schema: {
        tags,
        summary: 'Zapsat výsledek artiklu (idempotentní, platí později zapsaný)',
        params: resultParams,
        body: recordResultSchema,
        response: { 200: inspectionResultSchema, ...errors },
      },
    },
    (req) => inspections.recordResult(authOf(req), req.params.id, req.params.itemId, req.body),
  );
  app.put(
    '/inspections/:id/protocol-intros/:key',
    {
      preHandler: perform,
      schema: {
        tags,
        summary:
          'Úvodní text protokolu upravený jen pro tuto kontrolu (klíč = typ, nebo all pro více typů; null = výchozí text)',
        params: z.object({
          id: idSchema,
          // A type (its introduction), `all` (several types) or `instructions:<type>` (Pokyny).
          key: z.union([
            idSchema,
            z.literal('all'),
            z.string().regex(/^instructions:[0-9a-f-]{36}$/i),
          ]),
        }),
        body: protocolIntroSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (req, reply) => {
      await inspections.setProtocolIntro(authOf(req), req.params.id, req.params.key, req.body.text);
      return reply.code(204).send(null);
    },
  );
  app.put(
    '/inspections/:id/checked-counts/:equipmentTypeId',
    {
      preHandler: perform,
      schema: {
        tags,
        summary: 'Kolik kusů typu bylo zkontrolováno (když se eviduje jen vybavení se závadou)',
        params: z.object({ id: idSchema, equipmentTypeId: idSchema }),
        body: checkedCountSchema,
        response: { 200: inspectionSchema, ...errors },
      },
    },
    (req) =>
      inspections.setCheckedCount(
        authOf(req),
        req.params.id,
        req.params.equipmentTypeId,
        req.body.count,
      ),
  );
  app.put(
    '/inspections/:id/results/:itemId/photos-in-protocol',
    {
      preHandler: perform,
      schema: {
        tags,
        summary: 'Tisknout fotky závady v protokolu, nebo ne',
        params: resultParams,
        body: photosInProtocolSchema,
        response: { 200: inspectionResultSchema, ...errors },
      },
    },
    (req) =>
      inspections.setPhotosInProtocol(
        authOf(req),
        req.params.id,
        req.params.itemId,
        req.body.photosInProtocol,
      ),
  );
  app.get(
    '/inspections/:id/close-preview',
    {
      preHandler: requirePermission('inspection.close'),
      schema: {
        tags,
        summary: 'Co uzavření smaže (fotky závad z předchozích kontrol)',
        params,
        response: { 200: closePreviewSchema, ...errors },
      },
    },
    (req) => inspections.closePreview(authOf(req), req.params.id),
  );
  app.post(
    '/inspections/:id/close',
    {
      preHandler: requirePermission('inspection.close'),
      schema: {
        tags,
        summary: 'Uzavřít kontrolu (výsledky jen pro čtení, přepočet příští kontroly artiklů)',
        params,
        body: closeInspectionSchema,
        response: { 200: inspectionSchema, ...errors },
      },
    },
    (req) => inspections.close(authOf(req), req.params.id, req.body),
  );
  app.post(
    '/inspections/:id/reopen',
    {
      preHandler: requirePermission('inspection.reopen'),
      schema: {
        tags,
        summary: 'Znovu otevřít uzavřenou kontrolu (s důvodem do auditu)',
        params,
        body: reopenInspectionSchema,
        response: { 200: inspectionSchema, ...errors },
      },
    },
    (req) => inspections.reopen(authOf(req), req.params.id, req.body.reason),
  );
  const findingParams = z.object({ id: idSchema, findingId: idSchema });
  app.get(
    '/inspections/:id/findings',
    {
      preHandler: read,
      schema: {
        tags,
        summary: 'Další zjištění na konci závad protokolu',
        params,
        response: { 200: z.array(inspectionFindingSchema), ...errors },
      },
    },
    (req) => inspections.findings(authOf(req), req.params.id),
  );
  app.put(
    '/inspections/:id/findings/:findingId',
    {
      preHandler: perform,
      schema: {
        tags,
        summary: 'Přidat nebo upravit zjištění (ID volí klient)',
        params: findingParams,
        body: saveFindingSchema,
        response: { 200: inspectionFindingSchema, ...errors },
      },
    },
    (req) =>
      inspections.saveFinding(authOf(req), req.params.id, req.params.findingId, req.body.text),
  );
  app.delete(
    '/inspections/:id/findings/:findingId',
    {
      preHandler: perform,
      schema: {
        tags,
        summary: 'Smazat zjištění i s jeho fotkami',
        params: findingParams,
        response: { 204: z.null(), ...errors },
      },
    },
    async (req, reply) => {
      await inspections.deleteFinding(authOf(req), req.params.id, req.params.findingId);
      return reply.code(204).send(null);
    },
  );
  app.delete(
    '/inspections/:id',
    {
      preHandler: requirePermission('inspection.delete'),
      schema: {
        tags,
        summary: 'Smazat kontrolu i s výsledky a fotkami (např. zkušební)',
        params,
        response: { 204: z.null(), ...errors },
      },
    },
    async (req, reply) => {
      await inspections.remove(authOf(req), req.params.id);
      return reply.code(204).send(null);
    },
  );
  app.delete(
    '/inspections/:id/results/:itemId',
    {
      preHandler: perform,
      schema: {
        tags,
        summary: 'Zrušit výsledek artiklu (zpět na nezkontrolováno)',
        params: resultParams,
        response: { 204: z.null(), ...errors },
      },
    },
    async (req, reply) => {
      await inspections.deleteResult(authOf(req), req.params.id, req.params.itemId);
      return reply.code(204).send(null);
    },
  );
};
