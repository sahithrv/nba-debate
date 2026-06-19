export type DebateWinner = 'defender' | 'counter' | 'continue';

export interface JudgeRequestPayload {
  take: string;
  defenderName: string;
  defenderArgument: string;
  counterName: string;
  counterArgument: string;
  currentRound: number;
  previousJudgeNotes?: string;
}

export interface JudgeResponse {
  winner: DebateWinner;
  confidence: number;
  reason: string;
  defenderScore: number;
  counterScore: number;
  bestDefenderPoint: string;
  bestCounterPoint: string;
  weakestDefenderPoint: string;
  weakestCounterPoint: string;
  nextRoundPrompt: string;
  verdictTitle: string;
}

const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL ?? 'http://localhost:3001';

function toNumber(value: unknown, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  return fallback;
}

function ensureJudgeResponse(data: unknown): JudgeResponse {
  if (!data || typeof data !== 'object') {
    throw new Error('Judge returned an invalid payload.');
  }

  const candidate = data as Record<string, unknown>;
  const winner = candidate.winner;

  if (winner !== 'defender' && winner !== 'counter' && winner !== 'continue') {
    throw new Error('Judge returned an invalid winner.');
  }

  return {
    winner,
    confidence: toNumber(candidate.confidence, 50),
    reason: typeof candidate.reason === 'string' ? candidate.reason : 'No reason returned.',
    defenderScore: toNumber(candidate.defenderScore, 50),
    counterScore: toNumber(candidate.counterScore, 50),
    bestDefenderPoint:
      typeof candidate.bestDefenderPoint === 'string' ? candidate.bestDefenderPoint : 'No defender highlight returned.',
    bestCounterPoint:
      typeof candidate.bestCounterPoint === 'string' ? candidate.bestCounterPoint : 'No counter highlight returned.',
    weakestDefenderPoint:
      typeof candidate.weakestDefenderPoint === 'string' ? candidate.weakestDefenderPoint : 'No defender weakness returned.',
    weakestCounterPoint:
      typeof candidate.weakestCounterPoint === 'string' ? candidate.weakestCounterPoint : 'No counter weakness returned.',
    nextRoundPrompt:
      typeof candidate.nextRoundPrompt === 'string' ? candidate.nextRoundPrompt : 'Answer directly with more evidence.',
    verdictTitle: typeof candidate.verdictTitle === 'string' ? candidate.verdictTitle : 'AI Referee Verdict'
  };
}

async function parseError(response: Response) {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? `Request failed with status ${response.status}.`;
  } catch {
    return `Request failed with status ${response.status}.`;
  }
}

export async function judgeDebate(payload: JudgeRequestPayload) {
  const response = await fetch(`${apiBaseUrl}/api/judge`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return ensureJudgeResponse(await response.json());
}

export async function generateAiTake(currentTake?: string) {
  const response = await fetch(`${apiBaseUrl}/api/take`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ currentTake })
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  const data = (await response.json()) as { take?: string };
  const take = data.take?.trim();

  if (!take) {
    throw new Error('AI take generation returned an empty take.');
  }

  return take;
}
