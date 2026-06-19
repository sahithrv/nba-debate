export const TAKES = [
  'Jalen Brunson is already a better playoff guard than Luka.',
  'Victor Wembanyama will be the best player in the league next season.',
  'SGA is clearly better to build around than Luka.',
  'Anthony Edwards is more marketable than he is impactful.',
  'LeBron could still be the best player on a title team for one playoff series.',
  'Jokic is the most disrespected superstar of the modern era.',
  'The Celtics are carried more by roster construction than superstar dominance.',
  'Ja Morant is still a top-five guard when healthy.',
  'Steph Curry changed basketball more than Michael Jordan.',
  'Defense is overrated when comparing modern NBA superstars.',
  'Tyrese Haliburton is closer to Steve Nash than people want to admit.',
  'Kawhi Leonard has had a more terrifying playoff peak than Kevin Durant.',
  'A healthy Zion is still the biggest matchup problem in the league.',
  'The Knicks are one true second option away from the Finals.',
  'Devin Booker gets treated like a superstar without carrying superstar pressure.',
  'Trae Young would be adored if he played in New York or Los Angeles.',
  'Paolo Banchero is more likely than Tatum to become a true face of the league.',
  'The Thunder are scarier because of their depth than because of SGA himself.',
  'Kyrie Irving is one of the most overrated tough-shot makers ever because the misses vanish from memory.',
  'Giannis is still the hardest superstar to scheme for in a seven-game series.',
  'Domantas Sabonis puts up numbers that matter less in serious playoff basketball.',
  'Jaylen Brown benefits more from Boston than Boston benefits from Jaylen Brown.',
  'Anthony Davis has been more important to winning than several higher-ranked stars.',
  'The NBA talks parity, but the same five front offices still run the league.',
  'Luka gets excused for flaws that would bury any other heliocentric star.'
];

export function getRandomTake(currentTake?: string) {
  if (TAKES.length === 1) {
    return TAKES[0];
  }

  const choices = currentTake ? TAKES.filter((take) => take !== currentTake) : TAKES;
  return choices[Math.floor(Math.random() * choices.length)];
}
