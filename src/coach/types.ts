/** Coach severities. The rules schema validates against this list. */
export const SEVERITIES = ['firm', 'likely', 'hint'] as const;
export type Severity = (typeof SEVERITIES)[number];

export type Finding = {
  ruleId: string;
  severity: Severity;
  criterion: string;
  message: string;
  why: string;
  fix: string;
  example: string;
  sourceId: string;
};

export type ParsedStory = {
  raw: string;
  role: string | null;
  means: string | null;
  ends: string | null;
  /** How the reason was introduced: "so that", other words ("so I", "because", "in order to"), or no reason. */
  endsKind: 'so-that' | 'so' | null;
  templateMatched: boolean;
  /** True when the means starts with an action: "I can <verb>" or "I want/need/would like to <verb>". */
  meansAction: boolean;
};
