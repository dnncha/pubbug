export const uses = {
  number: "I used a number",
  conclusion: "I relied on the conclusion",
  background: "I cited the paper for background",
};

export type Use = keyof typeof uses;

export function nextStep(use: Use, journal: string, inactive: boolean) {
  if (inactive)
    return "Check the original paper and the withdrawal notice. Remove any claim that depends on the withdrawn finding.";
  if (journal === "Paper retracted")
    return "Read the retraction notice. Identify every use of this paper and check whether independent evidence supports it.";
  switch (use) {
    case "number":
      return journal === "Journal correction"
        ? "Check the journal notice. If it changes your input, rerun your analysis with the corrected value and compare the results."
        : "Match the row, units and population to your input. If they match, rerun the analysis without that input or with a documented correction.";
    case "conclusion":
      return "Find the sentence you relied on. Set the disputed result aside. Would the remaining evidence still support the direction and size of the effect you described?";
    case "background":
      return "Read the sentence around your citation. If it describes a different result, this finding alone gives no reason to change it. Otherwise check the exact claim against the source.";
  }
}

function decimal(text: string) {
  const value = text.trim().replace(/^−/, "-");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) &&
    !(n === 0 && /[1-9]/.test(value.split(/e/i)[0] || ""))
    ? n
    : null;
}

export function compareResults(before: string, after: string) {
  if (!before.trim() || !after.trim()) return "";
  const a = decimal(before),
    b = decimal(after);
  if (a === null || b === null || !Number.isFinite(b - a))
    return "Enter two numbers in the same units, without commas or symbols.";
  if (a === b)
    return "The two estimates are equal at this precision. Check their uncertainty too.";
  const difference = Number(Math.abs(b - a).toPrecision(8));
  return (
    "Your estimate " +
    (b > a ? "increased" : "decreased") +
    " by " +
    difference +
    ". Compare the uncertainty and check whether your conclusion changes."
  );
}
