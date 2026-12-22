---
desq: 1
lobby: calculus-1
topic: theorems
level: pink
gradingMode: drill
subject: Mathematics (long)
source: Calculus I · Mean value theorem and L’Hôpital
maxPoints: 12
skills: mean-value-theorem, log-inequalities
---

# A two-sided bound for ln(1 + x) (edge task)

## Task (EN)

Use the mean value theorem on $\ln t$ over $[1,1+x]$ to prove that $$\dfrac{x}{1+x}<\ln(1+x)<x\quad\text{for every }x>0.$$ Then show that $\left(1+\dfrac1n\right)^n<e<\left(1+\dfrac1n\right)^{n+1}$ for every positive integer $n$.

## Task (FI)

Sovella väliarvolausetta funktioon $\ln t$ välillä $[1,1+x]$ ja todista, että $$\dfrac{x}{1+x}<\ln(1+x)<x\quad\text{kaikilla }x>0.$$ Osoita sitten, että $\left(1+\dfrac1n\right)^n<e<\left(1+\dfrac1n\right)^{n+1}$ kaikilla positiivisilla kokonaisluvuilla $n$.

## Marking guidelines

Answer: MVT gives ln(1 + x) = x/c with 1 < c < 1 + x; x = 1/n gives the bounds for e.
2 p: ln is continuous on [1, 1 + x] and differentiable: ln(1 + x) - ln 1 = x/c for some c in (1, 1 + x).
3 p: 1 < c < 1 + x gives x/(1 + x) < x/c < x.
3 p: x = 1/n: 1/(n + 1) < ln(1 + 1/n) < 1/n.
2 p: multiply by n: n ln(1 + 1/n) < 1, so (1 + 1/n)^n < e.
2 p: multiply by n + 1: (n + 1) ln(1 + 1/n) > 1, so e < (1 + 1/n)^(n + 1).

## Answer
