import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../quiz/quiz_field.dart';

class LeaderboardScreen extends StatefulWidget {
  const LeaderboardScreen({super.key, required this.site});
  final QuizSite site;

  static Future<void> open(BuildContext context, QuizSite site) =>
      Navigator.of(context).push<void>(
        MaterialPageRoute(builder: (_) => LeaderboardScreen(site: site)),
      );

  @override
  State<LeaderboardScreen> createState() => _LeaderboardScreenState();
}

typedef _Score = ({String name, String subject, int percent, DateTime date});

class _LeaderboardScreenState extends State<LeaderboardScreen> {
  late Future<List<_Score>> _scores = _load();

  Future<List<_Score>> _load() async {
    final data = await widget.site.api('/api/leaderboard');
    return [
      for (final row in data['scores'] as List)
        (
          name: row['studentName'] as String,
          subject: row['subject'] as String,
          percent: row['score'] as int,
          date: DateTime.parse(row['createdAt']).toLocal(),
        ),
    ];
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _scores = next;
    });
    await _scores.then<void>((_) {}, onError: (Object _) {});
  }

  @override
  Widget build(BuildContext context) => LearningPage(
    title: 'Leaderboard',
    width: 832,
    onRefresh: _refresh,
    trailing: IconButton(
      tooltip: 'Refresh',
      onPressed: _refresh,
      icon: const Icon(Icons.refresh),
    ),
    children: [
      const Text(
        'Top 20 scores, highest percentage first. Each score gets an animal nickname.',
        style: QuizTheme.body,
      ),
      FutureBuilder(
        future: _scores,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return QuizCard(
              child: Column(
                spacing: 12,
                children: [
                  const Text(
                    'Could not load the leaderboard.',
                    style: QuizTheme.body,
                  ),
                  QuizButton(label: 'Retry', onPressed: _refresh),
                ],
              ),
            );
          }
          final scores = snapshot.requireData;
          if (scores.isEmpty) {
            return const QuizCard(
              child: Text(
                'No scores yet. Play a quiz to be the first!',
                style: QuizTheme.body,
              ),
            );
          }
          return QuizCard(
            padding: const EdgeInsets.all(8),
            child: Column(
              spacing: 8,
              children: [
                for (final (i, score) in scores.indexed)
                  _row(context, i + 1, score),
              ],
            ),
          );
        },
      ),
    ],
  );

  Widget _row(BuildContext context, int rank, _Score score) {
    final date = MaterialLocalizations.of(context).formatShortDate(score.date);
    final compact =
        MediaQuery.sizeOf(context).width < 365 ||
        MediaQuery.textScalerOf(context).scale(16) > 20;
    final percent = Text(
      '${score.percent}%',
      style: QuizTheme.heading.copyWith(color: ink, fontSize: 23),
    );
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        border: Border.all(color: Colors.white60),
        borderRadius: BorderRadius.circular(10),
        color: Colors.white70,
      ),
      child: Row(
        spacing: 12,
        children: [
          Container(
            constraints: const BoxConstraints(minHeight: 40, minWidth: 40),
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
            decoration: BoxDecoration(
              color: ink,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Text(
              '$rank',
              textAlign: TextAlign.center,
              semanticsLabel: 'Rank $rank',
              style: QuizTheme.heading.copyWith(fontSize: 17),
            ),
          ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 4,
              children: [
                Text(
                  score.name,
                  style: const TextStyle(
                    color: ink,
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                Text(
                  '${score.subject} · $date',
                  style: const TextStyle(color: ink, fontSize: 13),
                ),
                if (compact) percent,
              ],
            ),
          ),
          if (!compact) percent,
        ],
      ),
    );
  }
}
