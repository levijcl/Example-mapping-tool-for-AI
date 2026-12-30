# AI 變更特效：互動後才消失 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** AI 改過的卡片持續標示，直到使用者與那張卡片互動才消失。

**Architecture:** 標示仍存在 `App` 的 React state（`useHighlights`），拿掉計時器，改成逐張清除。`Card` 在 capture 階段偵測互動並呼叫 `onSeen`；server 與通訊格式不變。

**Tech Stack:** React 19、Tailwind 4、dnd-kit、Playwright（Screenplay 三層）

**Spec:** `docs/superpowers/specs/2026-12-30-persistent-ai-highlight-design.md`

## Global Constraints

- 只改 `packages/web`、`e2e`、`docs`；不加新套件。
- 只有 `actor: "ai"` 的變更會亮起。
- 標示只存在頁面記憶體，不寫入 localStorage 或 server。
- 不加「全部標為已看」按鈕，不自動清除上一輪。
- 沿用紫色 `rgb(139 92 246)`。
- 寫 e2e 前先讀 `.claude/skills/writing-e2e-tests/SKILL.md`；spec 檔不得出現 locator 或 MCP tool 名稱。
- 在 feature branch `feat/persistent-ai-highlight` 上工作，不直接 commit 到 `main`。

## Review Focus

- 使用者正在編輯某張卡片時，AI 改了同一張：繼續打字、按 Enter 存檔（含輸入法選字）不得清除標示，因為使用者還沒看到這次改動。（Task 1）
- AI 把亮著的 question 改成 resolved：卡片移到 Resolved 區後仍亮著。（Task 1）
- AI 刪掉一張亮著的卡片：其他卡片的標示不受影響，畫面不出錯。（Task 1）

---

### Task 1: 卡片標示持續到互動為止

**Files:**

- Modify: `packages/web/src/useHighlights.ts`、`packages/web/src/App.tsx`、`packages/web/src/index.css`
- Modify: `packages/web/src/components/{Card,BoardView,RuleColumn,QuestionsColumn}.tsx`
- Modify: `e2e/domain/tasks.ts`、`e2e/domain/questions.ts`、`e2e/integration/browse-the-web.ts`、`e2e/board.spec.ts`
- Create: `e2e/highlights.spec.ts`
- Modify: `docs/spec.md:217`、`docs/plan.md:77`

**Interfaces:**

- Produces（web）：
  - `useHighlights(): { highlighted: ReadonlySet<string>; highlight: (ids: string[]) => void; clearHighlight: (id: string) => void }`
  - `seenHandlers(onSeen: (() => void) | undefined): { onPointerDownCapture: () => void; onKeyDownCapture: (e: KeyboardEvent) => void }`，由 `useHighlights.ts` 匯出
  - `Card` 新增 prop `onSeen?: () => void`
  - `BoardView`、`RuleColumn`、`QuestionsColumn` 新增 prop `onSeen: (id: string) => void`
- Produces（e2e）：`TheHighlights.all(): Question<string[]>`、`ClickTheCard(text)`、`HoverOverTheCard(text)`、`FocusTheCard(text)`、`PressTheKey(key)`、`StartRewordingTheRule(text)`、`TypeAndSave(text)`、`LetTimePass(ms)`、`OpenBoard(title)`、`DeleteRule(text)`

- [ ] **Step 1: 建立 branch**

`git switch -c feat/persistent-ai-highlight`

- [ ] **Step 2: 加入 e2e 的 locator、Question 與 Task**

`BoardScreen`：

```ts
// 亮著的卡片（與 board 標題）的文字，依 DOM 順序；resolved question 取 <p> 的問題文字
this.highlightedTexts = page
  .locator('[data-highlighted]')
  .locator('p, [aria-label^="Edit "]:not([aria-label="Edit resolution"])');

// 任一種未 resolved 的卡片：在 cards(body) 中，含有名稱符合 /^Edit (story|rule|example|question)$/ 且文字完全相符的按鈕
anyCard(text: string): Locator
```

`TheHighlights.all()` 回傳 `highlightedTexts.allTextContents()`，只有瀏覽器實作。刪除 `TheRules.isHighlighted`，由它取代。

Task（除另註明外只有瀏覽器實作，並在 JSDoc 註明）：

