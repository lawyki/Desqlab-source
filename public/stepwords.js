// What Check steps says in a maths task. The checker (checker/stepcheck.py) names the solutions of the lines it compares,
// and for the first line that is the answer of the task: there it only says whether a step holds and what kind of fault it
// has. The graders and the tasks that are solved with CAS (namesSolutions in public/calcrule.js) get the full sentence.
// Here and not in the checker, so that the checks kept with a task follow it too. No DOM.
const SOLUTIONS = [
  [/ \(solution set \$[^$]*\$\)/g, ''],
  [/Equation\/condition; solution set \$[^$]*\$\./g, 'Read as an equation or a condition. The next step is compared with it.'],
  [/Solutions lost compared with the previous step: \$[^$]*\$\./g, 'Some solutions of the previous step are missing here.'],
  [/Implication holds; new candidates \$[^$]*\$ must be checked against the original\./g, 'Implication holds; it has more solutions than the previous step, so the candidates must be checked against the original.'],
  [/this step adds solutions \$[^$]*\$\./g, 'this step has solutions that the previous one does not have.'],
  [/Not equivalent to the previous step: previous gives \$[^$]*\$, this gives \$[^$]*\$\./g, 'Not equivalent to the previous step: the solutions are not the same.'],
]
export const withoutSolutions = (message) => SOLUTIONS.reduce((s, [says, instead]) => s.replace(says, instead), String(message ?? ''))

