/*
 * Desq: every formula starts from the same MathJax, whatever the formula before it said.
 *
 * MathJax was made for one page by one author: a \def, \newcommand, \let or \newenvironment in one formula holds for
 * every formula after it. Here one MathJax draws the formulas of everybody, and a drawn formula is kept for a year at
 * the edge and in browsers, so one address with \def\frac... in it would change everybody's fractions. This file
 * takes back, before each formula is read:
 *
 *   - the commands and environments the formula before defined (a definition still works inside its own formula);
 *   - the sizes and fonts it gave to single characters with \unicode;
 *   - its \label names.
 *
 * And nothing outlives a formula on purpose: \gdef is \def, \global, \begingroup and \endgroup do nothing (the
 * extension behind them would put its own bookkeeping in the place of this one), and neither does \require (what a
 * command needs loads by itself; what only loads by name, color, brings settings that stay behind).
 */
MathJax.Hub.Register.StartupHook('TeX Jax Ready', function () {
  var TEX = MathJax.InputJax.TeX
  var DEFS = TEX.Definitions
  var undo = []

  // every user definition goes through these two (extensions/TeX/newcommand.js); the value it hides is noted first
  var note = function (table, set) {
    return function (name, value) {
      undo.push([table, name, Object.prototype.hasOwnProperty.call(DEFS[table], name) ? [DEFS[table][name]] : null])
      return set.call(this, name, value)
    }
  }
  var P = TEX.Parse.prototype
  TEX.Parse.Augment({
    setDef: note('macros', P.setDef),
    setEnv: note('environment', P.setEnv),
    DesqRequire: function (name) {
      this.GetArgument(name)
    },
    DesqNothing: function () {},
  })
  // after autoload-all, which names an extension for some of these
  MathJax.Hub.Register.StartupHook('TeX autoload-all Ready', function () {
    DEFS.Add({ macros: { require: 'DesqRequire', gdef: 'MacroDef', global: 'DesqNothing', begingroup: 'DesqNothing', endgroup: 'DesqNothing' } }, null, false)
  })

  // the first filter of a formula; a formula that waits for an extension is read again from the start, clean too
  TEX.prefilterHooks.Add(function () {
    while (undo.length) {
      var u = undo.pop()
      if (u[2]) DEFS[u[0]][u[1]] = u[2][0]
      else delete DEFS[u[0]][u[1]]
    }
    var chars = (MathJax.Extension['TeX/unicode'] || {}).unicode
    for (var n in chars) delete chars[n]
    var ams = MathJax.Extension['TeX/AMSmath']
    if (ams) {
      ams.labels = {}
      ams.eqlabels = {}
    }
  }, 1)

  MathJax.Hub.Startup.signal.Post('TeX desq-fresh Ready')
})

MathJax.Ajax.loadComplete('[desq]/desq-fresh.js')
