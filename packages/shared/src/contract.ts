// The agreement between the hub and every game. A new game only has to follow this.

export type HubPlayer = {
  id: string;
  name: string;
  /** 'me' is the person holding this phone. */
  kind: 'me' | 'online' | 'computer';
};

export type MatchResult = { matchId: string; winnerIds: string[]; rounds: number };

export type HubGameProps<Settings> = {
  roomId: string;
  players: HubPlayer[];
  settings: Settings;
  /**
   * Tells the hub that the match is over, so it can show the next screen. This is news, not proof:
   * in online matches only the match server decides and saves who won.
   */
  onGameEnd(result: MatchResult): void;
  /** The player wants to go back to the hub. */
  onLeave(): void;
};
