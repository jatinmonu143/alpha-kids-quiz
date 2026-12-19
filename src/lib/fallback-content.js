function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}

function makeMcq({ question, correct, wrongs }) {
  const options = shuffle([correct, ...wrongs]).slice(0, 4);
  const idx = options.indexOf(correct);
  const keys = ["A", "B", "C", "D"];
  return {
    question,
    optionA: options[0],
    optionB: options[1],
    optionC: options[2],
    optionD: options[3],
    correctAnswer: keys[Math.max(0, idx)],
  };
}

export function fallbackQuizQuestions({ subject, difficulty, count }) {
  const n = Math.max(1, Math.min(20, Number(count || 5)));
  const items = [];

  const scienceFacts = [
    ["Which one is a planet?", "Mars", ["Rainbow", "Fire", "Wind"]],
    ["Which part of a plant drinks water?", "Roots", ["Leaves", "Flower", "Fruit"]],
    ["Which is a source of energy for Earth?", "Sun", ["Moon", "Starfish", "Rock"]],
    ["What do we breathe in to live?", "Oxygen", ["Sugar", "Sand", "Smoke"]],
  ];

  const grammar = [
    ["Choose the correct sentence.", "She goes to school.", ["She go to school.", "She going to school.", "She gone to school."]],
    ["Which word is a noun?", "Teacher", ["Quickly", "Blue", "Run"]],
    ["Which word is a verb?", "Jump", ["Happy", "Chair", "Blue"]],
    ["Pick the plural word.", "Books", ["Book", "Booking", "Booky"]],
  ];

  const reading = [
    ["Which word means the opposite of 'happy'?", "Sad", ["Glad", "Funny", "Kind"]],
    ["A 'story' is something you _____.", "Read", ["Eat", "Wear", "Throw"]],
    ["What is the main idea of a passage?", "What it is mostly about", ["A random detail", "The longest word", "The last sentence"]],
    ["Which is a synonym for 'big'?", "Large", ["Tiny", "Late", "Soft"]],
  ];

  const socialScience = [
    ["What is a map used for?", "To show places", ["To cook food", "To play music", "To wash clothes"]],
    ["Which is a continent?", "Asia", ["Sahara", "Nile", "Everest"]],
    ["Who makes rules in a classroom?", "The teacher", ["A pencil", "A shoe", "A cloud"]],
    ["Which place is a public helper?", "Hospital", ["Toy store", "Candy shop", "Playground slide"]],
  ];

  if (subject === "Math") {
    return fallbackMathQuestions({ difficulty, count: n });
  }

  const bank =
    subject === "Science"
      ? scienceFacts
      : subject === "Social Science"
        ? socialScience
        : subject === "Grammar"
          ? grammar
          : reading;

  for (let i = 0; i < n; i += 1) {
    const [q, c, ws] = pick(bank);
    items.push(makeMcq({ question: q, correct: c, wrongs: ws }));
  }

  return items.map((q) => ({ subject, difficulty, ...q }));
}

export function fallbackMathQuestions({ difficulty, count }) {
  const n = Math.max(1, Math.min(20, Number(count || 5)));
  const items = [];

  function genEasy() {
    const a = 2 + Math.floor(Math.random() * 30);
    const b = 2 + Math.floor(Math.random() * 20);
    const add = Math.random() > 0.5;
    const correct = add ? a + b : Math.max(0, a - b);
    const question = add ? `What is ${a} + ${b}?` : `What is ${a} - ${b}?`;
    return makeMcq({
      question,
      correct: String(correct),
      wrongs: [String(correct + 1), String(correct + 2), String(Math.max(0, correct - 1))],
    });
  }

  function genMedium() {
    const a = 2 + Math.floor(Math.random() * 12);
    const b = 2 + Math.floor(Math.random() * 12);
    const mult = Math.random() > 0.5;
    if (mult) {
      const correct = a * b;
      return makeMcq({
        question: `What is ${a} × ${b}?`,
        correct: String(correct),
        wrongs: [String(correct + a), String(correct - b), String(correct + 2)],
      });
    }
    const correct = a;
    const question = `What is ${a * b} ÷ ${b}?`;
    return makeMcq({
      question,
      correct: String(correct),
      wrongs: [String(correct + 1), String(correct + 2), String(Math.max(1, correct - 1))],
    });
  }

  function genHard() {
    const kid = pick(["Ava", "Arjun", "Mia", "Kabir", "Noah", "Isha"]);
    const apples = 6 + Math.floor(Math.random() * 10);
    const gave = 2 + Math.floor(Math.random() * 5);
    const correct = apples - gave;
    return makeMcq({
      question: `${kid} has ${apples} apples and gives ${gave} to a friend. How many apples are left?`,
      correct: String(correct),
      wrongs: [String(correct + 1), String(correct + 2), String(Math.max(0, correct - 1))],
    });
  }

  const gen =
    difficulty === "Hard" ? genHard : difficulty === "Medium" ? genMedium : genEasy;

  for (let i = 0; i < n; i += 1) items.push({ subject: "Math", difficulty, ...gen() });
  return items;
}

