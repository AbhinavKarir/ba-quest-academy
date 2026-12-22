import type { ZodType } from 'zod';
import { ReferenceSchema, RuleDefSchema, type Reference, type RuleDef } from './schema';
import rulesData from '../../content/rules.json';
import referencesData from '../../content/references.json';

function parseList<T>(kind: string, schema: ZodType<T>, data: unknown): T[] {
  if (!Array.isArray(data)) throw new Error(`${kind}: expected an array`);
  const seen = new Set<string>();
  return data.map((entry, index) => {
    const result = schema.safeParse(entry);
    if (result.success) {
      const id = (result.data as { id?: unknown }).id;
      if (typeof id === 'string') {
        if (seen.has(id)) throw new Error(`${kind} "${id}": duplicate id at index ${index}`);
        seen.add(id);
      }
      return result.data;
    }
    const rawId = (entry as { id?: unknown } | null)?.id;
    const who = typeof rawId === 'string' && rawId ? `"${rawId}"` : `at index ${index}`;
    const issue = result.error.issues[0];
    const field = issue.path.join('.') || '(entry)';
    throw new Error(`${kind} ${who}: field "${field}" ${issue.message}`);
  });
}

export function parseReferences(data: unknown): Reference[] {
  return parseList('reference', ReferenceSchema, data);
}

export function parseRules(data: unknown, refs: Reference[]): RuleDef[] {
  const rules = parseList('rule', RuleDefSchema, data);
  const known = new Set(refs.map((r) => r.id));
  for (const rule of rules) {
    if (!known.has(rule.sourceId)) {
      throw new Error(`rule "${rule.id}": field "sourceId" references unknown source "${rule.sourceId}"`);
    }
  }
  return rules;
}

export function loadReferences(): Reference[] {
  return parseReferences(referencesData);
}

export function loadRules(): RuleDef[] {
  return parseRules(rulesData, loadReferences());
}
