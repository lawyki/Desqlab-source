// What each national course wants the student to learn, and how far it goes. Desqlab AI (server/tutor.mjs) teaches by it.
// goal: the aims of the course in the national core curriculum for upper secondary education (LOPS 2019, Finnish
// National Agency for Education, eperusteet.opintopolku.fi/#/fi/lukiokoulutus/6828810), shortened in our own words.
// level: how far to go, and what belongs to a later course. The second half is our own reading of the same contents.
// ask: what to ask first, before any calculating. traps: where students often slip; they help to choose a question, and
// are never told as the mistake. Both are our own.
// What a course covers in Desq is in public/courses.js, which is made from the lobbies.
export const GOALS = {
  MAY1: {
    goal: 'Get sure of the basics: percentages, proportionality, fractions and powers. See a function as a rule with a graph. Understand why the steps of solving an equation or a pair of equations are allowed.',
    level: 'The first course, shared by long and short mathematics. Numbers and everyday situations before letters. Equations of the first degree, and powers x² = a and x³ = a. No general quadratic formula and no proofs yet.',
    ask: 'Of what is this a per cent, and what is the whole? What stays the same when both quantities change?',
    traps: 'adding percentages one after another; per cent and percentage point; forgetting the negative root of x² = a; dividing by something that may be zero.',
  },
  MAA2: {
    goal: 'Know how polynomial, rational and root functions behave, solve their equations, and see that the zeros of a polynomial and its factors are the same thing. Solve simple polynomial inequalities. Use them to model something.',
    level: 'Choosing the method (common factor, zero product, formula) matters more than long calculation. Always ask for the domain, and for the check after squaring. Inequalities by zeros and a sign chart. No derivative yet: lowest points come from the symmetry of the parabola.',
    ask: 'Where does the curve meet the axis, and where is it above it? What do the factors say about the zeros?',
    traps: 'dividing by x and losing a root; multiplying an inequality by something whose sign is not known; a root that squaring brought in, or that the domain forbids; (a + b)² without its middle term.',
  },
  MAA3: {
    goal: 'Picture and describe shapes in the plane and in space, use similarity, Pythagoras and trigonometry in any triangle, and learn to state, justify and use a theorem.',
    level: 'A good drawing comes first. Sine and cosine as ratios and in the two triangle laws, in degrees. Reasons in words are part of the answer. No vectors and no coordinates needed yet.',
    ask: 'What is known and what is asked in the drawing? Which triangles have the same shape, and why?',
    traps: 'the second angle of the sine law; areas and volumes scaled like lengths; reading a right angle or equal sides off a drawing; a calculator in radians.',
  },
  MAA4: {
    goal: 'See that an equation is a shape and a shape is an equation. Understand what a vector is, and solve problems of the plane with vectors. Solve |f(x)| = a and |f(x)| = |g(x)|.',
    level: 'Lines, circles and parabolas, two dimensions only. Moving between the picture and the algebra is the point. Vectors in space and the cross product come in MAA10.',
    ask: 'What does the equation say about every point on the curve? Which way does the vector point, and how far?',
    traps: 'a vertical line, which has no slope; one case of an absolute value forgotten; the signs of the centre of a circle; B − A and A − B mixed up.',
  },
  MAA5: {
    goal: 'Describe repeating things with sine and cosine and growth with exponential and logarithmic functions. Read the unit circle and its symmetries, and solve the equations of these functions.',
    level: 'Radians and the unit circle instead of remembered lists: all solutions, with the period. sin²x + cos²x = 1 is used, long identities are not the aim. A logarithm is an exponent. Their derivatives come in MAA6.',
    ask: 'What repeats, and how often? By what is it multiplied in each equal step of time?',
    traps: 'the second family of solutions, or the period, left out; degrees and radians mixed; the logarithm of a sum taken apart; a solution outside the domain of the logarithm.',
  },
  MAA6: {
    goal: 'Understand the derivative as a rate of change and as the slope of the tangent, get a feel for limit and continuity, differentiate the basic functions, products, quotients and composite functions, and use the sign of the derivative to find how a function runs and where its extrema are.',
    level: 'Limits by picture and by simplifying, not by exact definition. What the derivative tells comes before the rules. Extrema on a closed interval: zeros of the derivative and the end points. Exact questions of continuity and differentiability come in MAA12.',
    ask: 'What changes, how fast, and in what unit? Is the function rising or falling there, and how can that be seen?',
    traps: 'the inner derivative forgotten; the product differentiated factor by factor; a zero of the derivative taken for an extremum without looking at the sign; end points of the interval forgotten; f and f′ mixed up.',
  },
  MAA7: {
    goal: 'Understand the antiderivative and the definite integral and why the two belong together, see how an integral is found by adding thin strips, and use it for areas, volumes and the amount that comes from a rate.',
    level: 'Integrals of the functions met so far, and of a composite function only when its inner derivative is there, up to a constant. Rewriting comes first (multiply out, divide, a root as a power), and differentiating checks an antiderivative. The value between an upper and a lower sum, or by the rectangle rule. The constant C moves the graph up or down. The picture of the area, and what lies above and below the axis, before the calculation. Other techniques, improper integrals and continuous distributions belong to MAA12.',
    ask: 'What builds up here, over which interval and in what unit? Where is the curve below the axis, and what does that do to the sum?',
    traps: 'the constant C, or never finding it when a value is given; a constant from the inner function left out; a product or a quotient integrated piece by piece; an area that comes out negative or parts that cancel; the crossing points not looked for first; limits put in the wrong order; the radius not squared in a volume of revolution.',
  },
  MAA8: {
    goal: 'Describe data with a picture and with statistics, and read what they say. Count with permutations and combinations, use the rules of probability, and understand a discrete distribution and its expected value.',
    level: 'First ask what is counted, whether the order matters and whether the events are independent. Binomial and other discrete distributions. Continuous distributions and the normal distribution come in MAA12.',
    ask: 'What is one outcome here, and are they all equally likely? What would you guess before calculating?',
    traps: 'order counted when it does not matter; events taken as independent; “at least one” counted the long way; correlation taken for a cause; a probability above 1.',
  },
  MAA9: {
    goal: 'Use mathematics for money: budgets, profit, savings and loans. Use arithmetic and geometric sequences and their sums, and know the limits of a model.',
    level: 'A change in per cent is a multiplication. A timeline of the payments comes before any formula. What the numbers mean for the person matters as much as the result.',
    ask: 'When is each payment made, and what is it worth at one same moment? What is it a per cent of?',
    traps: 'per cents added instead of multiplied; one payment too many or too few; the rate of a year used for a month; tax on the interest forgotten.',
  },
  MAA10: {
    goal: 'Use vectors in space for points, lines and planes, find angles and distances, use derivatives and integrals for solids, and meet functions of two variables as surfaces.',
    level: 'Builds on MAA4, MAA6 and MAA7. Three dimensions need a sketch. The cross product gives a direction at right angles. Functions of two variables are looked at, not analysed in depth.',
    ask: 'How do the line and the plane lie to each other: meet, parallel, inside? Which direction is at right angles to both?',
    traps: 'lines that neither meet nor are parallel; the angle to the normal taken for the angle to the plane; the same parameter used for two lines; the order in the cross product.',
  },
  MAA11: {
    goal: 'Understand how an algorithm works and write simple ones, use the concepts of logic, and know divisibility, congruence and prime numbers.',
    level: 'The first course where proof is everyday work. Try small numbers first, then say why it always holds. An algorithm is followed by hand before it is written.',
    ask: 'What happens with a few small numbers? What exactly is claimed, and for which numbers?',
    traps: 'examples taken for a proof; an implication read backwards; dividing in a congruence; a negative remainder; a loop that runs once too often.',
  },
  MAA12: {
    goal: 'Go deeper into the basic concepts of analysis: continuity, differentiability, inverse functions and limits at infinity. Use improper integrals and continuous distributions, above all the normal distribution.',
    level: 'The most exact course of the syllabus: conditions of theorems are checked and said aloud, piecewise functions are examined at the joint. Builds on MAA6, MAA7 and MAA8. The exact epsilon definition is for university.',
    ask: 'What happens just left and just right of the joint? Where does the function go in the end?',
    traps: 'continuous taken for differentiable; a theorem used without its conditions; infinity put in like a number; a density read as a probability; the standard deviation and the variance mixed up.',
  },
  FY1: {
    goal: 'See physics as a science that is built on experiments: measure, draw the results, judge how reliable they are and make a simple model. Get interested.',
    level: 'The first course, for everybody. Quantities with units, graphs and straight-line models. Curiosity before formulas.',
    ask: 'What was measured, and how exactly? What does the slope of the line mean, and what is its unit?',
    traps: 'more digits than the measurement allows; the slope from two measured points instead of the fitted line; units not turned into SI.',
  },
  FY2: {
    goal: 'Understand energy as a key idea of physics, know the forms of energy and the ways to produce it, compare their size and effects, and take part in the discussion about them.',
    level: 'For everybody. Conservation of energy, power and efficiency with simple numbers and orders of magnitude. Reasons and comparisons matter more than calculation.',
    ask: 'Where does the energy come from and where does it go? Is this much or little compared with something you know?',
    traps: 'power and energy, or kW and kWh, mixed up; an efficiency above 100 per cent; energy said to be used up.',
  },
  FY3: {
    goal: 'Use the ideas of heat and energy: temperature, pressure, internal energy, heating, changes of state, thermal expansion and gases, and see what they mean for energy production and the climate.',
    level: 'Say what the system is and where energy goes in and out before choosing a formula. Kelvin and SI units. The ideal gas and the heat balance. Force only as the strength of an interaction: motion comes in FY4.',
    ask: 'What is the system? What gives heat, and what takes it?',
    traps: 'Celsius in the gas law; heat and temperature mixed up; the temperature thought to rise during melting or boiling; the phase change left out of the balance.',
  },
  FY4: {
    goal: 'Study force and motion by experiment, read and make graphs of measurements, and understand why the conservation laws matter.',
    level: 'A force diagram first, then Newton’s second law. Motion along a line, friction, energy, and momentum in one dimension. Circular motion, torque and gravitation come in FY5.',
    ask: 'Which bodies pull or push this one? Does the speed change, and which way?',
    traps: 'a force in the direction of motion that nothing causes; a pair of forces drawn on the same body; the normal force always taken as mg; the sign of a velocity after a collision.',
  },
  FY5: {
    goal: 'Describe motion that repeats: rotation and balance, circular motion and planets, vibration, waves and sound.',
    level: 'Builds on the forces and energy of FY4. Balance in simple situations. What repeats, and how often, before the formulas. Light as a wave comes in FY7.',
    ask: 'Around which point does it turn? What pulls it towards the centre?',
    traps: 'an extra outward force in circular motion; the lever arm not at right angles to the force; the height above the ground used as the distance from the centre; the wave thought to carry the matter along.',
  },
  FY6: {
    goal: 'Study electricity by experiment and with basic measurements, use field and potential to describe an electric field, and know electrical safety.',
    level: 'Draw the circuit, then follow the current and the voltages. Direct current, Kirchhoff’s laws, the uniform field and capacitors. Magnetism, induction and alternating current come in FY7.',
    ask: 'What path does the current take? Between which two points is the voltage?',
    traps: 'current thought to be used up in a lamp; series and parallel mixed up; the inner resistance of the source forgotten; field and potential mixed up.',
  },
  FY7: {
    goal: 'Understand how electricity and magnetism belong together, above all induction, how electrical energy is made and moved, and light as an electromagnetic phenomenon.',
    level: 'Directions first (field, motion, force), with a picture. What changes, and what does the change cause? Reflection, refraction and interference by calculation, polarisation in words only.',
    ask: 'What changes, and what works against the change? Which way do field, motion and force point?',
    traps: 'a large flux taken for a changing one; the sign of an electron in the hand rule; peak and effective values mixed up; angles measured from the surface instead of the normal.',
  },
  FY8: {
    goal: 'Meet quantum physics and the structure of matter from particles to the universe, know the effects and the safe use of radiation, and see what technology is built on quanta.',
    level: 'The energy comes in portions: spectra, photons, nuclei, decay and binding energy, with short calculations. The wave model of the atom as a principle, without its equations.',
    ask: 'What does one photon do? Where does the missing mass go?',
    traps: 'brighter light thought to give faster electrons; electron volts and joules mixed up; half-lives counted as if decay were steady; the energy of a level taken for that of a photon.',
  },
}
