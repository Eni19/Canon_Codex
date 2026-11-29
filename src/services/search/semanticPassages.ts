import type { PreTrainedTokenizer } from '@huggingface/transformers'
import type { SemanticEncoderSource } from './browserSemanticModel'

type TokenOffset = { start: number; end: number }
type TokenOffsets = (text: string) => TokenOffset[]

const targetTokens = 240
const overlapTokens = 32
const contextTokens = 96

// Transformers.js v3 exposes WordPiece tokens without source offsets. The cased BERT
// normalizer acts on each code point independently, so we can keep a map to the original text.
export function bertTokenOffsets(tokenizer: PreTrainedTokenizer, text: string): TokenOffset[] {
  const offsets: TokenOffset[] = []
  let sectionStart = 0
  for (const section of tokenizer.added_tokens_splitter.split(text)) {
    const sectionEnd = sectionStart + section.length
    if (tokenizer.added_tokens_map.has(section)) {
      offsets.push({ start: sectionStart, end: sectionEnd })
    } else {
      const original: TokenOffset[] = []
      const normalizedParts: string[] = []
      let start = sectionStart
      for (const character of section) {
        const end = start + character.length
        const part = tokenizer.normalizer.normalize(character)
        normalizedParts.push(part)
        for (let i = 0; i < part.length; i++) original.push({ start, end })
        start = end
      }
      const normalized = normalizedParts.join('')
      let nextWord = 0
      for (const word of tokenizer.pre_tokenizer.pre_tokenize_text(normalized)) {
        let position = normalized.indexOf(word, nextWord)
        nextWord = position + word.length
        for (const token of tokenizer.model.encode([word])) {
          const length = token === tokenizer.model.unk_token
            ? word.length
            : token.startsWith('##') ? token.length - 2 : token.length
          offsets.push({ start: original[position].start, end: original[position + length - 1].end })
          position += length
        }
      }
    }
    sectionStart = sectionEnd
  }
  return offsets
}

function shorten(offsets: TokenOffsets, text: string, budget: number) {
  if (budget <= 0) return ''
  const positions = offsets(text)
  return positions.length <= budget ? text.trim() : text.slice(0, positions[budget - 1].end).trimEnd()
}

function* passages(offsets: TokenOffsets, text: string, budget: number) {
  let pending: string[] = []
  let pendingTokens = 0
  for (const rawParagraph of text.trim().split(/\n[^\S\n]*\n+/)) {
    const paragraph = rawParagraph.trim()
    const positions = offsets(paragraph)
    const size = positions.length
    if (!size) continue
    if (pending.length && pendingTokens + size > budget) {
      yield pending.join('\n\n')
      pending = []
      pendingTokens = 0
    }
    if (size <= budget) {
      pending.push(paragraph)
      pendingTokens += size
      continue
    }
    const overlap = Math.min(overlapTokens, Math.floor(budget / 4))
    let start = 0
    while (start < size) {
      let end = Math.min(size, start + budget)
      let passage = paragraph.slice(positions[start].start, positions[end - 1].end).trim()
      // A window that starts inside a WordPiece may tokenize differently as a standalone input.
      while (end > start + 1 && offsets(passage).length > budget) {
        end--
        passage = paragraph.slice(positions[start].start, positions[end - 1].end).trim()
      }
      if (passage) yield passage
      if (end === size) break
      start = Math.max(start + 1, end - overlap)
    }
  }
  if (pending.length) yield pending.join('\n\n')
}

export function* splitSemanticSources(sources: SemanticEncoderSource[], offsets: TokenOffsets, capacity: number) {
  for (const [sourceIndex, source] of sources.entries()) {
    const context = shorten(offsets, source.context, Math.min(contextTokens, Math.floor(capacity / 4)))
    const budget = Math.min(targetTokens, capacity - offsets(context).length - 4)
    if (budget < 1) throw new Error('Model sequence limit is too small')
    for (const text of passages(offsets, source.text, budget)) {
      const input = context ? `${context}\n\n${text}` : text
      if (offsets(input).length > capacity) throw new Error('Passage exceeds model sequence limit')
      yield { sourceIndex, text, input }
    }
  }
}
