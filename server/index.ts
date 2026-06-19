import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';

dotenv.config();

type DebateWinner = 'defender' | 'counter' | 'continue';

interface JudgeRequestBody {
  take: string;
  defenderName: string;
  defenderArgument: string;
  counterName: string;
  counterArgument: string;
  currentRound: number;
  previousJudgeNotes?: string;
}

interface JudgeResult {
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

interface TranscriptionRequestBody {
  audioDataUrl: string;
  prompt?: string;
}

const app = express();
const port = Number(process.env.PORT ?? 3001);
const openAiApiKey = process.env.OPENAI_API_KEY;
const openAiBaseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
const judgeModel = process.env.OPENAI_JUDGE_MODEL ?? 'gpt-5.5';
const takeModel = process.env.OPENAI_TAKE_MODEL ?? process.env.OPENAI_MODEL ?? judgeModel;
const transcribeModel = process.env.OPENAI_TRANSCRIBE_MODEL ?? 'gpt-4o-transcribe';
const reasoningEffort = process.env.OPENAI_REASONING_EFFORT ?? 'medium';

app.use(cors());
app.use(express.json({ limit: '20mb' }));

const JUDGE_RESPONSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'winner',
    'confidence',
    'reason',
    'defenderScore',
    'counterScore',
    'bestDefenderPoint',
    'bestCounterPoint',
    'weakestDefenderPoint',
    'weakestCounterPoint',
    'nextRoundPrompt',
    'verdictTitle'
  ],
  properties: {
    winner: {
      type: 'string',
      enum: ['defender', 'counter', 'continue']
    },
    confidence: {
      type: 'number',
      minimum: 0,
      maximum: 100
    },
    reason: {
      type: 'string'
    },
    defenderScore: {
      type: 'number',
      minimum: 0,
      maximum: 100
    },
    counterScore: {
      type: 'number',
      minimum: 0,
      maximum: 100
    },
    bestDefenderPoint: {
      type: 'string'
    },
    bestCounterPoint: {
      type: 'string'
    },
    weakestDefenderPoint: {
      type: 'string'
    },
    weakestCounterPoint: {
      type: 'string'
    },
    nextRoundPrompt: {
      type: 'string'
    },
    verdictTitle: {
      type: 'string'
    }
  }
} as const;