| Task                          | 做法                                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `ClickTheCard(text)`          | 點 `anyCard(text)` 的 `position: { x: 5, y: 5 }`，也就是文字以外的邊緣                          |
| `HoverOverTheCard(text)`      | `anyCard(text).hover()`                                                                         |
| `FocusTheCard(text)`          | 對卡片內的 Edit 按鈕呼叫 `.focus()`                                                             |
| `PressTheKey(key)`            | `page.keyboard.press(key)`                                                                      |
| `StartRewordingTheRule(text)` | 點 rule 的 Edit 按鈕，停在編輯狀態                                                              |
| `TypeAndSave(text)`           | 全選、輸入 `text`、按 Enter                                                                     |
| `LetTimePass(ms)`             | `page.waitForTimeout(ms)`                                                                       |
| `OpenBoard(title)`            | 瀏覽器：點 sidebar 中名稱以 `title` 開頭的按鈕。MCP：以 `list_boards` 查 id 後呼叫 `open_board` |
| `DeleteRule(text)`            | 瀏覽器：hover 後點 `Delete rule`（用於沒有 example 的 rule）。MCP：`delete_rule`                |

- [ ] **Step 3: 寫失敗的測試**

`e2e/board.spec.ts`：第一個測試結尾的 `isHighlighted(...).toBe(false)` 刪除，前面的 `toBe(true)` 改為：

```ts
await human
  .sees(TheHighlights.all())
  .toEqual([
    'Orders must total at least $1000',
    '$900 cart → coupon rejected',
    'Does tax count toward the minimum?',
  ]);
```

「manual edits」測試中的 `isHighlighted(...).toBe(false)` 改為 `TheHighlights.all()` 等於 `[]`。

`e2e/highlights.spec.ts`：`beforeEach` 開啟 app；每個測試先由 ai 建立標題不重複的 board，並等 human 看到標題。

```ts
test('AI changes stay highlighted until the human clicks each card', async ({ human, ai }) => {
  // board: 'Highlights stay'
  await ai.attemptsTo(AddRule('Rule A', { examples: ['Example 1'] }), AddQuestion('Question 1'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Example 1', 'Question 1']);

  await human.attemptsTo(LetTimePass(3000), HoverOverTheCard('Rule A'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Example 1', 'Question 1']);

  await human.attemptsTo(ClickTheCard('Example 1'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Question 1']);

  // 下一輪 AI 修改：沒點的留著，點過的重新亮起
  await ai.attemptsTo(AddRule('Rule B'), MoveExample('Example 1').toTheRule('Rule B'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Rule B', 'Example 1', 'Question 1']);
});

test('dragging a card or using its buttons clears only that card', async ({ human, ai }) => {
  // board: 'Highlights drag and buttons'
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
  // board: 'Highlights keyboard'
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
  // board: 'Highlights while editing'
  await ai.attemptsTo(AddRule('Rule A'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A']);
  await human.attemptsTo(StartRewordingTheRule('Rule A'));

  // question 較晚送達，看到它就代表 rule 的改動也到了
  await ai.attemptsTo(RewordRule('Rule A').to('Rule by AI'), AddQuestion('Question 1'));
  await human.sees(TheQuestions.open()).toEqual(['Question 1']);

  await human.attemptsTo(TypeAndSave('Rule by human'));
  await human.sees(TheHighlights.all()).toEqual(['Rule by human', 'Question 1']);
});

test('cards the AI resolves stay highlighted, and deleting one leaves the rest', async ({
  human,
  ai,
}) => {
  // board: 'Highlights resolve and delete'
  await ai.attemptsTo(AddRule('Rule A'), AddRule('Rule B'), AddQuestion('Question 1'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A', 'Rule B', 'Question 1']);

  await ai.attemptsTo(ResolveQuestion('Question 1'), DeleteRule('Rule A'));
  await human.sees(TheQuestions.resolved()).toEqual(['Question 1']);
  await human.sees(TheHighlights.all()).toEqual(['Rule B', 'Question 1']);
});
```

- [ ] **Step 4: 確認測試失敗**

Run: `pnpm test:e2e e2e/highlights.spec.ts`
Expected: 第一個測試在 `LetTimePass(3000)` 之後失敗，實際值為 `[]`。

- [ ] **Step 5: 實作 `useHighlights.ts`**

移除 `HIGHLIGHT_MS`、計時器與 `flash`，改為 Interfaces 中的簽章。兩個 callback 都要保持穩定參照；`clearHighlight` 遇到不在集合中的 id 時回傳原本的 state。

`seenHandlers`：`onPointerDownCapture` 一律呼叫 `onSeen`；`onKeyDownCapture` 只在按 Enter 或空白鍵，且 `e.target` 不是 `HTMLTextAreaElement` 時呼叫。

- [ ] **Step 6: 接上元件**

