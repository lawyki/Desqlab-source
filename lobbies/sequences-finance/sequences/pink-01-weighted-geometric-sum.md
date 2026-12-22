---
desq: 1
lobby: sequences-finance
topic: sequences
level: pink
gradingMode: drill
subject: Mathematics (long)
source: Sequences and financial math · Sequences and sums
maxPoints: 12
skills: induction, geometric-sum
---

# A weighted geometric sum (edge task)

## Task (EN)

Prove that for every positive integer $n$ $$\sum_{k=1}^{n}k\,2^k=(n-1)2^{n+1}+2.$$ Then find $\displaystyle\sum_{k=1}^{\infty}\dfrac{k}{2^k}$ by a similar trick (compute $S-\tfrac12S$).

## Task (FI)

Todista, että kaikilla positiivisilla kokonaisluvuilla $n$ $$\sum_{k=1}^{n}k\,2^k=(n-1)2^{n+1}+2.$$ Määritä sitten samantapaisella keinolla $\displaystyle\sum_{k=1}^{\infty}\dfrac{k}{2^k}$ (laske $S-\tfrac12S$).

## Marking guidelines

Answer: The identity holds; the series sums to 2.
2 p: n = 1: 2 = 0 + 2.
3 p: induction step: (n - 1)2^(n + 1) + 2 + (n + 1)2^(n + 1) = 2n · 2^(n + 1) + 2 = n 2^(n + 2) + 2.
1 p: conclusion by induction (or an equivalent direct proof with S - 2S).
3 p: S - S/2 = 1/2 + 1/4 + 1/8 + ... (the partial sums converge; k/2^k → 0).
3 p: S/2 = 1, so S = 2.

## Answer
