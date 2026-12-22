/*
 * Desq: \cline, \multicolumn and tidy spaces for \begin{array}, on top of MathJax 2.7 (TeX input, SVG output).
 *
 * MathJax 2 knows \hline and the | of the column list, but its tables can only draw a line through the whole
 * table. The YTL instructions for arrays (synthetic division and other number tables) use \cline{2-7} and
 * \multicolumn{1}{r}{}, which need a line under some columns only, a cell without the column's line, and a cell
 * over several columns. This file adds them:
 *
 *   TeX side   \cline{a-b} and \multicolumn{n}{cols}{content} are read into a note on the table (desq).
 *              Spaces at the edges of a cell of an array, and before \hline, \cline and \multicolumn, are
 *              dropped, as LaTeX does (the editor sends a typed space as "\ ").
 *   SVG side   a table that carries the note is laid out by the function below, which is MathJax's own table
 *              layout with three additions: cells over several columns, lines drawn row by row, and lines under
 *              a range of columns. A table without the note is drawn by MathJax exactly as before.
 *
 * The layout function is derived from MathJax 2.7.9, jax/output/SVG/autoload/mtable.js,
 * Copyright (c) 2011-2020 The MathJax Consortium, licensed under the Apache License, Version 2.0
 * (http://www.apache.org/licenses/LICENSE-2.0). Changes by Desq are marked "Desq:".
 */

MathJax.Hub.Register.StartupHook('TeX Jax Ready', function () {
  var TEX = MathJax.InputJax.TeX
  var MML = MathJax.ElementJax.mml
  var STACKITEM = TEX.Stack.Item

  TEX.Definitions.Add({ macros: { cline: 'DesqCline', multicolumn: 'DesqMulticolumn' } }, null, true)

  var blank = function (item) {
    return !!item && item.type === 'mtext' && /^[\s ]*$/.test(item.data.join(''))
  }
  // a cell that holds nothing but spaces so far counts as empty (so "\\ \hline" works)
  var dropBlanks = function (top) {
    for (var i = 0; i < top.data.length; i++) if (!blank(top.data[i])) return
    top.data = []
  }
  var MAX_COLUMNS = 60

  var HLine = TEX.Parse.prototype.HLine
  var AlignedArray = TEX.Parse.prototype.AlignedArray
  TEX.Parse.Augment({
    HLine: function () {
      var top = this.stack.Top()
      if (top.isa(STACKITEM.array)) dropBlanks(top)
      return HLine.apply(this, arguments)
    },
    AlignedArray: function () {
      var array = AlignedArray.apply(this, arguments)
      array.desqTrim = true
      return array
    },
    DesqCline: function (name) {
      var arg = this.GetArgument(name)
      var top = this.stack.Top()
      if (top.isa(STACKITEM.array)) dropBlanks(top)
      if (!top.isa(STACKITEM.array) || top.data.length) TEX.Error(['Misplaced', 'Misplaced %1', name])
      var m = arg.replace(/\\ /g, '').match(/^\s*(\d+)\s*-\s*(\d+)\s*$/)
      if (!m || +m[1] < 1 || +m[2] < +m[1] || +m[2] > MAX_COLUMNS) TEX.Error(['DesqCline', 'Bad column range for %1', name])
      top.desqClines = top.desqClines || []
      top.desqClines.push({ row: top.table.length, from: +m[1] - 1, to: +m[2] - 1 })
    },
    DesqMulticolumn: function (name) {
      var n = this.GetArgument(name).replace(/\\ /g, '').replace(/\s/g, '')
      var cols = this.GetArgument(name)
      var top = this.stack.Top()
      if (top.isa(STACKITEM.array)) dropBlanks(top)
      if (!top.isa(STACKITEM.array) || top.data.length || top.desqCell) TEX.Error(['Misplaced', 'Misplaced %1', name])
      if (!/^\d+$/.test(n) || +n < 1 || +n > MAX_COLUMNS) TEX.Error(['DesqMulticolumn', 'Bad number of columns for %1', name])
      var align = (cols.match(/[clr]/) || ['c'])[0]
      var content = this.ParseArg(name)
      top = this.stack.Top()
      top.desqCell = {
        span: +n,
        align: { c: 'center', l: 'left', r: 'right' }[align],
        left: /^[^clr]*[|:]/.test(cols),
        right: /[|:][^clr]*$/.test(cols),
      }
      this.Push(content)
    },
  })

  var EndEntry = STACKITEM.array.prototype.EndEntry
  var EndTable = STACKITEM.array.prototype.EndTable
  STACKITEM.array.Augment({
    EndEntry: function () {
      if (this.desqTrim) {
        // Desq: LaTeX ignores the spaces around a cell's content
        while (this.data.length && blank(this.data[0])) this.data.shift()
        while (this.data.length && blank(this.data[this.data.length - 1])) this.data.pop()
      }
      var cell = this.desqCell
      this.desqCell = null
      EndEntry.apply(this, arguments)
      if (!cell) return
      var mtd = this.row[this.row.length - 1]
      mtd.columnalign = cell.align
      mtd.desqCell = cell
      this.desqUsed = true
      // the cells it covers stay in the grid, empty
      for (var i = 1; i < cell.span; i++) this.row.push(MML.mtd().With({ desqCovered: true }))
    },
    EndTable: function () {
      EndTable.apply(this, arguments)
      if (!this.desqUsed && !this.desqClines) return
      // Desq: this table is drawn by the layout below, which also draws its outer lines
      this.arraydef.desq = {
        clines: this.desqClines || [],
        frame: this.frame.slice(0),
        dashed: !!this.frame.dashed,
      }
      this.frame = []
    },
  })
})