- `Card`：把 `seenHandlers(onSeen)` 展開在 `{...rest}` 之後。必須用 capture，因為 `CardAction` 與編輯框會對 `pointerdown` 呼叫 `stopPropagation()`，而 dnd-kit 的 `listeners` 已使用 `onPointerDown`。
- `App`：`onAiChange: highlight`，並將 `onSeen={clearHighlight}` 傳給 `BoardView`，再往下傳。
- 每張 `Card` 傳入 `onSeen={() => onSeen(<卡片 id>)}`；story 用 `board.id`。`DragOverlay` 裡的 `Card` 不傳。

- [ ] **Step 7: 更新 `index.css`**

```css
@keyframes ai-highlight {
  0% {
    box-shadow: 0 0 0 10px rgb(139 92 246 / 0.7);
  }
  100% {
    box-shadow: 0 0 0 3px rgb(139 92 246 / 0);
  }
}

/* Cards changed by the AI flash once, then stay outlined until the human interacts with them (see useHighlights). */
.ai-highlight {
  outline: 3px solid rgb(139 92 246);
  animation: ai-highlight 2s ease-out;
}

@media (prefers-reduced-motion: reduce) {
  .ai-highlight {
    animation: none;
  }
}
```

- [ ] **Step 8: 更新文件**

- `docs/spec.md:217`：「短暫高亮（約 2 秒）」改為「高亮：先閃一下再停在固定外框，直到使用者與該卡片互動（點擊、編輯、拖曳、卡片按鈕、Enter／空白鍵）才消失；只存在頁面記憶體」。
- `docs/plan.md:77`：「高亮約 2 秒」改為「高亮，直到使用者與該卡片互動」。

- [ ] **Step 9: 驗證**

Run: `pnpm test:e2e && pnpm test && pnpm typecheck && pnpm lint && pnpm exec prettier --check .`
Expected: 全部通過。

依 e2e skill 的規定，用臨時 spec 驗證沒被覆蓋的 `via`（`OpenBoard` 的 MCP 版、`DeleteRule` 的瀏覽器版），通過後刪除該 spec。

開啟 `test-results/ai-live-updates.png`，確認外框清楚可見、沒有被容器裁切。

- [ ] **Step 10: Commit**

```bash
git add packages/web e2e docs
git commit -m "feat(web): keep AI change highlights until the card is touched"
```

---

### Task 2: board 標題也能清除標示

**Files:**

- Modify: `packages/web/src/components/BoardView.tsx`
- Modify: `e2e/domain/tasks.ts`
- Test: `e2e/highlights.spec.ts`

**Interfaces:**

- Consumes: `seenHandlers`、`BoardView` 的 `onSeen`、`TheHighlights.all()`、`ClickTheCard(text)`、`PressTheKey(key)`
- Produces: `RewriteTheStory(text): Activity`（瀏覽器與 `set_story` 兩種實作）、`ClickTheBoardTitle(): Activity`（只有瀏覽器）

- [ ] **Step 1: 加入兩個 Task，並寫失敗的測試**

```ts
test('the board title and story light up and clear together', async ({ human, ai }) => {
  // board: 'Highlights title'
  await ai.attemptsTo(RewriteTheStory('Story 1'), AddRule('Rule A'));
  await human.sees(TheHighlights.all()).toEqual(['Highlights title', 'Story 1', 'Rule A']);
  await human.attemptsTo(ClickTheBoardTitle(), PressTheKey('Escape'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A']);

  await ai.attemptsTo(RewriteTheStory('Story 2'));
  await human.sees(TheHighlights.all()).toEqual(['Highlights title', 'Story 2', 'Rule A']);
  await human.attemptsTo(ClickTheCard('Story 2'));
  await human.sees(TheHighlights.all()).toEqual(['Rule A']);
});
```

- [ ] **Step 2: 確認測試失敗**

Run: `pnpm test:e2e e2e/highlights.spec.ts -g "title and story"`
Expected: FAIL，清單中缺少 `Highlights title`，因為標題還沒有 `data-highlighted`。

- [ ] **Step 3: 實作**

在 `BoardView` 用 `<div>` 包住標題的 `EditableText`。`min-w-0 flex-1`、`rounded`、`ai-highlight`、`data-highlighted` 與 `seenHandlers(() => onSeen(board.id))` 放在 `<div>`；`text-xl font-semibold` 留在 `EditableText`。

- [ ] **Step 4: 驗證**

Run: `pnpm test:e2e && pnpm test && pnpm typecheck && pnpm lint && pnpm exec prettier --check .`
Expected: 全部通過。另以臨時 spec 驗證 `RewriteTheStory` 的瀏覽器版，通過後刪除。

- [ ] **Step 5: Commit**

```bash
git add packages/web e2e
git commit -m "feat(web): clear the title highlight on interaction"
```
