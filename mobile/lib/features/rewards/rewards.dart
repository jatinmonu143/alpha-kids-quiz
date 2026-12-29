import 'package:material_ui/material_ui.dart';

import '../../core/quiz_theme.dart';
import '../../widgets/quiz_card.dart';
import '../quiz/quiz_field.dart';

class DailyStreak extends StatelessWidget {
  const DailyStreak(this.days, {super.key});
  final int days;
  @override
  Widget build(BuildContext context) => Row(
    spacing: 6,
    children: [
      const Icon(
        Icons.local_fire_department_rounded,
        color: Colors.amberAccent,
      ),
      Expanded(
        child: Text(
          'Streak: $days ${days == 1 ? 'day' : 'days'}',
          style: QuizTheme.heading.copyWith(fontSize: 17),
        ),
      ),
    ],
  );
}

class LevelProgress extends StatelessWidget {
  const LevelProgress(this.data, {super.key, this.showTotal = true});
  final bool showTotal;
  final Map<String, dynamic> data;

  @override
  Widget build(BuildContext context) {
    final stars = data['stars'] as int;
    final start = data['levelStart'] as int;
    final next = data['nextLevel'] as int?;
    final level = data['level'] as int;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 8,
      children: [
        if (showTotal)
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            spacing: 4,
            children: [
              const Icon(
                Icons.star_rounded,
                color: Color(0xFFE88800),
                size: 22,
              ),
              Flexible(
                child: Text(
                  '$stars stars  ·  Level $level',
                  style: const TextStyle(
                    color: ink,
                    fontWeight: FontWeight.w800,
                    fontSize: 17,
                  ),
                  textAlign: TextAlign.center,
                ),
              ),
            ],
          ),
        LinearProgressIndicator(
          value: next == null
              ? 1
              : ((stars - start) / (next - start)).clamp(0, 1),
          backgroundColor: Colors.white,
          color: const Color(0xFFF59E0B),
          minHeight: 10,
          borderRadius: BorderRadius.circular(12),
          semanticsLabel: 'Level progress',
        ),
        Text(
          next == null
              ? 'Highest level reached!'
              : '${next - stars} stars to Level ${level + 1}',
          style: const TextStyle(color: ink, fontWeight: FontWeight.w600),
          textAlign: TextAlign.center,
        ),
      ],
    );
  }
}

class RewardsCard extends StatelessWidget {
  const RewardsCard({super.key, required this.badges});
  final List<Map<String, dynamic>> badges;
  @override
  Widget build(BuildContext context) {
    final earned = badges.where((b) => b['earned'] == true).length;
    return QuizCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 12,
        children: [
          Text('Badges · $earned/${badges.length}', style: QuizTheme.heading),
          if (earned == 0)
            const Text(
              'Keep playing to earn your first badge!',
              style: QuizTheme.body,
            ),
          for (final badge in badges)
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: badge['earned'] == true
                    ? const Color(0xFFFFF0B3)
                    : Colors.white70,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: 4,
                      children: [
                        Text(
                          badge['name'],
                          style: const TextStyle(
                            color: ink,
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        if (badge['earnedAt'] case final String date)
                          Text(
                            'Earned ${MaterialLocalizations.of(context).formatShortDate(DateTime.parse(date).toLocal())}',
                            style: const TextStyle(color: ink, fontSize: 13),
                          ),
                        Text(
                          badge['rule'],
                          style: const TextStyle(color: ink, fontSize: 13),
                        ),
                      ],
                    ),
                  ),
                  if (badge['earned'] == true)
                    Icon(
                      switch (badge['name']) {
                        'Star Learner' => Icons.star_rounded,
                        'Reading Hero' => Icons.menu_book_rounded,
                        'Math Wizard' => Icons.calculate_rounded,
                        'Science Explorer' => Icons.science_rounded,
                        _ => Icons.emoji_events_rounded,
                      },
                      color: const Color(0xFF9D5700),
                      size: 30,
                      semanticLabel: 'Earned',
                    )
                  else
                    const Icon(
                      Icons.lock_outline_rounded,
                      color: ink,
                      semanticLabel: 'Locked',
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
