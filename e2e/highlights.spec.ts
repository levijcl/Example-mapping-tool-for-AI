import { test } from './fixtures';
import { TheBoard, TheHighlights, TheQuestions, TheRules } from './domain/questions';
import {
  AddQuestion,
  AddRule,
  ClickTheBoardTitle,
  ClickTheCard,
  CreateBoard,
  DeleteRule,
  FocusTheCard,
  HoverOverTheCard,
  LetTimePass,
  MoveExample,
  OpenBoard,
  OpenTheApp,
  PressTheKey,
  ResolveQuestion,
  RewordRule,
  RewriteTheStory,
  StartRewordingTheRule,
  TypeAndSave,
} from './domain/tasks';

test.beforeEach(async ({ human }) => {
  await human.attemptsTo(OpenTheApp());
});

test('AI changes stay highlighted until the human clicks each card', async ({ human, ai }) => {
  await ai.attemptsTo(CreateBoard('Highlights stay'));
  await human.sees(TheBoard.title()).toBe('Highlights stay');
  await ai.attemptsTo(AddRule('Rule A', { examples: ['Example 1'] }), AddQuestion('Question 1'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Example 1', 'Question 1']);

  await human.attemptsTo(LetTimePass(3000), HoverOverTheCard('Rule A'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Example 1', 'Question 1']);

  await human.attemptsTo(ClickTheCard('Example 1'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Question 1']);

  // Next round of AI changes: unclicked cards stay lit, clicked ones light up again
  await ai.attemptsTo(AddRule('Rule B'), MoveExample('Example 1').toTheRule('Rule B'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Rule B', 'Example 1', 'Question 1']);
});

test('dragging a card or using its buttons clears only that card', async ({ human, ai }) => {
  await ai.attemptsTo(CreateBoard('Highlights drag and buttons'));
  await human.sees(TheBoard.title()).toBe('Highlights drag and buttons');
  await ai.attemptsTo(
    AddRule('Rule A', { examples: ['Example 1', 'Example 2'] }),
    AddRule('Rule B'),
    AddQuestion('Question 1'),
    AddQuestion('Question 2'),
  );
  await human
    .sees(TheHighlights.all())
    .toEqual(['Rule A', 'Example 1', 'Example 2', 'Rule B', 'Question 1', 'Question 2']);

  await human.attemptsTo(MoveExample('Example 1').toTheRule('Rule B'));
  await human.sees(TheRules.examplesOf('Rule B')).toEqual(['Example 1']);
  await human.attemptsTo(ResolveQuestion('Question 1'));
  await human.sees(TheQuestions.resolved()).toEqual(['Question 1']);
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Example 2', 'Rule B', 'Question 2']);
});

test('the keyboard clears a card with Enter, but not by moving focus', async ({ human, ai }) => {
  await ai.attemptsTo(CreateBoard('Highlights keyboard'));
  await human.sees(TheBoard.title()).toBe('Highlights keyboard');
  await ai.attemptsTo(AddRule('Rule A'), AddRule('Rule B'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Rule B']);

  await human.attemptsTo(FocusTheCard('Rule A'), PressTheKey('Tab'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Rule B']);

  await human.attemptsTo(FocusTheCard('Rule A'), PressTheKey('Enter'), PressTheKey('Escape'));
  await human.sees(TheRules.all()).toEqual(['Rule A', 'Rule B']);
  await human.sees(TheHighlights.all()).toEqual(['Rule B']);
});

test('highlights survive switching boards', async ({ human, ai }) => {
  await ai.attemptsTo(CreateBoard('Highlights other board'));
  await human.sees(TheBoard.title()).toBe('Highlights other board');
  await ai.attemptsTo(CreateBoard('Highlights switching'));
  await human.sees(TheBoard.title()).toBe('Highlights switching');
  await ai.attemptsTo(AddRule('Rule A'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A']);

  await human.attemptsTo(OpenBoard('Highlights other board'));
  await human.sees(TheBoard.title()).toBe('Highlights other board');
  await human.attemptsTo(OpenBoard('Highlights switching'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A']);
});

test('an AI change to the card being edited is still highlighted after saving', async ({
  human,
  ai,
}) => {
  await ai.attemptsTo(CreateBoard('Highlights while editing'));
  await human.sees(TheBoard.title()).toBe('Highlights while editing');
  await ai.attemptsTo(AddRule('Rule A'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A']);
  await human.attemptsTo(StartRewordingTheRule('Rule A'));

  // The question arrives later, so seeing it means the rule change has arrived too
  await ai.attemptsTo(RewordRule('Rule A').to('Rule by AI'), AddQuestion('Question 1'));
  await human.sees(TheQuestions.open()).toEqual(['Question 1']);

  await human.attemptsTo(TypeAndSave('Rule by human'));
  await human.sees(TheHighlights.all()).toEqual(['Rule by human', 'Question 1']);
});

test('cards the AI resolves stay highlighted, and deleting one leaves the rest', async ({
  human,
  ai,
}) => {
  await ai.attemptsTo(CreateBoard('Highlights resolve and delete'));
  await human.sees(TheBoard.title()).toBe('Highlights resolve and delete');
  await ai.attemptsTo(AddRule('Rule A'), AddRule('Rule B'), AddQuestion('Question 1'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Rule B', 'Question 1']);

  await ai.attemptsTo(ResolveQuestion('Question 1'), DeleteRule('Rule A'));
  await human.sees(TheQuestions.resolved()).toEqual(['Question 1']);
  await human.sees(TheHighlights.all()).toEqual(['Rule B', 'Question 1']);
});

test('the board title and story light up and clear together', async ({ human, ai }) => {
  await ai.attemptsTo(CreateBoard('Highlights title'));
  await human.sees(TheBoard.title()).toBe('Highlights title');
  await ai.attemptsTo(RewriteTheStory('Story 1'), AddRule('Rule A'));
  await human.sees(TheHighlights.all()).toEqual(['Highlights title', 'Story 1', 'Rule A']);
  await human.attemptsTo(ClickTheBoardTitle(), PressTheKey('Escape'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A']);

  await ai.attemptsTo(RewriteTheStory('Story 2'));
  await human.sees(TheHighlights.all()).toEqual(['Highlights title', 'Story 2', 'Rule A']);
  await human.attemptsTo(ClickTheCard('Story 2'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A']);
});
