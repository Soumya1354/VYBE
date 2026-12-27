import { Chess } from 'chess.js';
import { v4 as uuidv4 } from 'uuid';
import type { GamePlayer, GameRoomRecord, GameType } from '../types/index.js';
import { db } from '../db/store.js';

const LUDO_COLORS = ['violet', 'cyan', 'emerald', 'amber'];
const LUDO_STARTS: Record<number, number> = { 0: 0, 1: 13, 2: 26, 3: 39 };
const LUDO_SAFE_SQUARES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const TRUTHS = [
  'What is the funniest bug you shipped or wrote right before a deadline?',
  'Which subject do you secretly enjoy the most and pretend to hate?',
  'What is your most unconventional late-night study habit?',
  'Who in this group would survive longest in a zombie apocalypse — and why?',
  'What is the most tabs you have ever had open in your browser while debugging?',
  'If you could skip one exam permanently, which one would it be?',
  'What is the weirdest dream you ever had about code or exams?',
];

const DARES = [
  'Explain recursion to the group using only food metaphors in 20 seconds.',
  'Type a 2-line poem about pointers or SQL joins in the room chat.',
  'Rename your custom status to "Powered by Chai & Semicolons" for 10 minutes.',
  'Pitch a ridiculous startup idea in one sentence.',
  'Give a genuine compliment to the player right before you in the list.',
  'Recite the OSI model layers backwards (or admit defeat and laugh)!',
  'Say a tongue twister on voice call without laughing.',
];

const WYR_QUESTIONS = [
  { a: 'Debug 1000 lines of undocumented C++', b: 'Give a live keynote with 1% laptop battery' },
  { a: 'Have instant photographic memory for exams', b: 'Type error-free code at 200 WPM' },
  { a: 'Never use dark mode again', b: 'Never use keyboard shortcuts again' },
  { a: 'Time-travel to fix one past exam', b: 'See the exact question paper for next week' },
  { a: 'Always have super-fast Wi-Fi but noisy room', b: 'Dead silent library but 2 Mbps internet' },
  { a: 'Master AI & ML instantly', b: 'Master Systems & Distributed Security instantly' },
  { a: 'Only eat ramen for a week of hackathons', b: 'No caffeine during finals week' },
];

