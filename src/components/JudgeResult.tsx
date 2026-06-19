import type { JudgeResponse } from '../lib/judge';

interface JudgeResultProps {
  take: string;
  defenderName: string;
  counterName: string;
  round: number;
  result: JudgeResponse;
  onNextRound: () => void;
  onNewTake: () => void;
  onRematch: () => void;
}

export function JudgeResult({ take, defenderName, counterName, round, result, onNextRound, onNewTake, onRematch }: JudgeResultProps) {
  const winnerLabel =
    result.winner === 'defender'
      ? `${defenderName} wins`
      : result.winner === 'counter'
        ? `${counterName} wins`
        : `Run it back: Round ${Math.min(round + 1, 3)}`;

  return (
    <section className="result-shell">
      <div className="result-hero">
        <span className="eyebrow">AI Referee</span>
        <h2>{result.verdictTitle}</h2>
        <p className="result-hero__winner">{winnerLabel}</p>
        <p className="result-hero__take">Take on trial: {take}</p>
        <p className="result-hero__reason">{result.reason}</p>
      </div>

      <div className="scoreboard">
        <article className="score-panel propaganda">
          <span className="score-panel__label">Propaganda Side</span>
          <h3>{defenderName}</h3>
          <strong>{result.defenderScore}</strong>
          <p>Best point: {result.bestDefenderPoint}</p>
          <p>Weakest point: {result.weakestDefenderPoint}</p>
        </article>

        <article className="score-panel neutral">
          <span className="score-panel__label">Confidence</span>
          <strong>{result.confidence}%</strong>
          <p>Round judged: {round}</p>
          <p>{result.winner === 'continue' ? 'Close call. The court wants another exchange.' : 'Final verdict delivered.'}</p>
        </article>

        <article className="score-panel hater">
          <span className="score-panel__label">Hater Side</span>
          <h3>{counterName}</h3>
          <strong>{result.counterScore}</strong>
          <p>Best point: {result.bestCounterPoint}</p>
          <p>Weakest point: {result.weakestCounterPoint}</p>
        </article>
      </div>

      {result.winner === 'continue' ? (
        <div className="next-round-card">
          <span className="eyebrow">Round Focus</span>
          <p>{result.nextRoundPrompt}</p>
          <button className="primary-button" type="button" onClick={onNextRound}>
            Start Next Round
          </button>
        </div>
      ) : (
        <div className="result-actions">
          <button className="primary-button" type="button" onClick={onNewTake}>
            New Take
          </button>
          <button className="ghost-button" type="button" onClick={onRematch}>
            Rematch Same Take
          </button>
        </div>
      )}
    </section>
  );
}
