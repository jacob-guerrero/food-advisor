import type { Draft } from "./products.ts";
import type { Goal, Nutrients } from "./score.ts";
import { LEVELS, verdict } from "./verdict.ts";

type Props = {
  product: Nutrients;
  draft: Draft;
  goal: Goal;
  allergies: string[];
  short?: boolean;
};

export function VerdictNote({ product, draft, goal, allergies, short }: Props) {
  const { level, reasons } = verdict(product, draft, goal, allergies);
  return (
    <span className={`verdict ${level}`}>
      <strong>{LEVELS[level]}</strong>
      {!short && reasons.length > 0 && ` · ${reasons.join(", ")}`}
    </span>
  );
}
