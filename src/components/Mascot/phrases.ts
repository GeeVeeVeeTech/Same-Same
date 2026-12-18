/** Everything Marley signs, in one place, so cache keys stay consistent. */
export const letterPhrase = (letter: string) => `The letter is ${letter}`;

export const timerPhrase = (seconds: number) =>
  seconds >= 60 ? `${Math.round(seconds / 60)} minute left` : `${seconds} seconds left`;

export const TIME_UP_PHRASE = "Time's up!";
export const ROUND_OVER_PHRASE = 'Round over';
