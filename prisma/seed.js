const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  const badges = [
    { name: "Star Learner", icon: "⭐", rule: "Earn 100+ stars" },
    { name: "Reading Hero", icon: "📚", rule: "Score 80%+ in Reading" },
    { name: "Math Wizard", icon: "🧮", rule: "Score 80%+ in Math" },
    { name: "Science Explorer", icon: "🔬", rule: "Score 80%+ in Science" },
  ];

  for (const b of badges) {
    await prisma.badge.upsert({
      where: { name: b.name },
      update: { icon: b.icon, rule: b.rule },
      create: b,
    });
  }

  const qCount = await prisma.question.count();
  if (qCount === 0) {
    await prisma.question.createMany({
      data: [
        {
          subject: "Math",
          grade: 4,
          difficulty: "Easy",
          question: "What is 7 + 5?",
          optionA: "10",
          optionB: "11",
          optionC: "12",
          optionD: "13",
          correctAnswer: "C",
        },
        {
          subject: "Math",
          grade: 4,
          difficulty: "Easy",
          question: "What is 15 - 6?",
          optionA: "7",
          optionB: "8",
          optionC: "9",
          optionD: "10",
          correctAnswer: "C",
        },
        {
          subject: "Science",
          grade: 4,
          difficulty: "Easy",
          question: "Which one is a planet?",
          optionA: "Mars",
          optionB: "Rainbow",
          optionC: "Fire",
          optionD: "Wind",
          correctAnswer: "A",
        },
        {
          subject: "Science",
          grade: 4,
          difficulty: "Easy",
          question: "Plants make food using sunlight. This is called?",
          optionA: "Evaporation",
          optionB: "Photosynthesis",
          optionC: "Melting",
          optionD: "Freezing",
          correctAnswer: "B",
        },
        {
          subject: "Grammar",
          grade: 4,
          difficulty: "Easy",
          question: "Choose the correct sentence.",
          optionA: "She go to school.",
          optionB: "She goes to school.",
          optionC: "She going to school.",
          optionD: "She gone to school.",
          correctAnswer: "B",
        },
        {
          subject: "Grammar",
          grade: 4,
          difficulty: "Easy",
          question: "Which word is a noun?",
          optionA: "Quickly",
          optionB: "Blue",
          optionC: "Teacher",
          optionD: "Run",
          correctAnswer: "C",
        },
        {
          subject: "Reading",
          grade: 4,
          difficulty: "Easy",
          question: "Which word means the opposite of 'happy'?",
          optionA: "Sad",
          optionB: "Glad",
          optionC: "Funny",
          optionD: "Kind",
          correctAnswer: "A",
        },
        {
          subject: "Reading",
          grade: 4,
          difficulty: "Easy",
          question: "A 'story' is something you _____.",
          optionA: "Eat",
          optionB: "Read",
          optionC: "Wear",
          optionD: "Throw",
          correctAnswer: "B",
        },
      ],
    });
    console.log("Seeded starter questions.");
  }

}

main()
  .then(async () => {
    await prisma.$disconnect();
    console.log("Seeded badges.");
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
