import 'package:clock/clock.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../auth/student_screen.dart';
import '../leaderboard/leaderboard_screen.dart';
import '../quiz/quiz_field.dart';
import '../quiz/quiz_models.dart';
import '../quiz/quiz_play.dart';
import '../rewards/rewards.dart';
import 'daily_countdown.dart';

class DailyScreen extends StatefulWidget {
  const DailyScreen({super.key, required this.site});
  final QuizSite site;

  @override
  State<DailyScreen> createState() => _DailyScreenState();
}

class _Today {
  _Today(Map<String, dynamic> data)
    : date = data['date'] as String,
      streak = data['streak'] as int? ?? 0,
      best = data['best'] as int?,
      attempted = data['attempted'] as bool,
      score = data['prevScore'] as int,
      total = data['prevTotal'] as int? {
    dailyReset(date);
    if (attempted) {
      if (total == null || total! <= 0) {
        throw const FormatException('Missing score');
      }
      return;
    }
    for (final row in data['questions'] as List) {
      byGrade
          .putIfAbsent(row['grade'] as int, () => [])
          .add(Question.fromJson(row));
    }
  }
  final String date;
  final int score, streak;
  final int? total, best;
  final bool attempted;
  final byGrade = <int, List<Question>>{};
}

class _DailyScreenState extends State<DailyScreen> {
  late final _student = widget.site.student!;
  late int _grade = widget.site.settings.grade;
  late Future<_Today> _today = _load();
  String? _error;
  bool _starting = false;
  String get _key => 'daily_grade_${_student.id}';

  Future<_Today> _load() async {
    try {
      _grade = (await SharedPreferences.getInstance()).getInt(_key) ?? _grade;
    } on Exception {
      // Use the configured grade if local storage is unavailable.
    }
    final data = await widget.site.api(
      '/api/daily-challenge/today',
      query: widget.site.guest ? null : {'mobile': '1'},
    );
    return _Today(data);
  }

  Future<void> _refresh() async {
    if (widget.site.student == null) {
      if (!await StudentScreen.open(context, widget.site) || !mounted) return;
      if (widget.site.student?.id != _student.id) {
        Navigator.pop(context);
        return;
      }
    }
    setState(() {
      _error = null;
      _today = _load();
    });
  }

  Future<void> _play(_Today today) async {
    if (_starting || today.attempted) return;
    FocusScope.of(context).unfocus();
    if (!clock.now().isBefore(dailyReset(today.date))) {
      await _refresh();
      return;
    }
    final questions = today.byGrade[_grade];
    if (questions == null) {
      setState(() => _error = 'Choose an available grade.');
      return;
    }
    _starting = true;
    final round = QuizRound(
      subject: 'Daily Challenge',
      grade: _grade,
      questions: questions,
      name: _student.name,
      studentId: _student.id,
      goal: questions.length,
      daily: (date: today.date, best: today.best),
    );
    try {
      await (await SharedPreferences.getInstance()).setInt(_key, _grade);
    } on Exception {
      // Playing does not depend on remembering the grade.
    }
    if (!mounted) return;
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => RoundScreen(round: round, site: widget.site),
      ),
    );
    if (!mounted) return;
    _starting = false;
    if (widget.site.student?.id != _student.id) {
      Navigator.pop(context);
      return;
    }
    await _refresh();
  }

  @override
  Widget build(BuildContext context) => LearningPage(
    title: 'Daily Challenge',
    trailing: IconButton(
      tooltip: 'Refresh',
      icon: const Icon(Icons.refresh),
      onPressed: _refresh,
    ),
    children: [
      const Text('Your grade. Your daily challenge.', style: QuizTheme.body),
      FutureBuilder(
        future: _today,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            final error = snapshot.error;
            return QuizCard(
              child: Column(
                spacing: 14,
                children: [
                  Text(
                    error is SiteError
                        ? error.message
                        : 'Could not load today’s challenge.',
                    style: QuizTheme.body,
                  ),
                  QuizButton(
                    label: widget.site.student == null
                        ? 'Sign in again'
                        : 'Retry',
                    onPressed: _refresh,
                  ),
                ],
              ),
            );
          }
          final today = snapshot.requireData;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 14,
            children: [
              if (today.streak > 0) DailyStreak(today.streak),
              DailyCountdown(date: today.date),
              QuizCard(
                child: today.attempted ? _completed(today) : _setup(today),
              ),
            ],
          );
        },
      ),
    ],
  );

  Widget _setup(_Today today) {
    final count = today.byGrade[_grade]?.length;
    final grades = today.byGrade.keys.toList()..sort();
    void select(int v) => setState(() {
      _grade = v;
      _error = null;
    });
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 14,
      children: [
        Text(
          count == null
              ? '20 seconds per question. One try per day.'
              : '$count quick ${count == 1 ? 'question' : 'questions'}, 20 seconds each. One try per day!',
          style: QuizTheme.body,
        ),
        Text(_student.name, style: QuizTheme.heading),
        NumberStepper(label: 'Grade', value: _grade, max: 12, change: select),
        if (count == null)
          Text(
            grades.isEmpty
                ? 'There are no questions today. Check back later.'
                : 'No questions for Grade $_grade today. Try one of these grades.',
            style: fieldLabel,
          ),
        if (count == null && grades.isNotEmpty)
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              for (final grade in grades)
                ActionChip(
                  label: Text('Grade $grade'),
                  onPressed: () => select(grade),
                ),
            ],
          ),
        if (_error != null)
          Semantics(liveRegion: true, child: Text(_error!, style: fieldLabel)),
        QuizButton(
          label: 'Start Daily Challenge',
          color: ink,
          onPressed: count == null ? null : () => _play(today),
        ),
      ],
    );
  }

  Widget _completed(_Today today) {
    final percent = (today.score * 100 / today.total!).round();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 14,
      children: [
        const Icon(
          Icons.emoji_events_rounded,
          color: Colors.amberAccent,
          size: 64,
        ),
        Text(
          resultMessage(percent),
          style: QuizTheme.heading,
          textAlign: TextAlign.center,
        ),
        Text(
          'Score: ${today.score}/${today.total} ($percent%)',
          style: QuizTheme.heading,
          textAlign: TextAlign.center,
        ),
        const Text(
          'You can play once per day. Come back tomorrow!',
          style: QuizTheme.body,
          textAlign: TextAlign.center,
        ),
        if (today.best != null)
          Text(
            'Personal best: ${today.best}%',
            style: QuizTheme.body,
            textAlign: TextAlign.center,
          ),
        QuizButton(
          label: 'Go to Leaderboard',
          onPressed: () => LeaderboardScreen.open(context, widget.site),
        ),
        QuizButton(label: 'Refresh', color: ink, onPressed: _refresh),
      ],
    );
  }
}
