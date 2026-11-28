import assert from 'node:assert/strict'
import test from 'node:test'
import {
  braveWordMinimumComplexity,
  selectBraveWords,
} from '../src/shared/braveWords.ts'
import type {
  SceneContent,
  VocabularyWord,
} from '../src/shared/scene.ts'

function vocabularyWord(
  word: string,
  complexityScore: number,
  partOfSpeech = 'noun',
): VocabularyWord {
  return {
    word,
    canonicalForm: word.toLocaleLowerCase(),
    complexityScore,
    definitions: [{
      partOfSpeech,
      meaning: `${word} definition`,
      synonyms: [],
      examples: [`The story used ${word}.`],
    }],
  }
}

function scene(
  vocabulary: VocabularyWord[],
  operatingGrade = 8,
): SceneContent {
  return {
    title: 'A Narrow Line',
    narration:
      'The vessel crossed a breach while Excalibur watched. Armored cannons tracked a vulnerable battlecruiser through the darkness.',
    illustration: {
      skyColor: '#112233',
      groundColor: '#445566',
      accentColor: '#778899',
      timeOfDay: 'night',
      weather: 'clear',
      landmark: 'ocean',
      character: 'explorer',
    },
    vocabulary,
    readingLevel: {
      targetGrade: operatingGrade,
      measuredGrade: operatingGrade,
      educatorEstimatedGrade: operatingGrade,
      operatingGrade,
    },
  }
}

test('uses a grade-relative complexity floor', () => {
  assert.equal(braveWordMinimumComplexity(4), 3)
  assert.equal(braveWordMinimumComplexity(8), 5.5)
  assert.equal(braveWordMinimumComplexity(12), 7)
})

test('excludes basic words and proper names from grade-eight brave words', () => {
  const selected = selectBraveWords(scene([
    vocabularyWord('vessel', 3),
    vocabularyWord('breach', 5),
    vocabularyWord('Excalibur', 8, 'proper noun'),
    vocabularyWord('Armored', 6, 'adjective'),
    vocabularyWord('vulnerable', 6),
    vocabularyWord('battlecruiser', 7),
  ]))
  assert.deepEqual(
    selected.map((word) => word.word),
    ['Armored', 'vulnerable', 'battlecruiser'],
  )
})

test('keeps only the strongest twelve words in narration order', () => {
  const words = Array.from({ length: 15 }, (_, index) =>
    vocabularyWord(`word${index}`, 6 + index / 10),
  )
  const source = scene(words)
  source.narration = words.map((word) => word.word).join(' ')
  const selected = selectBraveWords(source)
  assert.equal(selected.length, 12)
  assert.deepEqual(
    selected.map((word) => word.word),
    words.slice(3).map((word) => word.word),
  )
})
