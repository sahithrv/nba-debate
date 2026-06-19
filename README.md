# NBA Propaganda Court

NBA Propaganda Court is a fast local MVP for settling absurd NBA takes. One player defends the take, one player tears it down, and an AI referee decides whether the propaganda survives.

## Stack

- Vite + React + TypeScript frontend
- Express + TypeScript API server
- Browser microphone recording with OpenAI speech-to-text
- OpenAI-compatible judging via environment variables

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy `.env.example` to `.env` and add your API key if you want live AI judging:

```bash
copy .env.example .env
```

3. Start the app:

```bash
npm run dev
```

This starts:

- Frontend: `http://localhost:4173`
- API server: `http://localhost:3001`

## Useful Commands

```bash
npm run server
```

Runs only the API server.

```bash
npm run dev:client
```

Runs only the Vite frontend.

```bash
npm run build
```

Type-checks and builds the production frontend bundle.

## Notes

- Use Chrome for the best microphone and recording support.
- Voice capture now records audio first, then transcribes it with OpenAI speech-to-text when you stop recording.
- If `OPENAI_API_KEY` is missing, the server falls back to a lightweight local rules-based judge and typed input still works, but OpenAI transcription is unavailable.
- `OPENAI_JUDGE_MODEL` defaults to `gpt-5.5` and `OPENAI_REASONING_EFFORT` defaults to `medium` for stronger debate judging.
