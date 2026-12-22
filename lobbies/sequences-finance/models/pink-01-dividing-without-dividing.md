---
desq: 1
lobby: sequences-finance
topic: models
level: pink
gradingMode: drill
subject: Mathematics (long)
source: Sequences and financial math · Sequence models
parts: a:4, b:4, c:4
skills: recursion, convergence
---

# Dividing without dividing (edge task)

## Task (EN)

Computers find $\dfrac1a$, $a>0$, without division by iterating $x_{n+1}=x_n(2-ax_n)$.

## Task (FI)

Tietokoneet laskevat luvun $\dfrac1a$, $a>0$, ilman jakolaskua iteroimalla $x_{n+1}=x_n(2-ax_n)$.

## Marking guidelines

Answer: a) eₙ₊₁ = eₙ². b) 0 < x₀ < 2/a. c) 4 iterations.
a) 3 p: 1 - a x_(n+1) = 1 - 2a x_n + a^2 x_n^2 = (1 - a x_n)^2, so e_(n+1) = e_n^2 with e_n = 1 - a x_n.
a) 1 p: hence e_n = e_0^(2^n).
b) 2 p: x_n → 1/a iff e_n → 0 iff |e_0| < 1, i.e. 0 < x_0 < 2/a.
b) 2 p: |e_0| ≥ 1 gives e_n ≥ 1 for n ≥ 1, so no convergence (x_0 = 0 or 2/a stays at 0).
c) 2 p: e_0 = 0.1, e_n = 0.1^(2^n), and the error of x_n is |e_n|/a.
c) 2 p: 0.1^(2^n) < 10^(-12) needs 2^n > 12, so n = 4 iterations (e_4 = 10^(-16)).

## a) Task (EN)

Let $e_n=1-ax_n$. Show that $e_{n+1}=e_n^2$.

## a) Task (FI)

Olkoon $e_n=1-ax_n$. Osoita, että $e_{n+1}=e_n^2$.

## b) Task (EN)

For which starting values $x_0$ does $x_n\to\dfrac1a$?

## b) Task (FI)

Millä alkuarvoilla $x_0$ pätee $x_n\to\dfrac1a$?

## c) Task (EN)

With $ax_0=0.9$, how many iterations make the relative error $|e_n|$ smaller than $10^{-12}$?

## c) Task (FI)

Kun $ax_0=0{,}9$, montako iteraatiota tarvitaan, jotta suhteellinen virhe $|e_n|$ on pienempi kuin $10^{-12}$?