const QUICK_QUIZ_BANK = [
  { q: 'Which protocol operates at the Transport Layer and guarantees ordered delivery?', options: ['UDP', 'TCP', 'IP', 'ARP'], a: 1 },
  { q: 'What is the average time complexity of lookup in a well-sized Hash Table?', options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'], a: 0 },
  { q: 'Which normal form eliminates transitive dependencies?', options: ['1NF', '2NF', '3NF', '4NF'], a: 2 },
  { q: 'Which planet in our solar system rotates on its side (tilt ~98°)?', options: ['Mars', 'Saturn', 'Uranus', 'Neptune'], a: 2 },
  { q: 'Which algorithm finds the Minimum Spanning Tree greedily by edge weight?', options: ['Kruskal’s', 'Dijkstra’s', 'Floyd-Warshall', 'Bellman-Ford'], a: 0 },
  { q: 'HTTP status code 429 indicates what?', options: ['Unauthorized', 'Not Found', 'Too Many Requests', 'Bad Gateway'], a: 2 },
  { q: 'Which data structure follows LIFO (Last In, First Out)?', options: ['Queue', 'Stack', 'Heap', 'Trie'], a: 1 },
  { q: 'In cryptography, AES-GCM provides both confidentiality and what?', options: ['Compression', 'Authentication (Integrity)', 'Key Exchange', 'Steganography'], a: 1 },
];

const WORD_BANK = [
  { word: 'ALGORITHM', category: 'CS', hint: 'Step-by-step problem solving procedure' },
  { word: 'RECURSION', category: 'CS', hint: 'A function calling itself' },
  { word: 'DATABASE', category: 'DBMS', hint: 'Structured collection of persistent data' },
  { word: 'ENCRYPTION', category: 'Security', hint: 'Turning plaintext into ciphertext' },
  { word: 'COMPILER', category: 'Systems', hint: 'Translates source code into machine code' },
  { word: 'DEADLOCK', category: 'OS', hint: 'Processes waiting forever for each other' },
  { word: 'PROTOCOL', category: 'Networks', hint: 'Rules governing communication' },
  { word: 'BINARY', category: 'Math', hint: 'Base-2 number system' },
  { word: 'QUANTUM', category: 'Science', hint: 'Physics of subatomic energy packets' },
  { word: 'GALAXY', category: 'Space', hint: 'Massive system of stars bound by gravity' },
];

const PICTIONARY_WORDS = [
  'ROCKET', 'HEADPHONES', 'LAPTOP', 'VOLCANO', 'BICYCLE', 'LIGHTHOUSE', 'OCTOPUS', 'GUITAR',
  'SATELLITE', 'COFFEE', 'RAINBOW', 'COMPASS', 'CASTLE', 'TELESCOPE', 'KEYBOARD', 'PIZZA',
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

type UnoCard = { id: string; color: 'red' | 'yellow' | 'green' | 'blue' | 'wild'; value: string };

function buildUnoDeck(): UnoCard[] {
  const colors: Array<'red' | 'yellow' | 'green' | 'blue'> = ['red', 'yellow', 'green', 'blue'];
  const deck: UnoCard[] = [];
  for (const c of colors) {
    deck.push({ id: uuidv4(), color: c, value: '0' });
    for (let n = 1; n <= 9; n++) {
      deck.push({ id: uuidv4(), color: c, value: String(n) });
      deck.push({ id: uuidv4(), color: c, value: String(n) });
    }
    for (const action of ['SKIP', 'REV', '+2']) {
      deck.push({ id: uuidv4(), color: c, value: action });
      deck.push({ id: uuidv4(), color: c, value: action });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: uuidv4(), color: 'wild', value: 'WILD' });
    deck.push({ id: uuidv4(), color: 'wild', value: '+4' });
  }
  return shuffle(deck);
}

export function getGameMeta(gameType: GameType) {
  const map: Record<GameType, { maxPlayers: number; label: string }> = {
    tictactoe: { maxPlayers: 8, label: 'Tic-Tac-Toe Arena' },
    chess: { maxPlayers: 2, label: 'Chess' },
    ludo: { maxPlayers: 4, label: 'Ludo' },
    uno: { maxPlayers: 6, label: 'NOVA Cards' },
    truth_or_dare: { maxPlayers: 12, label: 'Truth or Dare' },
    would_you_rather: { maxPlayers: 12, label: 'Would You Rather' },
    quick_quiz: { maxPlayers: 12, label: 'Quick Quiz' },
    guess_word: { maxPlayers: 10, label: 'Guess the Word' },
    pictionary: { maxPlayers: 10, label: 'Pictionary' },
    rps: { maxPlayers: 8, label: 'Rock Paper Scissors' },
  };
  return map[gameType];
}

export function initializeGameState(gameType: GameType, players: GamePlayer[]): Record<string, any> {
  const now = new Date().toISOString();
  switch (gameType) {
    case 'tictactoe':
      return {
        board: Array(9).fill(null),
        xPlayerId: players[0]?.userId || null,
        oPlayerId: players[1]?.userId || null,
        turn: 'X',
        winnerSymbol: null,
        isDraw: false,
        round: 1,
        queueIds: players.slice(2).map((p) => p.userId),
      };
    case 'chess': {
      const chess = new Chess();
      return {
        fen: chess.fen(),
        whiteId: players[0]?.userId || null,
        blackId: players[1]?.userId || null,
        moves: [],
        lastMove: null,
        statusText: 'White to move',
        inCheck: false,
        turn: 'w',
      };
    }
    case 'ludo': {
      const tokens: Record<string, number[]> = {};
      players.forEach((p, idx) => {
        p.color = LUDO_COLORS[idx % LUDO_COLORS.length];
        tokens[p.userId] = [-1, -1, -1, -1]; // -1 = yard, 0..50 = steps, 51..56 = home lane, 57 = finished
      });
      return {
        turnIndex: 0,
        lastRoll: null,
        mustRoll: true,
        tokens,
        extraTurn: false,
        updatedAt: now,
      };
    }
    case 'uno': {
      let deck = buildUnoDeck();
      const hands: Record<string, UnoCard[]> = {};
      for (const p of players) {
        hands[p.userId] = deck.splice(0, 7);
      }
      // Pick non-wild starting card
      const startIdx = deck.findIndex((c) => c.color !== 'wild' && /^\d$/.test(c.value));
      const topCard = deck.splice(Math.max(startIdx, 0), 1)[0];
      return {
        deck,
        discard: [topCard],
        activeColor: topCard.color,
        hands,
        turnIndex: 0,
        direction: 1,
        novaCalled: {},
        pendingDraw: 0,
      };
    }
    case 'truth_or_dare':
      return {
        turnIndex: 0,
        mode: null,
        currentPrompt: null,
        usedPrompts: [],
        round: 1,
      };
    case 'would_you_rather':
      return {
        questionIndex: 0,
        question: WYR_QUESTIONS[0],
        votes: {},
        revealed: false,
      };
    case 'quick_quiz':
      return {
        questions: shuffle(QUICK_QUIZ_BANK).slice(0, 6),
        currentIndex: 0,
        answers: {},
        revealed: false,
        startedAt: now,
      };
    case 'guess_word': {
      const pick = WORD_BANK[Math.floor(Math.random() * WORD_BANK.length)];
      return {
        word: pick.word,
        category: pick.category,
        hint: pick.hint,
        guessed: [],
        wrongCount: 0,
        maxWrong: 6,
        round: 1,
        solvedBy: null,
      };
    }
    case 'pictionary': {
      const secret = PICTIONARY_WORDS[Math.floor(Math.random() * PICTIONARY_WORDS.length)];
      return {
        drawerIndex: 0,
        drawerId: players[0]?.userId || null,
        secretWord: secret,
        strokes: [],
        guesses: [],
        round: 1,
        roundEndsAt: new Date(Date.now() + 75_000).toISOString(),
        roundWinnerId: null,
      };
    }
    case 'rps':
      return {
        round: 1,
        choices: {},
        revealed: false,
        lastSummary: null,
        targetScore: 3,
      };
  }
}

export function finishRoom(room: GameRoomRecord, winner: GamePlayer | null) {
  room.status = 'finished';
  room.winnerId = winner?.userId || null;
  room.winnerName = winner?.displayName || (winner ? 'Winner' : 'Draw');
  room.updatedAt = new Date().toISOString();

  for (const p of room.players) {
    const u = db.data.users.find((x) => x.id === p.userId);
    if (u) {
      u.stats.gamesPlayed += 1;
      if (winner && u.id === winner.userId) u.stats.gamesWon += 1;
    }
  }
  db.data.gameHistory.unshift({
    id: uuidv4(),
    roomCode: room.code,
    gameType: room.gameType,
    players: room.players.map((p) => ({ userId: p.userId, displayName: p.displayName, score: p.score })),
    winnerId: room.winnerId,
    winnerName: room.winnerName,
    finishedAt: room.updatedAt,
  });
  if (db.data.gameHistory.length > 200) {
    db.data.gameHistory = db.data.gameHistory.slice(0, 200);
  }
  db.save();
}

function logHistory(room: GameRoomRecord, message: string) {
  room.history.unshift({ message, at: new Date().toISOString() });
  if (room.history.length > 30) room.history = room.history.slice(0, 30);
}

/**
 * Redact private per-player information (UNO hands, Pictionary secret word, RPS hidden choices)
 * before sending room state to a specific user.
 */
export function sanitizeRoomForUser(room: GameRoomRecord, viewerId: string) {
  const clone: GameRoomRecord = JSON.parse(JSON.stringify(room));
  if (clone.gameType === 'uno' && clone.state?.hands) {
    const handCounts: Record<string, number> = {};
    for (const [uid, cards] of Object.entries(clone.state.hands)) {
      handCounts[uid] = (cards as unknown[]).length;
    }
    clone.state.handCounts = handCounts;
    clone.state.myHand = clone.state.hands[viewerId] || [];
    clone.state.topCard = clone.state.discard?.[clone.state.discard.length - 1] || null;
    clone.state.deckCount = clone.state.deck?.length || 0;
    delete clone.state.hands;
    delete clone.state.deck;
    delete clone.state.discard;
  }
  if (clone.gameType === 'pictionary' && clone.state) {
    if (clone.state.drawerId !== viewerId && clone.status === 'playing' && !clone.state.roundWinnerId) {
      clone.state.wordLength = (clone.state.secretWord || '').length;
      delete clone.state.secretWord;
    }
  }
  if (clone.gameType === 'rps' && clone.state && !clone.state.revealed) {
    const committedIds = Object.keys(clone.state.choices || {});
    const myChoice = clone.state.choices?.[viewerId] || null;
    clone.state.committedIds = committedIds;
    clone.state.myChoice = myChoice;
    clone.state.choices = {};
  }
  if (clone.gameType === 'guess_word' && clone.state && clone.status === 'playing' && !clone.state.solvedBy) {
    const word: string = clone.state.word || '';
    const guessed = new Set<string>(clone.state.guessed || []);
    clone.state.maskedWord = word
      .split('')
      .map((ch) => (guessed.has(ch) ? ch : '_'))
      .join(' ');
    delete clone.state.word;
  }
  if (clone.gameType === 'quick_quiz' && clone.state) {
    const idx = clone.state.currentIndex || 0;
    const current = clone.state.questions?.[idx];
    if (current) {
      clone.state.currentQuestion = {
        q: current.q,
        options: current.options,
        ...(clone.state.revealed ? { a: current.a } : {}),
      };
    }
    clone.state.totalQuestions = clone.state.questions?.length || 0;
    clone.state.answeredIds = Object.keys(clone.state.answers || {});
    delete clone.state.questions;
  }
  return clone;
}

export function applyGameAction(
  room: GameRoomRecord,
  userId: string,
  action: string,
  payload: Record<string, any> = {}
): { ok: boolean; error?: string; stroke?: any } {
  const player = room.players.find((p) => p.userId === userId);
  if (!player) return { ok: false, error: 'You are not in this game room.' };
  if (room.status !== 'playing') return { ok: false, error: 'Game is not currently active.' };

  const s = room.state;

  switch (room.gameType) {
    case 'tictactoe': {
      const idx = Number(payload.index);
      if (!Number.isInteger(idx) || idx < 0 || idx > 8) return { ok: false, error: 'Invalid cell.' };
      if (s.board[idx] !== null) return { ok: false, error: 'Cell already taken.' };
      const expectedPlayer = s.turn === 'X' ? s.xPlayerId : s.oPlayerId;
      if (expectedPlayer && expectedPlayer !== userId) return { ok: false, error: 'Not your turn.' };
      s.board[idx] = s.turn;
      const lines = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6],
      ];
      const won = lines.some(([a, b, c]) => s.board[a] && s.board[a] === s.board[b] && s.board[b] === s.board[c]);
      if (won) {
        s.winnerSymbol = s.turn;
        player.score += 1;
        logHistory(room, `${player.displayName} won round ${s.round}!`);
        finishRoom(room, player);
      } else if (s.board.every((cell: string | null) => cell !== null)) {
        s.isDraw = true;
        logHistory(room, `Round ${s.round} ended in a draw.`);
        finishRoom(room, null);
      } else {
        s.turn = s.turn === 'X' ? 'O' : 'X';
      }
      return { ok: true };
    }

    case 'chess': {
      const chess = new Chess(s.fen);
      const isWhiteTurn = chess.turn() === 'w';
      if ((isWhiteTurn && s.whiteId !== userId) || (!isWhiteTurn && s.blackId && s.blackId !== userId)) {
        return { ok: false, error: 'Not your turn.' };
      }
      try {
        const move = chess.move({ from: payload.from, to: payload.to, promotion: payload.promotion || 'q' });
        if (!move) return { ok: false, error: 'Illegal move.' };
        s.fen = chess.fen();
        s.moves.push(move.san);
        s.lastMove = { from: move.from, to: move.to };
        s.turn = chess.turn();
        s.inCheck = chess.isCheck();
        if (chess.isCheckmate()) {
          s.statusText = `Checkmate! ${player.displayName} wins.`;
          player.score += 1;
          logHistory(room, s.statusText);
          finishRoom(room, player);
        } else if (chess.isDraw()) {
          s.statusText = 'Draw!';
          logHistory(room, 'Chess match ended in a draw.');
          finishRoom(room, null);
        } else {
          s.statusText = `${chess.turn() === 'w' ? 'White' : 'Black'} to move${chess.isCheck() ? ' (Check!)' : ''}`;
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Illegal chess move.' };
      }
    }

    case 'ludo': {
      const curPlayer = room.players[s.turnIndex % room.players.length];
      if (curPlayer.userId !== userId) return { ok: false, error: 'Not your turn.' };
      const myTokens: number[] = s.tokens[userId];
      if (action === 'roll') {
        if (!s.mustRoll) return { ok: false, error: 'Move a token first.' };
        const roll = Math.floor(Math.random() * 6) + 1;
        s.lastRoll = roll;
        s.mustRoll = false;
        logHistory(room, `${player.displayName} rolled a ${roll}.`);
        // Check if any token can legally move
        const canMove = myTokens.some((pos) => (pos === -1 ? roll === 6 : pos + roll <= 57));
        if (!canMove) {
          logHistory(room, `${player.displayName} has no valid moves.`);
          s.mustRoll = true;
          s.turnIndex = (s.turnIndex + 1) % room.players.length;
        }
        return { ok: true };
      }
      if (action === 'move') {
        if (s.mustRoll || !s.lastRoll) return { ok: false, error: 'Roll the dice first.' };
        const tIdx = Number(payload.tokenIndex);
        if (!Number.isInteger(tIdx) || tIdx < 0 || tIdx > 3) return { ok: false, error: 'Invalid token.' };
        const pos = myTokens[tIdx];
        const roll = s.lastRoll;
        if (pos === -1) {
          if (roll !== 6) return { ok: false, error: 'Roll a 6 to leave the yard.' };
          myTokens[tIdx] = 0;
          logHistory(room, `${player.displayName} brought token #${tIdx + 1} onto the board!`);
        } else if (pos + roll <= 57) {
          myTokens[tIdx] = pos + roll;
          // Capture check on main track (0..50)
          if (myTokens[tIdx] <= 50) {
            const pIdx = s.turnIndex % room.players.length;
            const globalPos = (LUDO_STARTS[pIdx % 4] + myTokens[tIdx]) % 52;
            if (!LUDO_SAFE_SQUARES.has(globalPos)) {
              room.players.forEach((other, oIdx) => {
                if (other.userId === userId) return;
                const oTokens: number[] = s.tokens[other.userId];
                oTokens.forEach((oPos, k) => {
                  if (oPos >= 0 && oPos <= 50) {
                    const oGlobal = (LUDO_STARTS[oIdx % 4] + oPos) % 52;
                    if (oGlobal === globalPos) {
                      oTokens[k] = -1;
                      player.score += 1;
                      logHistory(room, `${player.displayName} captured ${other.displayName}'s token!`);
                    }
                  }
                });
              });
            }
          }
          if (myTokens[tIdx] === 57) {
            player.score += 2;
            logHistory(room, `${player.displayName} brought a token HOME!`);
          }
        } else {
          return { ok: false, error: 'Exact roll required to finish.' };
        }

        if (myTokens.every((p) => p === 57)) {
          finishRoom(room, player);
          return { ok: true };
        }
        s.mustRoll = true;
        if (roll !== 6) {
          s.turnIndex = (s.turnIndex + 1) % room.players.length;
        } else {
          logHistory(room, `${player.displayName} gets an extra roll for rolling 6!`);
        }
        s.lastRoll = null;
        return { ok: true };
      }
      return { ok: false, error: 'Unknown Ludo action.' };
    }

    case 'uno': {
      const curPlayer = room.players[s.turnIndex % room.players.length];
      if (curPlayer.userId !== userId && action !== 'nova') return { ok: false, error: 'Not your turn.' };
      const hand: UnoCard[] = s.hands[userId] || [];

      const drawCards = (targetId: string, count: number) => {
        for (let i = 0; i < count; i++) {
          if (s.deck.length === 0 && s.discard.length > 1) {
            const top = s.discard.pop()!;
            s.deck = shuffle(s.discard);
            s.discard = [top];
          }
          if (s.deck.length > 0) s.hands[targetId].push(s.deck.pop()!);
        }
      };

      const nextIndex = (steps = 1) => {
        const len = room.players.length;
        return (s.turnIndex + steps * s.direction + len * 4) % len;
      };

      if (action === 'nova') {
        s.novaCalled[userId] = true;
        logHistory(room, `${player.displayName} shouted NOVA!`);
        return { ok: true };
      }
      if (action === 'draw') {
        drawCards(userId, 1);
        logHistory(room, `${player.displayName} drew a card.`);
        s.turnIndex = nextIndex(1);
        return { ok: true };
      }
      if (action === 'play') {
        const cardIdx = hand.findIndex((c) => c.id === payload.cardId);
        if (cardIdx === -1) return { ok: false, error: 'Card not in hand.' };
        const card = hand[cardIdx];
        const top: UnoCard = s.discard[s.discard.length - 1];
        const valid =
          card.color === 'wild' || card.color === s.activeColor || card.value === top.value;
        if (!valid) return { ok: false, error: 'Card does not match active color or value.' };

        hand.splice(cardIdx, 1);
        s.discard.push(card);
        if (card.color === 'wild') {
          const chosen = ['red', 'yellow', 'green', 'blue'].includes(payload.chosenColor) ? payload.chosenColor : 'blue';
          s.activeColor = chosen;
        } else {
          s.activeColor = card.color;
        }
        logHistory(room, `${player.displayName} played ${card.color.toUpperCase()} ${card.value}.`);

        if (hand.length === 0) {
          player.score += 10;
          finishRoom(room, player);
          return { ok: true };
        }

        let skipSteps = 1;
        if (card.value === 'REV') {
          s.direction *= -1;
          if (room.players.length === 2) skipSteps = 2;
        } else if (card.value === 'SKIP') {
          skipSteps = 2;
        } else if (card.value === '+2') {
          const victim = room.players[nextIndex(1)];
          drawCards(victim.userId, 2);
          logHistory(room, `${victim.displayName} drew 2 cards!`);
          skipSteps = 2;
        } else if (card.value === '+4') {
          const victim = room.players[nextIndex(1)];
          drawCards(victim.userId, 4);
          logHistory(room, `${victim.displayName} drew 4 cards!`);
          skipSteps = 2;
        }
        s.turnIndex = nextIndex(skipSteps);
        return { ok: true };
      }
      return { ok: false, error: 'Unknown NOVA action.' };
    }

    case 'truth_or_dare': {
      if (action === 'pick') {
        const mode = payload.mode === 'dare' ? 'dare' : 'truth';
        const pool = mode === 'dare' ? DARES : TRUTHS;
        const prompt = payload.customPrompt
          ? String(payload.customPrompt).slice(0, 220)
          : pool[Math.floor(Math.random() * pool.length)];
        s.mode = mode;
        s.currentPrompt = prompt;
        logHistory(room, `${player.displayName} picked ${mode.toUpperCase()}!`);
        return { ok: true };
      }
      if (action === 'complete') {
        player.score += payload.completed === false ? 0 : 1;
        s.currentPrompt = null;
        s.mode = null;
        s.round += 1;
        s.turnIndex = (s.turnIndex + 1) % room.players.length;
        return { ok: true };
      }
      if (action === 'end') {
        const top = [...room.players].sort((a, b) => b.score - a.score)[0];
        finishRoom(room, top || null);
        return { ok: true };
      }
      return { ok: false, error: 'Unknown action.' };
    }

    case 'would_you_rather': {
      if (action === 'vote') {
        const choice = payload.choice === 'b' ? 'b' : 'a';
        s.votes[userId] = choice;
        if (Object.keys(s.votes).length >= room.players.length) {
          s.revealed = true;
          room.players.forEach((p) => { p.score += 1; });
        }
        return { ok: true };
      }
      if (action === 'reveal') {
        s.revealed = true;
        return { ok: true };
      }
      if (action === 'next') {
        const nextIdx = s.questionIndex + 1;
        if (nextIdx >= WYR_QUESTIONS.length) {
          const top = [...room.players].sort((a, b) => b.score - a.score)[0];
          finishRoom(room, top || null);
        } else {
          s.questionIndex = nextIdx;
          s.question = WYR_QUESTIONS[nextIdx];
          s.votes = {};
          s.revealed = false;
        }
        return { ok: true };
      }
      return { ok: false, error: 'Unknown action.' };
    }

    case 'quick_quiz': {
      const current = s.questions[s.currentIndex];
      if (action === 'answer') {
        if (s.answers[userId] !== undefined) return { ok: false, error: 'Already answered.' };
        const choice = Number(payload.choice);
        s.answers[userId] = choice;
        if (choice === current.a) {
          player.score += 100;
        }
        if (Object.keys(s.answers).length >= room.players.length) {
          s.revealed = true;
        }
        return { ok: true };
      }
      if (action === 'reveal') {
        s.revealed = true;
        return { ok: true };
      }
      if (action === 'next') {
        if (s.currentIndex + 1 >= s.questions.length) {
          const top = [...room.players].sort((a, b) => b.score - a.score)[0];
          finishRoom(room, top || null);
        } else {
          s.currentIndex += 1;
          s.answers = {};
          s.revealed = false;
        }
        return { ok: true };
      }
      return { ok: false, error: 'Unknown action.' };
    }

    case 'guess_word': {
      if (action === 'letter') {
        const letter = String(payload.letter || '').toUpperCase().slice(0, 1);
        if (!/^[A-Z]$/.test(letter)) return { ok: false, error: 'Enter a letter A-Z.' };
        if (s.guessed.includes(letter)) return { ok: false, error: 'Already guessed.' };
        s.guessed.push(letter);
        if (s.word.includes(letter)) {
          player.score += 1;
          const allFound = s.word.split('').every((ch: string) => s.guessed.includes(ch));
          if (allFound) {
            s.solvedBy = userId;
            player.score += 5;
            logHistory(room, `${player.displayName} solved the word: ${s.word}!`);
            finishRoom(room, player);
          }
        } else {
          s.wrongCount += 1;
          if (s.wrongCount >= s.maxWrong) {
            logHistory(room, `Out of guesses! The word was ${s.word}.`);
            finishRoom(room, null);
          }
        }
        return { ok: true };
      }
      return { ok: false, error: 'Unknown action.' };
    }

    case 'pictionary': {
      if (action === 'stroke') {
        if (s.drawerId !== userId) return { ok: false, error: 'Only the drawer can draw.' };
        const stroke = {
          points: Array.isArray(payload.points) ? payload.points.slice(0, 200) : [],
          color: String(payload.color || '#7C5CFF').slice(0, 16),
          size: Math.min(Math.max(Number(payload.size || 4), 1), 24),
        };
        s.strokes.push(stroke);
        if (s.strokes.length > 400) s.strokes = s.strokes.slice(-400);
        return { ok: true, stroke };
      }
      if (action === 'clear') {
        if (s.drawerId !== userId) return { ok: false, error: 'Only the drawer can clear.' };
        s.strokes = [];
        return { ok: true };
      }
      if (action === 'guess') {
        const guess = String(payload.text || '').trim().slice(0, 80);
        if (!guess) return { ok: false, error: 'Empty guess.' };
        const isCorrect = guess.toUpperCase() === s.secretWord.toUpperCase();
        if (isCorrect && s.drawerId !== userId && !s.roundWinnerId) {
          s.roundWinnerId = userId;
          player.score += 10;
          const drawer = room.players.find((p) => p.userId === s.drawerId);
          if (drawer) drawer.score += 5;
          s.guesses.push({ userId, displayName: player.displayName, text: '✓ Guessed the word!', correct: true });
          logHistory(room, `${player.displayName} guessed ${s.secretWord}!`);
        } else {
          s.guesses.push({ userId, displayName: player.displayName, text: guess, correct: false });
          if (s.guesses.length > 30) s.guesses = s.guesses.slice(-30);
        }
        return { ok: true };
      }
      if (action === 'next_round') {
        if (s.round >= Math.max(room.players.length * 2, 4)) {
          const top = [...room.players].sort((a, b) => b.score - a.score)[0];
          finishRoom(room, top || null);
        } else {
          s.round += 1;
          s.drawerIndex = (s.drawerIndex + 1) % room.players.length;
          s.drawerId = room.players[s.drawerIndex].userId;
          s.secretWord = PICTIONARY_WORDS[Math.floor(Math.random() * PICTIONARY_WORDS.length)];
          s.strokes = [];
          s.guesses = [];
          s.roundWinnerId = null;
          s.roundEndsAt = new Date(Date.now() + 75_000).toISOString();
        }
        return { ok: true };
      }
      return { ok: false, error: 'Unknown action.' };
    }

    case 'rps': {
      if (action === 'choose') {
        const choice = payload.choice;
        if (!['rock', 'paper', 'scissors'].includes(choice)) return { ok: false, error: 'Invalid choice.' };
        s.choices[userId] = choice;
        if (Object.keys(s.choices).length >= Math.min(room.players.length, 2)) {
          s.revealed = true;
          const entries = Object.entries(s.choices) as [string, string][];
          const distinct = new Set(entries.map(([, c]) => c));
          if (distinct.size === 2) {
            const winsAgainst: Record<string, string> = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
            const [c1, c2] = Array.from(distinct);
            const winningMove = winsAgainst[c1] === c2 ? c1 : c2;
            const winners = entries.filter(([, c]) => c === winningMove).map(([uid]) => uid);
            for (const wid of winners) {
              const wp = room.players.find((p) => p.userId === wid);
              if (wp) wp.score += 1;
            }
            s.lastSummary = `${winningMove.toUpperCase()} wins round ${s.round}!`;
            const champ = room.players.find((p) => p.score >= (s.targetScore || 3));
            if (champ) {
              finishRoom(room, champ);
            }
          } else {
            s.lastSummary = `Round ${s.round} is a tie!`;
          }
          logHistory(room, s.lastSummary);
        }
        return { ok: true };
      }
      if (action === 'next') {
        s.round += 1;
        s.choices = {};
        s.revealed = false;
        s.lastSummary = null;
        return { ok: true };
      }
      return { ok: false, error: 'Unknown action.' };
    }
  }
  return { ok: false, error: 'Unsupported game.' };
}