function clampScore(value: number, min = 0, max = 100) {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function resolveReasoningEffort(value: string) {
  if (value === 'none' || value === 'minimal' || value === 'low' || value === 'medium' || value === 'high' || value === 'xhigh') {
    return value;
  }

  return 'medium';
}

function splitSentences(argument: string) {
  return argument
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function pickStrongestSentence(argument: string) {
  const sentences = splitSentences(argument);

  if (sentences.length === 0) {
    return 'No clear point made.';
  }

  const weighted = sentences.map((sentence) => {
    const wordCount = sentence.split(/\s+/).filter(Boolean).length;
    const statHits = (sentence.match(/\b(\d+|mvp|all-nba|playoffs|efficiency|usage|ts|spacing|defense|assist|rebound|seed|title|series)\b/gi) ?? []).length;
    return {
      sentence,
      score: wordCount + statHits * 4
    };
  });

  return weighted.sort((left, right) => right.score - left.score)[0]?.sentence ?? 'No clear point made.';
}

function pickWeakestSentence(argument: string) {
  const sentences = splitSentences(argument);

  if (sentences.length === 0) {
    return 'No clear point made.';
  }

  const weighted = sentences.map((sentence) => {
    const wordCount = sentence.split(/\s+/).filter(Boolean).length;
    return {
      sentence,
      score: wordCount
    };
  });

  return weighted.sort((left, right) => left.score - right.score)[0]?.sentence ?? 'No clear point made.';
}

function getArgumentScore(argument: string, opposingArgument: string) {
  const lowerArgument = argument.toLowerCase();
  const lowerOpponent = opposingArgument.toLowerCase();
  const wordCount = argument.split(/\s+/).filter(Boolean).length;
  const statHits = (argument.match(/\b(\d+|mvp|all-nba|playoffs|efficiency|usage|ts|spacing|defense|assist|rebound|seed|title|series|healthy|durability|fit)\b/gi) ?? []).length;
  const rebuttalHits = (argument.match(/\b(but|however|while|even though|because|unlike|whereas|meanwhile)\b/gi) ?? []).length;
  const sharedTerms = lowerArgument
    .split(/\W+/)
    .filter((token) => token.length > 4 && lowerOpponent.includes(token)).length;
  const directResponseBonus = Math.min(sharedTerms, 6) * 2;

  let score = 20;
  score += Math.min(wordCount * 0.8, 28);
  score += Math.min(statHits * 6, 26);
  score += Math.min(rebuttalHits * 4, 12);
  score += directResponseBonus;

  if (wordCount < 18) {
    score -= 14;
  }

  if (!/\d/.test(argument) && statHits < 2) {
    score -= 8;
  }

  return clampScore(score, 12, 96);
}

function buildNextRoundPrompt(take: string, defenderArgument: string, counterArgument: string) {
  const defenderWeakPoint = pickWeakestSentence(defenderArgument);
  const counterWeakPoint = pickWeakestSentence(counterArgument);

  return `Re-center on the take "${take}". Defender should tighten this weak point: "${defenderWeakPoint}". Counter should pressure this weak point: "${counterWeakPoint}". Bring one concrete playoff, awards, efficiency, or team-context example.`;
}

function normalizeWinner(winner: string): DebateWinner {
  if (winner === 'defender' || winner === 'counter' || winner === 'continue') {
    return winner;
  }

  return 'continue';
}

function finalizeJudgeResult(result: JudgeResult, currentRound: number): JudgeResult {
  const normalized: JudgeResult = {
    ...result,
    winner: normalizeWinner(result.winner),
    confidence: clampScore(result.confidence),
    defenderScore: clampScore(result.defenderScore),
    counterScore: clampScore(result.counterScore),
    reason: result.reason?.trim() || 'The ref could not explain the call.',
    bestDefenderPoint: result.bestDefenderPoint?.trim() || 'No best defender point surfaced.',
    bestCounterPoint: result.bestCounterPoint?.trim() || 'No best counter point surfaced.',
    weakestDefenderPoint: result.weakestDefenderPoint?.trim() || 'No weak defender point surfaced.',
    weakestCounterPoint: result.weakestCounterPoint?.trim() || 'No weak counter point surfaced.',
    nextRoundPrompt: result.nextRoundPrompt?.trim() || 'Answer each other directly with one concrete basketball example.',
    verdictTitle: result.verdictTitle?.trim() || 'AI Referee Verdict'
  };

  if (currentRound >= 3 && normalized.winner === 'continue') {
    const forcedWinner: DebateWinner = normalized.defenderScore >= normalized.counterScore ? 'defender' : 'counter';
    return {
      ...normalized,
      winner: forcedWinner,
      confidence: Math.max(normalized.confidence, 62),
      reason: `${normalized.reason} Round 3 ended without separation, so the referee forced a final decision on total scoring.`,
      verdictTitle: forcedWinner === 'defender' ? 'Final Whistle: Defender Edges It' : 'Final Whistle: Counter Lands It',
      nextRoundPrompt: 'Maximum rounds reached.'
    };
  }

  return normalized;
}

function extractResponsesText(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Responses API returned an invalid payload.');
  }

  const candidate = payload as {
    output_text?: string;
    output?: Array<{
      type?: string;
      content?: Array<{
        type?: string;
        text?: string;
      }>;
    }>;
  };

  if (typeof candidate.output_text === 'string' && candidate.output_text.trim()) {
    return candidate.output_text.trim();
  }

  const collectedText =
    candidate.output
      ?.flatMap((item) => {
        if (item?.type !== 'message' || !Array.isArray(item.content)) {
          return [];
        }

        return item.content
          .filter((contentItem) => contentItem?.type === 'output_text' && typeof contentItem.text === 'string')
          .map((contentItem) => contentItem.text ?? '');
      })
      .join('')
      .trim() ?? '';

  if (!collectedText) {
    throw new Error('Responses API did not return text output.');
  }

  return collectedText;
}

async function createOpenAiResponse(body: Record<string, unknown>) {
  const response = await fetch(`${openAiBaseUrl}/responses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${openAiApiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`OpenAI response request failed (${response.status}): ${detail}`);
  }

  return response.json();
}

function buildFallbackJudge(body: JudgeRequestBody): JudgeResult {
  const defenderScore = getArgumentScore(body.defenderArgument, body.counterArgument);
  const counterScore = getArgumentScore(body.counterArgument, body.defenderArgument);
  const scoreGap = Math.abs(defenderScore - counterScore);

  let winner: DebateWinner = 'continue';
  if (scoreGap >= 8) {
    winner = defenderScore > counterScore ? 'defender' : 'counter';
  }

  const verdictTitle =
    winner === 'continue'
      ? `Run It Back: Round ${Math.min(body.currentRound + 1, 3)}`
      : winner === 'defender'
        ? 'Defender Holds Court'
        : 'Counter Breaks The Take';

  return finalizeJudgeResult(
    {
      winner,
      confidence: scoreGap >= 8 ? 55 + scoreGap : 48 + scoreGap,
      reason:
        winner === 'continue'
          ? 'Both sides landed some real basketball logic, but the gap is still narrow enough that the ref wants a sharper follow-up round.'
          : defenderScore > counterScore
            ? `${body.defenderName} supported the take with more concrete reasoning and better direct rebuttals.`
            : `${body.counterName} broke down the take with cleaner counters and stronger basketball context.`,
      defenderScore,
      counterScore,
      bestDefenderPoint: pickStrongestSentence(body.defenderArgument),
      bestCounterPoint: pickStrongestSentence(body.counterArgument),
      weakestDefenderPoint: pickWeakestSentence(body.defenderArgument),
      weakestCounterPoint: pickWeakestSentence(body.counterArgument),
      nextRoundPrompt: buildNextRoundPrompt(body.take, body.defenderArgument, body.counterArgument),
      verdictTitle
    },
    body.currentRound
  );
}

function isValidJudgeRequest(body: Partial<JudgeRequestBody>): body is JudgeRequestBody {
  return Boolean(
    body.take &&
      body.defenderName &&
      body.defenderArgument &&
      body.counterName &&
      body.counterArgument &&
      typeof body.currentRound === 'number'
  );
}

function isValidTranscriptionRequest(body: Partial<TranscriptionRequestBody>): body is TranscriptionRequestBody {
  return Boolean(body.audioDataUrl && typeof body.audioDataUrl === 'string');
}

function getFileExtension(mimeType: string) {
  switch (mimeType) {
    case 'audio/webm':
      return 'webm';
    case 'audio/mp4':
    case 'audio/m4a':
      return 'm4a';
    case 'audio/mpeg':
      return 'mp3';
    case 'audio/ogg':
      return 'ogg';
    case 'audio/wav':
    case 'audio/wave':
    case 'audio/x-wav':
      return 'wav';
    default:
      return 'webm';
  }
}

function parseAudioDataUrl(audioDataUrl: string) {
  if (!audioDataUrl.startsWith('data:')) {
    throw new Error('Audio payload was not a valid base64 data URL.');
  }

  const commaIndex = audioDataUrl.indexOf(',');

  if (commaIndex === -1) {
    throw new Error('Audio payload was not a valid base64 data URL.');
  }

  const header = audioDataUrl.slice(5, commaIndex);
  const base64 = audioDataUrl.slice(commaIndex + 1).trim();
  const headerParts = header.split(';').filter(Boolean);
  const mimeType = headerParts[0]?.trim();
  const isBase64 = headerParts.slice(1).some((part) => part.trim().toLowerCase() === 'base64');
  const contentType = headerParts
    .filter((part) => part.trim().toLowerCase() !== 'base64')
    .join(';')
    .trim();

  if (!mimeType || !isBase64 || !base64) {
    throw new Error('Audio payload was not a valid base64 data URL.');
  }

  return {
    mimeType,
    contentType: contentType || mimeType,
    buffer: Buffer.from(base64, 'base64')
  };
}

async function callOpenAiJudge(body: JudgeRequestBody) {
  const systemPrompt = [
    'You are the AI referee for a live game called NBA Propaganda Court.',
    'Judge the debate based on basketball substance, not popularity.',
    'Reward specific reasoning about stats, efficiency, playoffs, defense, team context, durability, fit, role, era, and direct rebuttals.',
    'Punish vague narratives, contradictions, empty yelling, and arguments that ignore the take.',
    'Decide which side actually built the stronger basketball case, not which side sounds louder.',
    'Return JSON only with these keys: winner, confidence, reason, defenderScore, counterScore, bestDefenderPoint, bestCounterPoint, weakestDefenderPoint, weakestCounterPoint, nextRoundPrompt, verdictTitle.',
    'winner must be defender, counter, or continue.',
    'If the debate is close, choose continue and give one focused nextRoundPrompt.',
    'Keep reason to 2-4 sentences with sharp sports-broadcast energy.'
  ].join(' ');

  const userPrompt = JSON.stringify({
    take: body.take,
    round: body.currentRound,
    defenderName: body.defenderName,
    defenderArgument: body.defenderArgument,
    counterName: body.counterName,
    counterArgument: body.counterArgument,
    previousJudgeNotes: body.previousJudgeNotes ?? 'None'
  });

  const response = await createOpenAiResponse({
    model: judgeModel,
    instructions: systemPrompt,
    input: userPrompt,
    reasoning: {
      effort: resolveReasoningEffort(reasoningEffort)
    },
    text: {
      verbosity: 'low',
      format: {
        type: 'json_schema',
        name: 'nba_propaganda_court_verdict',
        strict: true,
        schema: JUDGE_RESPONSE_SCHEMA
      }
    },
    max_output_tokens: 900
  });

  return JSON.parse(extractResponsesText(response)) as JudgeResult;
}

async function callOpenAiTakeGenerator(currentTake?: string) {
  const response = await createOpenAiResponse({
    model: takeModel,
    instructions:
      'You generate short, spicy, current-feeling NBA debate takes. Return one sentence only, no numbering, no quotes, under 20 words.',
    input: currentTake
      ? `Generate one fresh NBA take that is different from this take: ${currentTake}`
      : 'Generate one fresh NBA take.',
    text: {
      verbosity: 'low'
    },
    max_output_tokens: 80
  });

  return extractResponsesText(response);
}

async function callOpenAiTranscription(body: TranscriptionRequestBody) {
  const { mimeType, contentType, buffer } = parseAudioDataUrl(body.audioDataUrl);
  const formData = new FormData();
  const defaultPrompt =
    'This is a live NBA debate. Expect player names, team names, awards, playoff terms, stats, spacing, defense, fit, and slang like SGA, Jokic, Wemby, Brunson, Ant, and Luka.';

  formData.append('file', new Blob([buffer], { type: contentType }), `statement.${getFileExtension(mimeType)}`);
  formData.append('model', transcribeModel);
  formData.append('response_format', 'text');
  formData.append('prompt', body.prompt?.trim() || defaultPrompt);

  const response = await fetch(`${openAiBaseUrl}/audio/transcriptions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${openAiApiKey}`
    },
    body: formData
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Transcription failed (${response.status}): ${detail}`);
  }

  const transcript = (await response.text()).trim();

  if (!transcript) {
    throw new Error('Transcription returned an empty response.');
  }

  return transcript;
}

