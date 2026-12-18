/** Short on-screen phrases shared by several screens. */
export const letterPhrase = (letter: string) => `The letter is ${letter}`;

export const timerPhrase = (seconds: number) =>
  seconds >= 60 ? `${Math.round(seconds / 60)} minute left` : `${seconds} seconds left`;
