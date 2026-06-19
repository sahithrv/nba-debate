import { useEffect, useMemo, useState } from 'react';
import { JudgeResult } from './components/JudgeResult';
import { TakeCard } from './components/TakeCard';
import { VoiceInput } from './components/VoiceInput';
import { generateAiTake, judgeDebate, type JudgeResponse } from './lib/judge';
import { TAKES, getRandomTake } from './lib/takes';

type Phase = 'landing' | 'debate' | 'result';

interface RoundSummary {
  round: number;
  defenderArgument: string;
  counterArgument: string;
  result: JudgeResponse;
}

const INITIAL_NAMES = {
  defender: 'Defender',
  counter: 'Counter'
};

function App() {
  const [phase, setPhase] = useState<Phase>('landing');
  const [take, setTake] = useState(getRandomTake());
  const [defenderName, setDefenderName] = useState('');
  const [counterName, setCounterName] = useState('');
  const [defenderArgument, setDefenderArgument] = useState('');
  const [counterArgument, setCounterArgument] = useState('');
  const [currentRound, setCurrentRound] = useState(1);
  const [roundStartedAt, setRoundStartedAt] = useState(() => Date.now());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [currentResult, setCurrentResult] = useState<JudgeResponse | null>(null);
  const [history, setHistory] = useState<RoundSummary[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingTake, setIsGeneratingTake] = useState(false);
  const [validationMessage, setValidationMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (phase !== 'debate') {
      return;
    }

    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - roundStartedAt) / 1000));
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [phase, roundStartedAt]);

  const priorJudgeNotes = useMemo(() => {
    return history
      .map((entry) => `Round ${entry.round}: ${entry.result.reason} Follow-up: ${entry.result.nextRoundPrompt}`)
      .join('\n');
  }, [history]);

  const activePrompt =
    history.length > 0 && history[history.length - 1]?.result.winner === 'continue'
      ? history[history.length - 1]?.result.nextRoundPrompt
      : '';

  function formatTime(seconds: number) {
    const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
    const remainder = String(seconds % 60).padStart(2, '0');
    return `${minutes}:${remainder}`;
  }

  function resetInputs() {
    setDefenderArgument('');
    setCounterArgument('');
    setValidationMessage('');
    setErrorMessage('');
  }

  function startDebate(selectedTake?: string) {
    setTake(selectedTake ?? getRandomTake());
    setPhase('debate');
    setCurrentRound(1);
    setCurrentResult(null);
    setHistory([]);
    setRoundStartedAt(Date.now());
    setElapsedSeconds(0);
    resetInputs();
  }

  function handleShuffleTake() {
    setTake((currentTake) => getRandomTake(currentTake));
    setCurrentResult(null);
    setErrorMessage('');
  }

  async function handleGenerateAiTake() {
    setIsGeneratingTake(true);
    setErrorMessage('');

    try {
      const aiTake = await generateAiTake(take);
      setTake(aiTake);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to generate an AI take.');
    } finally {
      setIsGeneratingTake(false);
    }
  }

  async function handleJudgeSubmit() {
    const trimmedDefenderName = defenderName.trim();
    const trimmedCounterName = counterName.trim();
    const trimmedDefenderArgument = defenderArgument.trim();
    const trimmedCounterArgument = counterArgument.trim();

    if (!trimmedDefenderName || !trimmedCounterName || !trimmedDefenderArgument || !trimmedCounterArgument) {
      setValidationMessage('Enter both names and both arguments before sending the debate to the AI referee.');
      return;
    }

    setValidationMessage('');
    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const result = await judgeDebate({
        take,
        defenderName: trimmedDefenderName,
        defenderArgument: trimmedDefenderArgument,
        counterName: trimmedCounterName,
        counterArgument: trimmedCounterArgument,
        currentRound,
        previousJudgeNotes: priorJudgeNotes
      });

      const summary: RoundSummary = {
        round: currentRound,
        defenderArgument: trimmedDefenderArgument,
        counterArgument: trimmedCounterArgument,
        result
      };

      setHistory((previous) => [...previous, summary]);
      setCurrentResult(result);
      setPhase('result');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The AI referee dropped the whistle. Retry the round.');
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleNextRound() {
    if (!currentResult) {
      return;
    }

    setCurrentRound((round) => Math.min(round + 1, 3));
    setPhase('debate');
    setCurrentResult(null);
    setRoundStartedAt(Date.now());
    setElapsedSeconds(0);
    resetInputs();
  }

  function handleNewTake() {
    startDebate(getRandomTake(take));
  }

  function handleRematch() {
    setPhase('debate');
    setCurrentRound(1);
    setCurrentResult(null);
    setHistory([]);
    setRoundStartedAt(Date.now());
    setElapsedSeconds(0);
    resetInputs();
  }

  return (
    <main className="app-shell">
      <div className="arena-glow arena-glow--left" />
      <div className="arena-glow arena-glow--right" />

      <header className="hero-banner">
        <span className="hero-banner__eyebrow">NBA Propaganda Court</span>
        <h1>Defend the take. Destroy the take. Let AI judge.</h1>
        <p>
          A live debate game for friends, haters, and anyone ready to argue playoff context like it is constitutional law.
        </p>

        {phase === 'landing' ? (
          <div className="hero-banner__actions">
            <button className="primary-button" type="button" onClick={() => startDebate(take)}>
              Start Debate
            </button>
            <p className="hero-banner__meta">{TAKES.length} built-in takes loaded for instant chaos.</p>
          </div>
        ) : (
          <div className="hero-banner__hud">
            <div className="hud-card">
              <span>Round</span>
              <strong>{currentRound}</strong>
            </div>
            <div className="hud-card">
              <span>Timer</span>
              <strong>{formatTime(elapsedSeconds)}</strong>
            </div>
            <div className="hud-card">
              <span>History</span>
              <strong>{history.length} judged</strong>
            </div>
          </div>
        )}
      </header>

      {phase === 'debate' && (
        <TakeCard
          round={currentRound}
          take={take}
          onShuffleTake={handleShuffleTake}
          onGenerateTake={handleGenerateAiTake}
          isGeneratingTake={isGeneratingTake}
        />
      )}

      {phase === 'debate' && (
        <>
          <section className="setup-grid">
            <label className="name-field">
              <span className="eyebrow">Propaganda Side</span>
              <input
                value={defenderName}
                onChange={(event) => setDefenderName(event.target.value)}
                placeholder="Defender name"
              />
            </label>

            <label className="name-field">
              <span className="eyebrow">Hater Side</span>
              <input
                value={counterName}
                onChange={(event) => setCounterName(event.target.value)}
                placeholder="Counter name"
              />
            </label>
          </section>

          <section className="prompt-banner">
            <span className="eyebrow">Round Instructions</span>
            <p>
              Defender must support the take, even if they hate it. Counter must attack the take directly.
            </p>
            {activePrompt && <p className="prompt-banner__focus">AI follow-up: {activePrompt}</p>}
          </section>

          <section className="debate-grid">
            <VoiceInput
              sideLabel="PROPAGANDA SIDE"
              panelTone="propaganda"
              value={defenderArgument}
              onChange={setDefenderArgument}
            />
            <VoiceInput
              sideLabel="HATER SIDE"
              panelTone="hater"
              value={counterArgument}
              onChange={setCounterArgument}
            />
          </section>

          {(validationMessage || errorMessage) && (
            <section className="status-stack">
              {validationMessage && <p className="status-message warning">{validationMessage}</p>}
              {errorMessage && <p className="status-message error">{errorMessage}</p>}
            </section>
          )}

          <section className="submit-row">
            <button className="primary-button submit-button" type="button" onClick={handleJudgeSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Judging...' : 'Submit to AI Judge'}
            </button>
          </section>

          {history.length > 0 && (
            <section className="history-shell">
              <div className="history-shell__header">
                <span className="eyebrow">Previous Rounds</span>
                <h2>Debate Tape</h2>
              </div>

              <div className="history-list">
                {history.map((entry) => (
                  <article className="history-card" key={entry.round}>
                    <div className="history-card__header">
                      <strong>Round {entry.round}</strong>
                      <span>
                        {entry.result.defenderScore} - {entry.result.counterScore}
                      </span>
                    </div>
                    <p>{entry.result.reason}</p>
                    <p className="history-card__prompt">Follow-up: {entry.result.nextRoundPrompt}</p>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {phase === 'result' && currentResult && (
        <JudgeResult
          take={take}
          defenderName={defenderName.trim() || INITIAL_NAMES.defender}
          counterName={counterName.trim() || INITIAL_NAMES.counter}
          round={currentRound}
          result={currentResult}
          onNextRound={handleNextRound}
          onNewTake={handleNewTake}
          onRematch={handleRematch}
        />
      )}
    </main>
  );
}

export default App;
