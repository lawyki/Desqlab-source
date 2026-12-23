// What each national course wants the student to learn, and how far it goes. Desqlab AI (server/tutor.mjs) teaches by it.
// goal: the aims of the course in the national core curriculum for upper secondary education (LOPS 2019, Finnish
// National Agency for Education, eperusteet.opintopolku.fi/#/fi/lukiokoulutus/6828810), shortened in our own words.
// level: how far to go, and what belongs to a later course. The second half is our own reading of the same contents.
// What a course covers in Desq is in public/courses.js, which is made from the lobbies.
export const GOALS = {
  MAY1: {
    goal: 'Get sure of the basics: percentages, proportionality, fractions and powers. See a function as a rule with a graph. Understand why the steps of solving an equation or a pair of equations are allowed.',
    level: 'The first course, shared by long and short mathematics. Numbers and everyday situations before letters. Equations of the first degree, and powers x² = a and x³ = a. No general quadratic formula and no proofs yet.',
  },
  MAA2: {
    goal: 'Know how polynomial, rational and root functions behave, solve their equations, and see that the zeros of a polynomial and its factors are the same thing. Solve simple polynomial inequalities. Use them to model something.',
    level: 'Choosing the method (common factor, zero product, formula) matters more than long calculation. Always ask for the domain, and for the check after squaring. Inequalities by zeros and a sign chart. No derivative yet: lowest points come from the symmetry of the parabola.',
  },
  MAA3: {
    goal: 'Picture and describe shapes in the plane and in space, use similarity, Pythagoras and trigonometry in any triangle, and learn to state, justify and use a theorem.',
    level: 'A good drawing comes first. Sine and cosine as ratios and in the two triangle laws, in degrees. Reasons in words are part of the answer. No vectors and no coordinates needed yet.',
  },
  MAA4: {
    goal: 'See that an equation is a shape and a shape is an equation. Understand what a vector is, and solve problems of the plane with vectors. Solve |f(x)| = a and |f(x)| = |g(x)|.',
    level: 'Lines, circles and parabolas, two dimensions only. Moving between the picture and the algebra is the point. Vectors in space and the cross product come in MAA10.',
  },
  MAA5: {
    goal: 'Describe repeating things with sine and cosine and growth with exponential and logarithmic functions. Read the unit circle and its symmetries, and solve the equations of these functions.',
    level: 'Radians and the unit circle instead of remembered lists: all solutions, with the period. sin²x + cos²x = 1 is used, long identities are not the aim. A logarithm is an exponent. Their derivatives come in MAA6.',
  },
  MAA6: {
    goal: 'Understand the derivative as a rate of change and as the slope of the tangent, get a feel for limit and continuity, differentiate the basic functions, products, quotients and composite functions, and use the sign of the derivative to find how a function runs and where its extrema are.',
    level: 'Limits by picture and by simplifying, not by exact definition. What the derivative tells comes before the rules. Extrema on a closed interval: zeros of the derivative and the end points. Exact questions of continuity and differentiability come in MAA12.',
  },
  MAA7: {
    goal: 'Understand the antiderivative and the definite integral, how the integral is an area found by adding thin strips, and use it for areas and volumes.',
    level: 'Integrals of the basic functions and of a composite function whose inner derivative is there. The picture of the area, and what lies above and below the axis, before the calculation. Improper integrals come in MAA12.',
  },
  MAA8: {
    goal: 'Describe data with a picture and with statistics, and read what they say. Count with permutations and combinations, use the rules of probability, and understand a discrete distribution and its expected value.',
    level: 'First ask what is counted, whether the order matters and whether the events are independent. Binomial and other discrete distributions. Continuous distributions and the normal distribution come in MAA12.',
  },
  MAA9: {
    goal: 'Use mathematics for money: budgets, profit, savings and loans. Use arithmetic and geometric sequences and their sums, and know the limits of a model.',
    level: 'A change in per cent is a multiplication. A timeline of the payments comes before any formula. What the numbers mean for the person matters as much as the result.',
  },
  MAA10: {
    goal: 'Use vectors in space for points, lines and planes, find angles and distances, use derivatives and integrals for solids, and meet functions of two variables as surfaces.',
    level: 'Builds on MAA4, MAA6 and MAA7. Three dimensions need a sketch. The cross product gives a direction at right angles. Functions of two variables are looked at, not analysed in depth.',
  },
  MAA11: {
    goal: 'Understand how an algorithm works and write simple ones, use the concepts of logic, and know divisibility, congruence and prime numbers.',
    level: 'The first course where proof is everyday work. Try small numbers first, then say why it always holds. An algorithm is followed by hand before it is written.',
  },
  MAA12: {
    goal: 'Go deeper into the basic concepts of analysis: continuity, differentiability, inverse functions and limits at infinity. Use improper integrals and continuous distributions, above all the normal distribution.',
    level: 'The most exact course of the syllabus: conditions of theorems are checked and said aloud, piecewise functions are examined at the joint. Builds on MAA6, MAA7 and MAA8. The exact epsilon definition is for university.',
  },
  FY1: {
    goal: 'See physics as a science that is built on experiments: measure, draw the results, judge how reliable they are and make a simple model. Get interested.',
    level: 'The first course, for everybody. Quantities with units, graphs and straight-line models. Curiosity before formulas.',
  },
  FY2: {
    goal: 'Understand energy as a key idea of physics, know the forms of energy and the ways to produce it, compare their size and effects, and take part in the discussion about them.',
    level: 'For everybody. Conservation of energy, power and efficiency with simple numbers and orders of magnitude. Reasons and comparisons matter more than calculation.',
  },
  FY3: {
    goal: 'Use the ideas of heat and energy: temperature, pressure, internal energy, heating, changes of state, thermal expansion and gases, and see what they mean for energy production and the climate.',
    level: 'Say what the system is and where energy goes in and out before choosing a formula. Kelvin and SI units. The ideal gas and the heat balance. Force only as the strength of an interaction: motion comes in FY4.',
  },
  FY4: {
    goal: 'Study force and motion by experiment, read and make graphs of measurements, and understand why the conservation laws matter.',
    level: 'A force diagram first, then Newton’s second law. Motion along a line, friction, energy, and momentum in one dimension. Circular motion, torque and gravitation come in FY5.',
  },
  FY5: {
    goal: 'Describe motion that repeats: rotation and balance, circular motion and planets, vibration, waves and sound.',
    level: 'Builds on the forces and energy of FY4. Balance in simple situations. What repeats, and how often, before the formulas. Light as a wave comes in FY7.',
  },
  FY6: {
    goal: 'Study electricity by experiment and with basic measurements, use field and potential to describe an electric field, and know electrical safety.',
    level: 'Draw the circuit, then follow the current and the voltages. Direct current, Kirchhoff’s laws, the uniform field and capacitors. Magnetism, induction and alternating current come in FY7.',
  },
  FY7: {
    goal: 'Understand how electricity and magnetism belong together, above all induction, how electrical energy is made and moved, and light as an electromagnetic phenomenon.',
    level: 'Directions first (field, motion, force), with a picture. What changes, and what does the change cause? Reflection, refraction and interference by calculation, polarisation in words only.',
  },
  FY8: {
    goal: 'Meet quantum physics and the structure of matter from particles to the universe, know the effects and the safe use of radiation, and see what technology is built on quanta.',
    level: 'The energy comes in portions: spectra, photons, nuclei, decay and binding energy, with short calculations. The wave model of the atom as a principle, without its equations.',
  },
}
