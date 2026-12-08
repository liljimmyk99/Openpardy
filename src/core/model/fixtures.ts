// Sample data for tests and previews (Macpardy `MacpardyBoard.sample`, `Team.sampleTeams`).

import type { IdGenerator } from '../util/ids'
import type { OpenpardyBoard } from './board'
import { makeQuestion } from './question'
import { makeTeam, type Team } from './team'

const SAMPLE_VALUES = [200, 400, 600, 800, 1000]

const SAMPLE_CATEGORIES: readonly (readonly [string, readonly string[], readonly string[]])[] = [
  [
    'Science',
    [
      'The closest star to Earth.',
      'This planet has the Great Red Spot.',
      'The force that keeps planets in orbit.',
      'This element has the symbol Au.',
      'The study of living organisms.',
    ],
    [
      'What is the Sun?',
      'What is Jupiter?',
      'What is gravity?',
      'What is gold?',
      'What is biology?',
    ],
  ],
  [
    'History',
    [
      'This 1776 document declared American independence.',
      'The ancient Egyptian writing system.',
      'This wall divided Berlin from 1961 to 1989.',
      'The first president of the United States.',
      'This empire was ruled from Rome.',
    ],
    [
      'What is the Declaration of Independence?',
      'What are hieroglyphics?',
      'What is the Berlin Wall?',
      'Who is George Washington?',
      'What is the Roman Empire?',
    ],
  ],
  [
    'Literature',
    [
      "Shakespeare's star-crossed lovers from Verona.",
      'The author of "1984".',
      'This detective lives at 221B Baker Street.',
      'The author of "Pride and Prejudice".',
      "This epic poem tells of Odysseus's journey home.",
    ],
    [
      'Who are Romeo and Juliet?',
      'Who is George Orwell?',
      'Who is Sherlock Holmes?',
      'Who is Jane Austen?',
      'What is the Odyssey?',
    ],
  ],
  [
    'Geography',
    [
      'The longest river in the world.',
      'The capital of France.',
      'This mountain range separates Europe and Asia.',
      'The largest ocean on Earth.',
      'This country is both a continent and a nation.',
    ],
    [
      'What is the Nile?',
      'What is Paris?',
      'What are the Urals?',
      'What is the Pacific?',
      'What is Australia?',
    ],
  ],
  [
    'Pop Culture',
    [
      'This 1997 film featured Jack and Rose on the Titanic.',
      'The streaming service known for "Stranger Things".',
      'This singer performed "Shake It Off".',
      'The wizarding school Harry Potter attends.',
      'This franchise features lightsabers and the Force.',
    ],
    [
      'What is Titanic?',
      'What is Netflix?',
      'Who is Taylor Swift?',
      'What is Hogwarts?',
      'What is Star Wars?',
    ],
  ],
  [
    'Think Music',
    [
      'This instrument has 88 keys.',
      'The Beatles were from this city.',
      'This note follows sol in the scale.',
      'The composer of the "Moonlight Sonata".',
      'This genre originated in New Orleans in the early 1900s.',
    ],
    ['What is a piano?', 'What is Liverpool?', 'What is la?', 'Who is Beethoven?', 'What is jazz?'],
  ],
]

/** A full round-1 board of six categories with five clues each, ids from `newId`. */
export function sampleBoard(newId: IdGenerator): OpenpardyBoard {
  return {
    id: newId(),
    title: 'Round 1',
    round: 'openpardy',
    categories: SAMPLE_CATEGORIES.map(([title, clues, responses]) => ({
      id: newId(),
      title,
      questions: SAMPLE_VALUES.map((value, index) =>
        makeQuestion({
          id: newId(),
          value,
          clue: clues[index] ?? '',
          response: responses[index] ?? '',
        }),
      ),
    })),
  }
}

export function sampleTeams(newId: IdGenerator): Team[] {
  return [
    makeTeam({ id: newId(), name: 'Blue Team', score: 2400, color: 'blue' }),
    makeTeam({ id: newId(), name: 'Red Team', score: 1800, color: 'red' }),
    makeTeam({ id: newId(), name: 'Green Team', score: 600, color: 'green' }),
  ]
}