export function fallbackReadingPassages({ topic, count, questionCount }) {
  const n = Math.max(1, Math.min(5, Number(count || 1)));
  const qc = Math.max(3, Math.min(5, Number(questionCount || 3)));
  const items = [];

  const kids = ["Tom", "Riya", "Sam", "Aarav", "Mina", "Zoya", "Kabir", "Noah"];
  const places = ["the park", "the school library", "the science room", "the playground", "the town market"];
  const helpers = ["a teacher", "a friend", "a librarian", "a coach", "a neighbor"];
  const feelings = ["proud", "brave", "calm", "happy", "confident"];
  const verbs = ["learns", "discovers", "notices", "remembers", "practices"];
  const endings = [
    "They smile and feel ready for the next day.",
    "They go home feeling proud of the effort.",
    "They decide to share the idea with the class.",
    "They realize that practice makes things easier.",
  ];

  function words(s) {
    return String(s || "").trim().split(/\s+/).filter(Boolean).length;
  }

  function makePassage({ kid, place, helper, feeling, t }) {
    const topicText = t || "a small cat";
    const base = [
      `On a bright morning, ${kid} goes to ${place}.`,
      `${kid} ${pick(verbs)} about ${topicText} in a simple story.`,
      `The story explains one important idea using easy examples.`,
      `At first, ${kid} feels unsure, but ${helper} gives a helpful tip.`,
      `${kid} tries again, and the idea starts to make sense.`,
      `Soon, ${kid} feels ${feeling} because learning is fun when you keep trying.`,
      pick(endings),
    ];

    // Build 80-150 word passage by taking 5-7 sentences.
    let take = 5 + Math.floor(Math.random() * 3); // 5..7
    let passage = base.slice(0, take).join(" ");
    // If too short, append one more sentence.
    if (words(passage) < 80 && take < base.length) passage = base.slice(0, take + 1).join(" ");
    // If too long, trim sentences.
    while (words(passage) > 150 && take > 4) {
      take -= 1;
      passage = base.slice(0, take).join(" ");
    }

    // As a final guard, add a gentle filler sentence if still short.
    if (words(passage) < 80) {
      passage += ` ${kid} reads slowly and thinks about each sentence.`;
    }

    return passage.trim();
  }

  function makeTitle(t) {
    const clean = String(t || "").trim();
    const tag = pick(["Little", "Brave", "Curious", "Helpful", "Smart"]);
    if (clean) return `${tag} ${clean}`.slice(0, 60);
    return `${tag} Story`.slice(0, 60);
  }

  for (let i = 0; i < n; i += 1) {
    const kid = pick(kids);
    const place = pick(places);
    const helper = pick(helpers);
    const feeling = pick(feelings);
    const t = String(topic || "").trim();
    const title = makeTitle(t);
    const passage = makePassage({ kid, place, helper, feeling, t });

    // MCQs based on the passage variables so it doesn't repeat the same story/questions.
    const q1 = makeMcq({
      question: `Where does ${kid} go in the passage?`,
      correct: place,
      wrongs: shuffle(places.filter((p) => p !== place)).slice(0, 3),
    });
    const q2 = makeMcq({
      question: `Who helps ${kid} in the passage?`,
      correct: helper,
      wrongs: shuffle(helpers.filter((h) => h !== helper)).slice(0, 3),
    });
    const q3 = makeMcq({
      question: `How does ${kid} feel near the end?`,
      correct: feeling,
      wrongs: shuffle(feelings.filter((f) => f !== feeling)).slice(0, 3),
    });
    const q4 = makeMcq({
      question: `What is the passage mainly about?`,
      correct: "Learning by trying again",
      wrongs: ["Buying toys", "Winning a race", "Getting lost"],
    });
    const q5 = makeMcq({
      question: `What does ${kid} do to understand the idea better?`,
      correct: "Tries again with a helpful tip",
      wrongs: ["Gives up quickly", "Runs away", "Hides the book"],
    });

    const bank = [q1, q2, q3, q4, q5].slice(0, qc);
    items.push({ title, passage, questions: bank });
  }

  return items;
}
