import { z } from 'zod';
import { priorities, stages } from '../db/schema';

export const stageInput = z.enum(stages.enumValues);
export const leadId = z.uuid();
export const money = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const optional = (schema: z.ZodType<string>) => z.union([z.literal(''), schema]).transform(value => value || null);
export const leadInput = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  company: optional(z.string().trim().max(120)),
  phone: optional(z.string().trim().max(40)),
  source: z.string().trim().min(1).max(80),
  priority: z.enum(priorities.enumValues),
  estimatedValue: money,
  energyProvider: optional(z.string().trim().max(120)),
  contractExpiresOn: optional(z.iso.date()),
  monthlyEnergyCost: optional(money),
  contactAllowed: z.literal('on').optional().transform(Boolean),
  assignedTo: optional(z.uuid()),
});
