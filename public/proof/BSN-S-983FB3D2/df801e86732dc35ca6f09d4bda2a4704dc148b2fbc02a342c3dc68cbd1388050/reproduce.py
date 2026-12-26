from math import isclose

observed = (0, 1)
survival = (0.2, 0.8)

def score(predictions):
    return sum((y - p)**2 for y, p in zip(observed, predictions)) / len(observed)

negated = score([-p for p in survival])
zero = score((0, 0))
corrected = score(survival)
print("Brier score with negative inputs", round(negated, 2))
print("Always predict zero", round(zero, 2))
print("Brier score with probabilities", round(corrected, 2))
assert isclose(negated, 1.64) and isclose(corrected, 0.04)
assert corrected < zero < negated