app.get('/api/health', (_request, response) => {
  response.json({
    ok: true,
    usingOpenAi: Boolean(openAiApiKey),
    judgeModel,
    transcribeModel
  });
});

app.post('/api/judge', async (request, response) => {
  const body = request.body as Partial<JudgeRequestBody>;

  if (!isValidJudgeRequest(body)) {
    response.status(400).json({
      error: 'Missing required debate fields.'
    });
    return;
  }

  try {
    if (!openAiApiKey) {
      response.json(buildFallbackJudge(body));
      return;
    }

    const judgeResult = await callOpenAiJudge(body);
    response.json(finalizeJudgeResult(judgeResult, body.currentRound));
  } catch (error) {
    response.status(502).json({
      error: error instanceof Error ? error.message : 'Unknown judging error.'
    });
  }
});

app.post('/api/transcribe', async (request, response) => {
  const body = request.body as Partial<TranscriptionRequestBody>;

  if (!isValidTranscriptionRequest(body)) {
    response.status(400).json({
      error: 'Missing required audio payload.'
    });
    return;
  }

  if (!openAiApiKey) {
    response.status(400).json({
      error: 'OPENAI_API_KEY is not configured, so speech-to-text is unavailable.'
    });
    return;
  }

  try {
    const transcript = await callOpenAiTranscription(body);
    response.json({ transcript });
  } catch (error) {
    response.status(502).json({
      error: error instanceof Error ? error.message : 'Unknown transcription error.'
    });
  }
});

app.post('/api/take', async (request, response) => {
  const currentTake = typeof request.body?.currentTake === 'string' ? request.body.currentTake : undefined;

  if (!openAiApiKey) {
    response.status(400).json({
      error: 'OPENAI_API_KEY is not configured, so AI take generation is unavailable.'
    });
    return;
  }

  try {
    const take = await callOpenAiTakeGenerator(currentTake);

    if (!take) {
      response.status(502).json({
        error: 'Take generation returned an empty response.'
      });
      return;
    }

    response.json({ take });
  } catch (error) {
    response.status(502).json({
      error: error instanceof Error ? error.message : 'Unknown take generation error.'
    });
  }
});

app.listen(port, () => {
  console.log(`NBA Propaganda Court API listening on http://localhost:${port}`);
});