// The same sentences in Finnish. What stands between $ … $ goes through as it is, and a sentence that is not here stays
// English: test/stepwords.test.mjs finds those of the checker that are missing.
const M = String.raw`(\$[^$]*\$)`
const N = String.raw`(\$[^$]*\$|[^$(),]*)`
const PREV = 'edellisen askeleen'
const FINNISH = [
  [`Equivalent to the previous step \\(solution set ${M}\\)\\.`, `Yhtäpitävä ${PREV} kanssa (ratkaisujoukko $1).`],
  [`Equivalent to the previous step \\(multiplied by a nonzero constant\\)\\.`, `Yhtäpitävä ${PREV} kanssa (kerrottu nollasta eroavalla vakiolla).`],
  [`Equivalent to the previous step \\(same solution for ${M}\\)\\.`, `Yhtäpitävä ${PREV} kanssa (sama ratkaisu: $1).`],
  ['Equivalent to the previous step, to the digits written here\\.', `Yhtäpitävä ${PREV} kanssa tässä kirjoitetulla tarkkuudella.`],
  ['Equivalent to the previous step\\.', `Yhtäpitävä ${PREV} kanssa.`],
  [`The units fit: ${M}\\.`, 'Yksiköt täsmäävät: $1.'],
  ['The units fit\\.', 'Yksiköt täsmäävät.'],
  [`The left side is ${M}, not ${M}\\.`, 'Vasen puoli on $1, ei $2.'],
  [`The left side is ${M}, the right side ${M}\\.`, 'Vasen puoli on $1, oikea puoli $2.'],
  [`${M} is ${M}, not ${M}\\.`, '$1 on $2, ei $3.'],
  ['Right in the units of the SI, but the unit is missing here\\.', 'Oikein SI-yksiköissä, mutta yksikkö puuttuu tästä.'],
  ['The units of the two sides do not belong together\\. Is one of them wrong or missing\\?', 'Puolten yksiköt eivät sovi yhteen. Onko jokin niistä väärä tai puuttuuko jokin?'],
  ['The units are different, so the numbers were not compared\\.', 'Yksiköt ovat erilaiset, joten lukuja ei verrattu.'],
  [`${M} and ${M} are close, but not the same to the digits written here \\(left ≈ ${N}, right ≈ ${N}\\)\\.`, '$1 ja $2 ovat lähellä toisiaan, mutta eivät samat tässä kirjoitetulla tarkkuudella (vasen ≈ $3, oikea ≈ $4).'],
  ['Could not compare this step with the previous one automatically\\.', 'Tätä askelta ei voitu verrata edelliseen automaattisesti.'],
  ['Close to the previous step, but the digits written here are not the same\\. Rounding on the way can do that\\.', 'Lähellä edellistä askelta, mutta tässä kirjoitetut numerot eivät ole samat. Syynä voi olla pyöristys matkan varrella.'],
  ['No angle fits this step, but the previous one has solutions\\.', 'Mikään kulma ei toteuta tätä askelta, mutta edellisellä on ratkaisuja.'],
  ['This is a solution of the previous step, but not the only one\\. Right when the angle is limited, as in a triangle or on an interval\\.', `Tämä on ${PREV} ratkaisu, mutta ei ainoa. Oikein, kun kulma on rajattu, kuten kolmiossa tai jollakin välillä.`],
  ['Every angle here fits the previous step, but a part of its solutions is missing\\.', 'Jokainen kulma tässä toteuttaa edellisen askeleen, mutta osa sen ratkaisuista puuttuu.'],
  ['Right only when the angle is limited\\.', 'Oikein vain, kun kulma on rajattu.'],
  ['Implication holds; it has more solutions than the previous step, so the candidates must be checked against the original\\.', 'Implikaatio pätee; ratkaisuja on enemmän kuin edellisellä askeleella, joten ehdokkaat on tarkistettava alkuperäisestä yhtälöstä.'],
  [`Implication holds; new candidates ${M} must be checked against the original\\.`, 'Implikaatio pätee; uudet ehdokkaat $1 on tarkistettava alkuperäisestä yhtälöstä.'],
  ['Reverse implication holds\\.', 'Käänteinen implikaatio pätee.'],
  ['Not equivalent: this step has solutions that the previous one does not have\\.', 'Ei yhtäpitävä: tällä askeleella on ratkaisuja, joita edellisellä ei ole.'],
  [`Not equivalent: this step adds solutions ${M}\\.`, 'Ei yhtäpitävä: tämä askel lisää ratkaisut $1.'],
  ['Fine if you wrote ⇒ \\(e\\.g\\. after squaring\\) and check the candidates later\\.', 'Kelpaa, jos kirjoitit ⇒ (esim. neliöön korottamisen jälkeen) ja tarkistat ehdokkaat myöhemmin.'],
  [`A new condition on ${M}, not compared with the previous step\\.`, 'Uusi ehto: $1. Ei verrattu edelliseen askeleeseen.'],
  [`Not equivalent to the previous step: ${M} does not fit it\\.`, `Ei yhtäpitävä ${PREV} kanssa: $1 ei toteuta sitä.`],
  ['Not equivalent to the previous step: the angles that fit this one are not the same\\.', `Ei yhtäpitävä ${PREV} kanssa: tämän toteuttavat eri kulmat.`],
  [`Not equivalent to the previous step: previous gives ${M}, this gives ${M}\\.`, `Ei yhtäpitävä ${PREV} kanssa: edellisestä saadaan $1, tästä $2.`],
  ['Not equivalent to the previous step: the solutions are not the same\\.', `Ei yhtäpitävä ${PREV} kanssa: ratkaisut eivät ole samat.`],
  ['Could not solve this step symbolically; check it by hand\\.', 'Tätä askelta ei voitu ratkaista symbolisesti; tarkista se käsin.'],
  [`The negative root is left out\\. Right when ${M} can't be negative, such as a length\\.`, 'Negatiivinen juuri on jätetty pois. Oikein, kun $1 ei voi olla negatiivinen, kuten pituus.'],
  [`Solutions lost compared with the previous step: ${M}\\.`, `Osa ${PREV} ratkaisuista on kadonnut: $1.`],
  ['Some solutions of the previous step are missing here\\.', `Osa ${PREV} ratkaisuista puuttuu tästä.`],
  ['Not compared with the previous step: other letters, such as after values are put in, or rounded numbers\\.', 'Ei verrattu edelliseen askeleeseen: kirjaimet ovat muuttuneet, esimerkiksi kun arvot on sijoitettu, tai luvut on pyöristetty.'],
  [`Solving for ${M} gives different results than the previous step\\.`, 'Kun ratkaistaan $1, tulos on eri kuin edellisestä askeleesta.'],
  ['New equation \\(different unknowns\\), not compared with the previous step\\.', 'Uusi yhtälö (eri tuntemattomat), ei verrattu edelliseen askeleeseen.'],
  ['Two numbers in brackets can be a point or one decimal number: not compared\\.', 'Kaksi lukua suluissa voi olla piste tai yksi desimaaliluku: ei verrattu.'],
  ['Right to the digits written here\\. A rounded value is usually written with ≈\\.', 'Oikein tässä kirjoitetulla tarkkuudella. Pyöristetyn arvon edessä on yleensä merkki ≈.'],
  ['A rounded value, not compared with the previous step\\.', 'Pyöristetty arvo, ei verrattu edelliseen askeleeseen.'],
  ['This does not follow from the previous formula as it stands\\. It may be a new thing: then all is well\\.', 'Tämä ei seuraa edellisestä kaavasta sellaisenaan. Se voi olla uusi asia, ja silloin kaikki on kunnossa.'],
  [`${M} is false \\(left ≈ ${N}, right ≈ ${N}\\)\\.`, '$1 ei päde (vasen ≈ $2, oikea ≈ $3).'],
  [`${M} is false for every value\\.`, '$1 ei päde millään arvolla.'],
  [`Could not verify ${M}\\.`, 'Ei voitu varmistaa: $1.'],
  [`${M} and ${M} are not equal as expressions\\.`, 'Lausekkeet $1 ja $2 eivät ole yhtä suuret.'],
  ['The inequality is false\\.', 'Epäyhtälö ei päde.'],
  [`Defines ${M}\\.`, 'Määritelmä: $1.'],
  [`Equation/condition; solution set ${M}\\.`, 'Yhtälö tai ehto; ratkaisujoukko $1.'],
  [`Equation/condition in ${M}\\.`, 'Yhtälö tai ehto, jossa on $1.'],
  ['Read as an equation or a condition\\. The next step is compared with it\\.', 'Luettu yhtälönä tai ehtona. Seuraavaa askelta verrataan siihen.'],
  ['Looks like a rewrite, but the sides are not equal \\(e\\.g\\. for most values\\)\\.', 'Näyttää muokkaukselta, mutta puolet eivät ole yhtä suuret useimmilla arvoilla.'],
  [`Looks like a rewrite, but the sides are not equal \\(e\\.g\\. at ${M}: ${M} vs ${M}\\)\\.`, 'Näyttää muokkaukselta, mutta puolet eivät ole yhtä suuret (esim. kun $1: $2 ja $3).'],
  ['If this line was meant as a simplification, it is wrong\\.', 'Jos rivi oli tarkoitettu sievennykseksi, se on väärin.'],
  ['Expression or computation step; all equalities hold\\.', 'Lauseke tai laskun vaihe; kaikki yhtäsuuruudet pätevät.'],
  ['All equalities in this line hold\\.', 'Kaikki tämän rivin yhtäsuuruudet pätevät.'],
  ['Expression\\.', 'Lauseke.'],
  ['Read together with the line before\\.', 'Luettu yhdessä edellisen rivin kanssa.'],
  ['Read together with the next line\\.', 'Luettu yhdessä seuraavan rivin kanssa.'],
  ['Timed out while checking this step\\.', 'Aika loppui kesken tämän askeleen tarkistuksen.'],
  ['Could not interpret this formula \\([\\s\\S]*\\)\\.', 'Tätä kaavaa ei voitu tulkita.'],
  ['Not checked: the check of this answer ran out of time\\.', 'Ei tarkistettu: vastauksen tarkistusaika loppui.'],
].map(([says, fi]) => [new RegExp(says, 'g'), fi])
export const inFinnish = (message) => FINNISH.reduce((s, [says, fi]) => s.replace(says, fi), String(message ?? ''))

// The marks beside the answer. Formulas in one line of text (or nearer than a mark is high) share one: it has the status that
// needs a look first and says what was said of those. `marks`: { top, status, says }, `high`: the height of a mark.
const FIRST = ['error', 'warn', 'unknown', 'ok']
export function sharedMarks(marks, high) {
  const rows = []
  for (const m of [...marks].sort((a, b) => a.top - b.top)) {
    const row = rows.at(-1)
    if (row && m.top - row.at(-1).top < high) row.push(m)
    else rows.push([m])
  }
  return rows.map((row) => {
    const status = FIRST.find((s) => row.some((m) => m.status === s)) || row[0].status
    return { top: (row[0].top + row.at(-1).top) / 2, status, says: [...new Set(row.filter((m) => m.status === status).map((m) => m.says))].join(' ') }
  })
}
