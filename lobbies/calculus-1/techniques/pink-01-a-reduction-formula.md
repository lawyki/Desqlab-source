---
desq: 1
lobby: calculus-1
topic: techniques
level: pink
gradingMode: drill
subject: Mathematics (long)
source: Calculus I · Integration techniques
maxPoints: 12
skills: integration-by-parts, recursion
---

# A reduction formula (edge task)

## Task (EN)

Let $I_n=\displaystyle\int_0^{\pi/2}\sin^n x\,dx$. Prove with integration by parts that $I_n=\dfrac{n-1}{n}I_{n-2}$ for $n\ge2$, and use it to compute $I_4$ and $I_5$.

## Task (FI)

Olkoon $I_n=\displaystyle\int_0^{\pi/2}\sin^n x\,dx$. Todista osittaisintegroinnilla, että $I_n=\dfrac{n-1}{n}I_{n-2}$, kun $n\ge2$, ja laske sen avulla $I_4$ ja $I_5$.

## Marking guidelines

Answer: I₄ = 3π/16, I₅ = 8/15.
3 p: parts with u = sin^(n-1) x, v' = sin x: the boundary term [-cos x sin^(n-1) x] vanishes at 0 and π/2.
3 p: I_n = (n - 1)∫ sin^(n-2) x cos^2 x dx = (n - 1)(I_(n-2) - I_n).
2 p: n I_n = (n - 1) I_(n-2).
2 p: I_0 = π/2, I_4 = (3/4)(1/2)(π/2) = 3π/16.
2 p: I_1 = 1, I_5 = (4/5)(2/3) = 8/15.

## Answer
