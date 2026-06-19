interface TakeCardProps {
  round: number;
  take: string;
  onShuffleTake: () => void;
  onGenerateTake: () => void;
  isGeneratingTake: boolean;
}

export function TakeCard({ round, take, onShuffleTake, onGenerateTake, isGeneratingTake }: TakeCardProps) {
  return (
    <section className="take-card">
      <div className="take-card__eyebrow-row">
        <span className="eyebrow">Live Court Feed</span>
        <span className="round-pill">Round {round}</span>
      </div>
      <h2 className="take-card__title">The Take On Trial</h2>
      <p className="take-card__quote">{take}</p>
      <div className="take-card__actions">
        <button className="ghost-button" type="button" onClick={onShuffleTake}>
          Shuffle Take
        </button>
        <button className="ghost-button" type="button" onClick={onGenerateTake} disabled={isGeneratingTake}>
          {isGeneratingTake ? 'Generating...' : 'Generate AI Take'}
        </button>
      </div>
    </section>
  );
}
