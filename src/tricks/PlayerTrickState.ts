/** What the rider is doing, as the trick code sees it. */
export interface PlayerTrickState {
  isGrounded: boolean;
  isAirborne: boolean;
  isGrinding: boolean;
  isManualing: boolean;
  hasSpecial: boolean;
  airTime: number;
}
