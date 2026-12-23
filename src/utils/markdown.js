/** 轻量 markdown 渲染：先整体转义，再只插入自己的标签，模型输出无法注入 HTML。 */
export function renderMarkdown(source) {
  const esc = s => String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

  const inline = text => {
    const codes = []
    let out = text.replace(/`([^`]+)`/g, (_, c) => {
      codes.push(c)
      return `\u0000${codes.length - 1}\u0000`
    })
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    out = out.replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>')
    out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`)
    return out
  }

  const lines = esc(source).replace(/\r\n?/g, '\n').split('\n')
  const out = []
  let paragraph = []
  let listType = null
  let listItems = []
  let listStart = 1
  let inCode = false
  let codeLines = []

  const flushParagraph = () => {
    if (paragraph.length) {
      out.push(`<p>${paragraph.map(inline).join('<br>')}</p>`)
      paragraph = []
    }
  }

  const flushList = () => {
    if (!listType) return
    const tag = listType === 'ol' ? 'ol' : 'ul'
    const start = tag === 'ol' && listStart !== 1 ? ` start="${listStart}"` : ''
    out.push(`<${tag}${start}>${listItems.map(item => `<li>${inline(item)}</li>`).join('')}</${tag}>`)
    listType = null
    listItems = []
    listStart = 1
  }

  const flushAll = () => {
    flushParagraph()
    flushList()
  }

  const isTableSeparator = line =>
    /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line)

  const splitRow = line => {
    let text = line.trim()
    if (text.startsWith('|')) text = text.slice(1)
    if (text.endsWith('|')) text = text.slice(0, -1)
    return text.split('|').map(cell => cell.trim())
  }

  const cellAlign = cell => {
    const left = cell.startsWith(':')
    const right = cell.endsWith(':')
    if (left && right) return 'center'
    if (right) return 'right'
    return ''
  }

  const renderTable = (header, aligns, rows) => {
    const alignAttr = index => (aligns[index] ? ` style="text-align:${aligns[index]}"` : '')
    const head = header.map((cell, i) => `<th${alignAttr(i)}>${inline(cell)}</th>`).join('')
    const body = rows.map(row => {
      const cells = header.map((_, i) => `<td${alignAttr(i)}>${inline(row[i] || '')}</td>`).join('')
      return `<tr>${cells}</tr>`
    }).join('')
    return `<div class="md-table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*```/.test(line)) {
      flushAll()
      if (inCode) {
        out.push(`<pre><code>${codeLines.join('\n')}</code></pre>`)
        codeLines = []
        inCode = false
      } else {
        inCode = true
      }
      continue
    }
    if (inCode) {
      codeLines.push(line)
      continue
    }
    const heading = line.match(/^\s*(#{1,4})\s+(.*)$/)
    if (heading) {
      flushAll()
      const level = Math.min(heading[1].length + 1, 4)
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`)
      continue
    }
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      flushAll()
      const header = splitRow(line)
      const aligns = splitRow(lines[i + 1]).map(cellAlign)
      const rows = []
      let j = i + 2
      while (j < lines.length && lines[j].trim() && lines[j].includes('|')) {
        rows.push(splitRow(lines[j]))
        j++
      }
      out.push(renderTable(header, aligns, rows))
      i = j - 1
      continue
    }
    if (/^\s*[-*_]\s*([-*_]\s*){2,}$/.test(line)) {
      flushAll()
      out.push('<hr>')
      continue
    }
    const quote = line.match(/^\s*>\s?(.*)$/)
    if (quote) {
      flushAll()
      const quoted = [quote[1]]
      let j = i + 1
      while (j < lines.length) {
        const next = lines[j].match(/^\s*>\s?(.*)$/)
        if (!next) break
        quoted.push(next[1])
        j++
      }
      out.push(`<blockquote>${quoted.map(inline).join('<br>')}</blockquote>`)
      i = j - 1
      continue
    }
    const bullet = line.match(/^\s*[-*+]\s+(.*)$/)
    if (bullet) {
      flushParagraph()
      if (listType !== 'ul') flushList()
      listType = 'ul'
      listItems.push(bullet[1])
      continue
    }
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/)
    if (numbered) {
      flushParagraph()
      if (listType !== 'ol') {
        flushList()
        listStart = Number(numbered[1])
      }
      listType = 'ol'
      listItems.push(numbered[2])
      continue
    }
    if (!line.trim()) {
      flushAll()
      continue
    }
    flushList()
    paragraph.push(line)
  }
  if (inCode) out.push(`<pre><code>${codeLines.join('\n')}</code></pre>`)
  flushAll()
  return out.join('')
}
