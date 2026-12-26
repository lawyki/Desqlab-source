/* This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0. If a copy of the MPL was not
 * distributed with this file, You can obtain one at https://mozilla.org/MPL/2.0/. (It is an addition to MathQuill.) */

// Braces with a label for the formula box: \underbrace{…}_{…} and \overbrace{…}^{…}. MathQuill has neither, and an
// unknown command empties the whole box. This function is written into the editor bundle as it is served
// (server/vendor-notice.js withBraces), beside MathQuill's own commands: it only adds names to their list and changes
// none of them. It runs inside the bundle in the browser, so it uses nothing from outside itself.
//
//   - what is selected goes into the brace, and the writing goes on in the label
//   - \underbraceleft is for the __ key (public/texkeys.js): it takes what stands to the left, back to the last = or
//     other relation, or the brace before
//   - in the label two letters in a row begin a word (\text), a letter alone stays a letter of maths: "n terms" is
//     n\ \text{terms}. $ at its start keeps it all maths.
function braces(commands) {
  const L = -1
  const R = 1
  const MathCommand = Object.getPrototypeOf(commands.sqrt.prototype).constructor
  const Text = commands.text
  const OneBlock = MathCommand.extend({ numBlocks: () => 1 })
  const LETTER = /^\p{L}$/u
  const RELATION = /^(?:[=<>:,;]|\\(?:n?eq|ne|leq?|geq?|ll|gg|approx|sim|simeq|cong|equiv|propto|to|mapsto|(?:long|Long)?(?:left|right|leftright|Left|Right|Leftright)arrow|iff|implies|lor|vee|land|wedge|in|subset|subseteq))$/
  const seqOf = (node) => String(node.ctrlSeq || '').trim()

  // one Tab or arrow leads out of the words and out of the label
  const words = (text) => {
    text.moveOutOf = function (dir, cursor, updown) {
      const last = !this[dir]
      Text.prototype.moveOutOf.call(this, dir, cursor, updown)
      if (last && dir === R) cursor.parent.moveOutOf(dir, cursor, updown)
    }
    return text
  }

  function writeLabel(cursor, ch) {
    const plain = !cursor.selection && !cursor[R]
    if (plain && !cursor[L] && (ch === '$' || ch === this.parent.sign)) {
      this.maths = true
      return
    }
    const before = cursor[L]
    if (plain && !this.maths && LETTER.test(ch) && before && LETTER.test(seqOf(before)) && !cursor.isTooDeep()) {
      const text = words(Text())
      text.replaces(seqOf(before) + ch)
      before.deleteTowards(L, cursor)
      text.createLeftOf(cursor.show())
      return
    }
    Object.getPrototypeOf(this).write.call(this, cursor, ch)
  }

  const Brace = MathCommand.extend((_, base) => ({
    init(name, sign) {
      this.sign = sign
      const under = sign === '_'
      const body = '<span class="mq-brace-of"><span class="mq-brace-body">&0</span></span>'
      const label = '<span class="mq-brace-label">&1</span>'
      base.init.call(this, '\\' + name, `<span class="mq-non-leaf mq-brace ${under ? 'mq-underbrace' : 'mq-overbrace'}">${body}${label}</span>`, ['', ' (', ')'])
    },
    finalizeTree() {
      const [body, label] = [this.ends[L], this.ends[R]]
      const [into, out, back] = this.sign === '_' ? ['downInto', 'downOutOf', 'upOutOf'] : ['upInto', 'upOutOf', 'downOutOf']
      this[into] = body[out] = label
      label[back] = body
      label.write = writeLabel
      label.eachChild((node) => void (node instanceof Text && words(node)))
      // Backspace at the start of the label: an empty one takes the brace away and leaves what stood over it
      label.deleteOutOf = function (dir, cursor) {
        if (dir === L && !this.isEmpty()) cursor.insAtRightEnd(body)
        else if (this.isEmpty()) cursor.unwrapGramp()
        else cursor.insRightOf(this.parent)
      }
    },
    latex() {
      const label = this.ends[R].latex()
      return `${this.ctrlSeq}{${this.ends[L].latex() || ' '}}${label ? `${this.sign}{${label}}` : ''}`
    },
    parser() {
      const block = () => base.parser.call(OneBlock())
      const Parser = block().constructor
      return block().then((body) =>
        Parser.optWhitespace.then(Parser.string(this.sign)).then(block()).or(Parser.succeed(null)).map((label) => {
          const first = body.blocks[0]
          this.blocks = [first, label ? label.blocks[0] : first.constructor()]
          first.disown().adopt(this, 0, 0)
          if (label) this.blocks[1].disown()
          this.blocks[1].adopt(this, first, 0)
          return this
        }))
    },
  }))

  // takes what is selected (the first _ has put it into an index by now), or what stands to the left
  const Left = MathCommand.extend({
    init() {},
    replaces(fragment) { this.taken = fragment },
    createLeftOf(cursor) {
      const brace = Brace('underbrace', '_')
      const index = cursor.parent
      let first = null
      let last = null
      if (this.taken) brace.replaces(this.taken)
      else if (index.parent && index.parent.sub === index && !index.isEmpty()) {
        first = index.ends[L]
        last = index.ends[R]
        cursor.insAtLeftEnd(index).unwrapGramp()
      } else {
        while (cursor[L] && seqOf(cursor[L]) === '\\') cursor.insLeftOf(cursor[L]) // spaces stay behind it
        for (let n = cursor[L]; n && !RELATION.test(seqOf(n)) && !(n instanceof Brace); n = n[L]) first = n
        // the sign after another brace, and spaces, stay in front
        const after = (n) => seqOf(n) === '\\' || (n[L] instanceof Brace && /^(?:[+-]|\\(?:pm|mp|cdot|times))$/.test(seqOf(n))) || (n[L] && seqOf(n[L]) === '\\' && /^[+-]$/.test(seqOf(n)) && behindBrace(n))
        const behindBrace = (n) => {
          let k = n[L]
          while (k && seqOf(k) === '\\') k = k[L]
          return k instanceof Brace
        }
        while (first && after(first)) first = first === cursor[L] ? null : first[R]
        last = cursor[L]
      }
      if (first) {
        cursor.insRightOf(last).startSelection()
        cursor.insLeftOf(first).select()
        brace.replaces(cursor.replaceSelection())
      }
      brace.createLeftOf(cursor.show())
    },
  })

  commands.underbrace = () => Brace('underbrace', '_')
  commands.overbrace = () => Brace('overbrace', '^')
  commands.underbraceleft = () => Left()
}

module.exports = { braces }
