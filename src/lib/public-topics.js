export const MIN_QUESTIONS = 5;

export async function listedTopics(db, subject, grade) {
  const topics = await db.topic.findMany({
    where: { subject, grade, published: true },
    select: {
      title: true, slug: true, intro: true,
      _count: { select: { questions: { where: { reviewState: "approved" } } } },
    },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });
  return topics.filter((topic) => topic._count.questions >= MIN_QUESTIONS);
}
