import { PreTrainedTokenizer } from '@huggingface/transformers'
import { describe, expect, it } from 'vitest'
import { bertTokenOffsets, splitSemanticSources } from './semanticPassages'

const tokenizer = new PreTrainedTokenizer({
  normalizer: { type: 'BertNormalizer', clean_text: true, handle_chinese_chars: true, lowercase: false },
  pre_tokenizer: { type: 'BertPreTokenizer' },
  post_processor: null,
  decoder: null,
  model: {
    type: 'WordPiece',
    unk_token: '[UNK]',
    continuing_subword_prefix: '##',
    vocab: { '[UNK]': 0, '[MASK]': 1, 'Cidade': 2, '##la': 3, 'São': 4, '中': 5, '!': 6, 'rio': 7 },
  },
  added_tokens: [{ id: 1, content: '[MASK]', special: true }],
}, {})

const offsets = (text: string) => bertTokenOffsets(tokenizer, text)

describe('trechos do modelo semântico', () => {
  it('preserva acentos, WordPieces, tokens especiais e posições UTF-16', () => {
    const text = ' Cidad\u0000ela! São🏰中[MASK]rio '
    const positions = offsets(text)
    expect(positions.map(({ start, end }) => text.slice(start, end))).toEqual([
      'Cidad\u0000e', 'la', '!', 'São🏰', '中', '[MASK]', 'rio',
    ])
    expect(positions).toHaveLength(tokenizer.tokenize(text).length)
  })

  it('reduz o contexto, preserva a ordem das origens e conserva a sobreposição', () => {
    const longParagraph = Array.from({ length: 250 }, () => 'rio')
    const context = Array.from({ length: 100 }, () => 'São').join(' ')
    const passages = [...splitSemanticSources([
      { text: 'São\n\nCidade', context: '' },
      { text: longParagraph.join(' '), context },
    ], offsets, 510)]

    expect(passages.map(({ sourceIndex }) => sourceIndex)).toEqual([0, 1, 1])
    expect(passages[0]).toEqual({ sourceIndex: 0, text: 'São\n\nCidade', input: 'São\n\nCidade' })
    expect(offsets(passages[1].text)).toHaveLength(240)
    expect(offsets(passages[1].input)).toHaveLength(240 + 96)
    expect(offsets(passages[2].text)).toHaveLength(250 - 240 + 32)
  })
})