MathJax.Hub.Register.StartupHook('SVG mtable Ready', function () {
  var MML = MathJax.ElementJax.mml
  var SVG = MathJax.OutputJax.SVG
  var BBOX = SVG.BBOX
  var standard = MML.mtable.prototype.toSVG

  MML.mtable.Augment({
    toSVG: function () {
      if (!this.desq) return standard.apply(this, arguments)
      this.SVGgetStyles()
      var svg = this.SVG(), scale = this.SVGgetScale(svg)
      if (this.data.length === 0) { this.SVGsaveData(svg); return svg }
      var values = this.getValues('columnalign', 'rowalign', 'columnspacing', 'rowspacing',
                                  'columnwidth', 'equalcolumns', 'equalrows',
                                  'columnlines', 'rowlines', 'frame', 'framespacing',
                                  'align', 'useHeight', 'width', 'side', 'minlabelspacing')
      var desq = this.desq
      var mu = this.SVGgetMu(svg)

      var H = [], D = [], W = [], A = [], C = [], i, j, k, J = -1, m, M, row, cell, HD
      var LH = SVG.FONTDATA.lineH * scale * values.useHeight,
          LD = SVG.FONTDATA.lineD * scale * values.useHeight
      var spans = []   // Desq: cells over several columns {i, j, to}

      //
      //  Create cells and measure columns and rows
      //
      for (i = 0, m = this.data.length; i < m; i++) {
        row = this.data[i]
        A[i] = []; H[i] = LH; D[i] = LD
        for (j = 0, M = row.data.length; j < M; j++) {
          if (W[j] == null) {
            if (j > J) J = j
            C[j] = BBOX.G()
            W[j] = 0
          }
          cell = row.data[j]
          A[i][j] = cell.toSVG()
          if (A[i][j].h > H[i]) H[i] = A[i][j].h
          if (A[i][j].d > D[i]) D[i] = A[i][j].d
          if (cell.desqCell && cell.desqCell.span > 1) {
            // Desq: a cell over several columns does not widen its first column
            spans.push({ i: i, j: j, to: j + cell.desqCell.span - 1 })
          } else if (A[i][j].w > W[j]) W[j] = A[i][j].w
        }
      }
      // Desq: columns that only a wide cell reaches
      for (k = 0; k < spans.length; k++) {
        for (j = J + 1; j <= spans[k].to; j++) { C[j] = BBOX.G(); W[j] = 0 }
        if (spans[k].to > J) J = spans[k].to
      }

      //
      //  Determine spacing and alignment
      //
      var SPLIT = MathJax.Hub.SplitList
      var CSPACE = SPLIT(values.columnspacing),
          RSPACE = SPLIT(values.rowspacing),
          CALIGN = SPLIT(values.columnalign),
          RALIGN = SPLIT(values.rowalign),
          CLINES = SPLIT(values.columnlines),
          RLINES = SPLIT(values.rowlines),
          RCALIGN = []
      for (i = 0, m = CSPACE.length; i < m; i++) CSPACE[i] = SVG.length2em(CSPACE[i], mu)
      for (i = 0, m = RSPACE.length; i < m; i++) RSPACE[i] = SVG.length2em(RSPACE[i], mu)
      while (CSPACE.length < J) CSPACE.push(CSPACE[CSPACE.length - 1])
      while (CALIGN.length <= J) CALIGN.push(CALIGN[CALIGN.length - 1])
      // Desq: columns past the column list have no line (MathJax repeats the last one)
      while (CLINES.length < J) CLINES.push('none')
      while (RSPACE.length < A.length) RSPACE.push(RSPACE[RSPACE.length - 1])
      while (RALIGN.length <= A.length) RALIGN.push(RALIGN[RALIGN.length - 1])
      while (RLINES.length < A.length) RLINES.push('none')
      for (i = 0, m = A.length; i < m; i++) {
        row = this.data[i]; RCALIGN[i] = []
        if (row.rowalign) RALIGN[i] = row.rowalign
        if (row.columnalign) {
          RCALIGN[i] = SPLIT(row.columnalign)
          while (RCALIGN[i].length <= J) RCALIGN[i].push(RCALIGN[i][RCALIGN[i].length - 1])
        }
      }

      if (values.equalrows) {
        var Hm = Math.max.apply(Math, H), Dm = Math.max.apply(Math, D)
        for (i = 0, m = A.length; i < m; i++) { var e = ((Hm + Dm) - (H[i] + D[i])) / 2; H[i] += e; D[i] += e }
      }

      //
      //  Determine array total height
      //
      HD = H[0] + D[A.length - 1]
      for (i = 0, m = A.length - 1; i < m; i++) HD += Math.max(0, D[i] + H[i + 1] + RSPACE[i])

      //
      //  Frame and line sizes. Desq: a table with the note always has lines, so it always gets the room
      //
      var frameSpacing = SPLIT(values.framespacing)
      if (frameSpacing.length != 2) frameSpacing = SPLIT(this.defaults.framespacing)
      var fx = SVG.length2em(frameSpacing[0], mu),
          fy = SVG.length2em(frameSpacing[1], mu),
          fH = HD + 2 * fy, fW

      //
      //  Compute alignment
      //
      var Y, fY, n = ''
      if (typeof values.align !== 'string') values.align = String(values.align)
      var am = values.align.match(/(top|bottom|center|baseline|axis)( +(-?\d+))?/)
      if (am) { n = am[3] || ''; values.align = am[1] } else values.align = this.defaults.align
      if (n !== '') {
        n = parseInt(n)
        if (n < 0) n = A.length + 1 + n
        if (n < 1) n = 1; else if (n > A.length) n = A.length
        Y = 0; fY = -(HD + fy) + H[0]
        for (i = 0, m = n - 1; i < m; i++) {
          var dY = Math.max(0, D[i] + H[i + 1] + RSPACE[i])
          Y += dY; fY += dY
        }
      } else {
        Y = ({
          top: -(H[0] + fy),
          bottom: HD + fy - H[0],
          center: HD / 2 - H[0],
          baseline: HD / 2 - H[0],
          axis: HD / 2 + SVG.TeX.axis_height * scale - H[0],
        })[values.align]
        fY = ({
          top: -(HD + 2 * fy),
          bottom: 0,
          center: -(HD / 2 + fy),
          baseline: -(HD / 2 + fy),
          axis: SVG.TeX.axis_height * scale - HD / 2 - fy,
        })[values.align]
      }

      if (values.equalcolumns) {
        var Wm = Math.max.apply(Math, W)
        for (j = 0; j <= J; j++) W[j] = Wm
      }
      // Desq: a wide cell that needs more room than its columns have widens its last column, as in LaTeX
      for (k = 0; k < spans.length; k++) {
        var s = spans[k], room = 0
        for (j = s.j; j <= s.to; j++) room += W[j] + (j < s.to ? CSPACE[j] : 0)
        if (A[s.i][s.j].w > room) W[s.to] += A[s.i][s.j].w - room
      }

      //
      //  Lay out array columns
      //
      var y = Y, dy, align, rowY = [], late = []
      for (j = 0; j <= J; j++) {
        C[j].w = W[j]
        for (i = 0, m = A.length; i < m; i++) {
          rowY[i] = y
          if (A[i][j]) {
            cell = this.data[i].data[j]
            align = cell.rowalign || this.data[i].rowalign || RALIGN[i]
            dy = ({ top: H[i] - A[i][j].h,
                    bottom: A[i][j].d - D[i],
                    center: ((H[i] - D[i]) - (A[i][j].h - A[i][j].d)) / 2,
                    baseline: 0, axis: 0 })[align] || 0
            align = cell.columnalign || RCALIGN[i][j] || CALIGN[j]
            if (cell.desqCell && cell.desqCell.span > 1) late.push({ i: i, j: j, dy: dy, align: align })
            else C[j].Align(A[i][j], align, 0, y + dy)
          }
          if (i < A.length - 1) y -= Math.max(0, D[i] + H[i + 1] + RSPACE[i])
        }
        y = Y
      }

      //
      //  Place the columns. Desq: the lines come later, row by row
      //
      var lw = 1.5 * SVG.em
      var x = fx - lw / 2, X = []
      for (j = 0; j <= J; j++) {
        X[j] = x
        svg.Add(C[j], x, 0); x += W[j] + (j < J ? CSPACE[j] : 0)
      }
      svg.w = X[J] + W[J] + fx
      fW = svg.w
      // Desq: the cells over several columns
      for (k = 0; k < late.length; k++) {
        var c = late[k], last = Math.min(J, c.j + this.data[c.i].data[c.j].desqCell.span - 1)
        var width = X[last] + W[last] - X[c.j], box = A[c.i][c.j]
        var dx = ({ left: 0, center: (width - box.w) / 2, right: width - box.w })[c.align] || 0
        svg.Add(box, X[c.j] + dx, rowY[c.i] + c.dy)
      }
      svg.w = fW; svg.d = -fY; svg.h = fH + fY

      //
      //  Desq: where the lines go. edgeX(b) is the left side of the upright line after column b
      //  (b = -1 is the table's left side, b = J its right side); edgeY(r) is the bottom of the level line
      //  above row r (r = 0 the top, r = rows the bottom).
      //
      var rows = A.length
      var edgeX = function (b) {
        if (b < 0) return 0
        if (b >= J) return fW - lw
        return X[b] + W[b] + CSPACE[b] / 2
      }
      var edgeY = []
      edgeY[0] = fY + fH - lw
      edgeY[rows] = fY
      y = Y - lw / 2
      for (i = 0; i < rows - 1; i++) {
        dy = Math.max(0, D[i] + H[i + 1] + RSPACE[i])
        edgeY[i + 1] = y - D[i] - (dy - D[i] - H[i + 1]) / 2
        y -= dy
      }
      var has = function (side) { return desq.frame.indexOf(side) >= 0 }
      var outer = desq.dashed ? 'dashed' : 'solid'

      //
      //  Desq: level lines, whole (\hline) and under a range of columns (\cline)
      //
      if (has('top')) svg.Add(BBOX.HLINE(fW, lw, outer), 0, edgeY[0])
      if (has('bottom')) svg.Add(BBOX.HLINE(fW, lw, outer), 0, edgeY[rows])
      for (i = 0; i < rows - 1; i++) {
        if (RLINES[i] !== MML.LINES.NONE && RLINES[i] !== '') svg.Add(BBOX.HLINE(fW, lw, RLINES[i]), 0, edgeY[i + 1])
      }
      for (k = 0; k < desq.clines.length; k++) {
        var cl = desq.clines[k]
        if (cl.from > J || cl.row > rows) continue
        var x1 = edgeX(cl.from - 1), x2 = edgeX(Math.min(cl.to, J)) + lw
        svg.Add(BBOX.HLINE(x2 - x1, lw, 'solid'), x1, edgeY[cl.row])
      }

      //
      //  Desq: upright lines, row by row, so that a \multicolumn cell can leave its line out or add one
      //
      var edge = []   // edge[i][b + 1]: the line after column b in row i
      for (i = 0; i < rows; i++) {
        edge[i] = []
        edge[i][0] = has('left') ? outer : 'none'
        for (j = 0; j < J; j++) edge[i][j + 1] = CLINES[j] || 'none'
        edge[i][J + 1] = has('right') ? outer : 'none'
        row = this.data[i]
        for (j = 0, M = row.data.length; j < M; j++) {
          var dc = row.data[j].desqCell
          if (!dc) continue
          var end = Math.min(J, j + dc.span - 1)
          for (k = j; k < end; k++) edge[i][k + 1] = 'none'
          edge[i][end + 1] = dc.right ? 'solid' : 'none'
          if (dc.left) edge[i][j] = 'solid'
          else if (j === 0) edge[i][0] = 'none'
        }
      }
      for (var b = -1; b <= J; b++) {
        i = 0
        while (i < rows) {
          var style = edge[i][b + 1]
          k = i
          while (k + 1 < rows && edge[k + 1][b + 1] === style) k++
          if (style !== 'none' && style !== '') {
            var top = (i === 0 ? fY + fH : edgeY[i] + lw / 2), bottom = (k === rows - 1 ? fY : edgeY[k + 1] + lw / 2)
            svg.Add(BBOX.VLINE(top - bottom, lw, style), edgeX(b), bottom)
          }
          i = k + 1
        }
      }
      svg.w = fW; svg.d = -fY; svg.h = fH + fY

      //
      //  Finish the table
      //
      svg.Clean()
      this.SVGhandleSpace(svg)
      this.SVGhandleColor(svg)
      this.SVGsaveData(svg)
      return svg
    },
  })
})

MathJax.Ajax.loadComplete('[desq]/desq-array.js')
