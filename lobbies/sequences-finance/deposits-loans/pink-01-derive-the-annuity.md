---
desq: 1
lobby: sequences-finance
topic: deposits-loans
level: pink
gradingMode: drill
subject: Mathematics (long)
source: Sequences and financial math · Deposits and loans
parts: a:4, b:4, c:4
skills: annuity, induction, geometric-sum
---

# Derive the annuity formula (edge task)

## Task (EN)

A loan $K$ is repaid in $n$ equal payments $A$ at the end of each period, with interest $r$ per period.

## Task (FI)

Laina $K$ maksetaan takaisin $n$:llä yhtä suurella erällä $A$ kunkin jakson lopussa; korko on $r$ jaksoa kohden.

## Marking guidelines

Answer: a) Kₖ = K(1 + r)ᵏ − A((1 + r)ᵏ − 1)/r. b) A = Kr/(1 − (1 + r)⁻ⁿ). c) A → Kr: only the interest.
a) 2 p: after payment k: K_k = K_(k-1)(1 + r) - A.
a) 2 p: by induction (or unrolling): K_k = K(1 + r)^k - A((1 + r)^k - 1)/r.
b) 2 p: K_n = 0.
b) 2 p: A = K r (1 + r)^n/((1 + r)^n - 1) = K r/(1 - (1 + r)^(-n)).
c) 2 p: as n → ∞, (1 + r)^(-n) → 0, so A → K r.
c) 2 p: the payment then only covers the interest: the loan never shrinks.

## a) Task (EN)

Show that the debt after $k$ payments is $K_k=K(1+r)^k-A\dfrac{(1+r)^k-1}{r}$.

## a) Task (FI)

Osoita, että velka $k$:n maksuerän jälkeen on $K_k=K(1+r)^k-A\dfrac{(1+r)^k-1}{r}$.

## b) Task (EN)

Derive the payment $A$.

## b) Task (FI)

Johda maksuerä $A$.

## c) Task (EN)

What does $A$ tend to as $n\to\infty$, and what does that mean?

## c) Task (FI)

Mitä kohti $A$ lähestyy, kun $n\to\infty$, ja mitä se tarkoittaa?
