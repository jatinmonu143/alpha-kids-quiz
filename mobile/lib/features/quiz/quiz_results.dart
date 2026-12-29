import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../auth/student_screen.dart';
import '../certificate/certificate.dart';
import '../certificate/certificate_screen.dart';
import '../leaderboard/leaderboard_screen.dart';
import '../daily/daily_countdown.dart';
import '../rewards/rewards.dart';
import 'quiz_field.dart';
import 'answer_review.dart';
import 'quiz_models.dart';

class QuizResults extends StatefulWidget {
  const QuizResults({
    super.key,
    required this.round,
    required this.site,
    required this.retry,
  });
  final QuizRound round;
  final QuizSite site;
  final VoidCallback retry;

  @override
  State<QuizResults> createState() => _QuizResultsState();
}

class _QuizResultsState extends State<QuizResults> {
  QuizRound get _round => widget.round;
  bool _saving = false;
  bool _saved = false;
  String? _failure;
  int? _best;
  bool _newBest = false;
  bool _conflict = false;
  Map<String, dynamic>? _reward;
  List<Choice> _review = [];

  List<Choice> _testReview(dynamic review) {
    if (_round.studentId.isEmpty ||
        review is! List ||
        review.length != _round.answers.length) {
      return [];
    }
    final graded = <Choice>[];
    for (final (i, answer) in _round.answers.indexed) {
      final question = Question.fromJson(review[i]);
      if (question.id != answer.question.id) return [];
      graded.add((question: question, selected: answer.selected));
    }
    return graded;
  }

  @override
  void initState() {
    super.initState();
    if (!_round.practice &&
        (_round.exam != null || _round.studentId.isNotEmpty)) {
      _save();
    }
  }

  Future<void> _save() async {
    if (_saving || _saved || _round.practice) return;
    setState(() {
      _saving = true;
      _failure = null;
    });
    try {
      if (_round.studentId.isNotEmpty &&
          widget.site.student == null &&
          !await StudentScreen.open(context, widget.site)) {
        _failure = 'Sign in to save your score.';
        return;
      }
      if ((widget.site.student?.id ?? '') != _round.studentId) {
        _failure = 'This score belongs to a different student.';
        return;
      }
      final data = await widget.site.api(
        _round.endpoint,
        data: _round.submission(),
      );
      final score = data['score'];
      if (data['ok'] != true ||
          score is! int ||
          score < 0 ||
          score > _round.questions.length ||
          (_round.exam == null && score != _round.score) ||
          data['total'] != _round.questions.length) {
        throw const SiteError('The saved result could not be confirmed.');
      }
      if (_round.exam != null) {
        _review = _testReview(data['review']);
      }
      _saved = true;
      _reward = data;
      if (_round.daily != null) {
        _best = data['best'] as int?;
        _newBest = _round.percent > (_round.daily!.best ?? 0);
      } else if (_round.standard) {
        await _recordBest();
      }
    } on SiteError catch (e) {
      _conflict = e.status == 409;
      _failure = e.message;
    } catch (_) {
      _failure =
          'Couldn’t confirm your score. Check your connection and retry.';
    } finally {
      if (mounted) {
        setState(() {
          _saving = false;
        });
      }
    }
  }

  Future<void> _recordBest() async {
    final round = _round;
    try {
      final prefs = await SharedPreferences.getInstance();
      final key = 'best_${round.studentId}_${round.subject}_${round.grade}';
      final previous = prefs.getInt(key) ?? 0;
      _newBest = round.percent > previous;
      _best = _newBest ? round.percent : previous;
      if (_newBest) await prefs.setInt(key, round.percent);
    } on Exception {
      // A local best is optional. The saved attempt remains authoritative.
    }
  }

  Future<void> _showCertificate(Certificate certificate) async {
    final playAgain = await CertificateScreen.open(context, certificate);
    if (mounted && playAgain == true) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final round = _round;
    final pending = round.exam != null && !_saved;
    final score = round.exam == null ? round.score : _reward?['score'] as int?;
    final percent = score == null
        ? 0
        : (score * 100 / round.questions.length).round();
    final message = pending ? 'Test complete' : resultMessage(percent);
    final review = round.exam == null ? round.answers : _review;
    final certificate = Certificate.fromJson(_reward?['certificate']);
    final streak = _reward?['streak'] as int?;
    final met = round.score >= round.goal;
    return LearningPage(
      title: round.exam != null
          ? 'Test Results'
          : round.daily != null
          ? 'Daily Challenge'
          : round.story != null
          ? 'Comprehension Result'
          : 'Results',
      children: [
        if (round.exam != null)
          Text('${round.exam!.title} · ${round.name}', style: QuizTheme.body),
        if (round.story != null)
          Text('${round.story!.title} · ${round.name}', style: QuizTheme.body),
        if (round.daily != null) ...[
          if (streak != null) DailyStreak(streak),
          DailyCountdown(date: round.daily!.date),
        ],
        if (!pending)
          Text(
            '${round.subject} · Score: $score/${round.questions.length} ($percent%)${round.practice ? ' · Practice Round' : ''}',
            style: QuizTheme.heading.copyWith(fontSize: 18),
          ),
        if (_best != null)
          Text('Personal best: $_best%', style: QuizTheme.body),
        QuizCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 12,
            children: [
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: Colors.white70,
                  borderRadius: BorderRadius.circular(24),
                ),
                child: Column(
                  spacing: 8,
                  children: [
                    const Icon(
                      Icons.emoji_events_rounded,
                      size: 58,
                      color: Color(0xFFF59E0B),
                    ),
                    Text(
                      message,
                      textAlign: TextAlign.center,
                      style: QuizTheme.heading.copyWith(
                        color: ink,
                        fontSize: 24,
                      ),
                    ),
                    Text(
                      round.practice
                          ? 'Practice round · No stars awarded'
                          : round.studentId.isEmpty && round.exam == null
                          ? 'Guest practice · Progress not saved'
                          : _saved
                          ? round.exam != null
                                ? 'Test submitted successfully!'
                                : 'You earned ${_reward?['starsEarned'] ?? round.score * 10} stars!'
                          : _saving
                          ? 'Saving score…'
                          : 'Score not confirmed',
                      style: const TextStyle(color: ink, fontSize: 16),
                      textAlign: TextAlign.center,
                    ),
                    if (_reward?['levelStart'] != null) LevelProgress(_reward!),
                    for (final badge in _reward?['newBadges'] ?? [])
                      reviewBadge(
                        '${badge['name']} unlocked!',
                        const Color(0xFFFFE87D),
                      ),
                    if (round.standard)
                      reviewBadge(
                        met ? 'Goal achieved!' : 'Goal: ${round.goal} correct',
                        met ? const Color(0xFFB9F8CF) : Colors.white,
                      ),
                    if (_newBest)
                      reviewBadge(
                        'New personal best!',
                        const Color(0xFFFFE87D),
                      ),
                  ],
                ),
              ),
              if (_failure != null) ...[
                Semantics(
                  liveRegion: true,
                  child: Text(_failure!, style: QuizTheme.body),
                ),
                if (!_conflict)
                  QuizButton(
                    label:
                        _round.studentId.isNotEmpty &&
                            widget.site.student == null
                        ? 'Sign in to save'
                        : 'Retry save',
                    onPressed: _save,
                  ),
              ],
              QuizButton(
                label: round.exam != null
                    ? 'Home'
                    : round.daily != null
                    ? 'Refresh challenge'
                    : 'Play Again',
                color: const Color(0xFFF59E0B),
                onPressed: _saving ? null : () => Navigator.of(context).pop(),
              ),
              if (round.standard)
                QuizButton(
                  label: 'Retry Wrong Ones',
                  onPressed: !_saving && round.wrong.isNotEmpty
                      ? widget.retry
                      : null,
                ),
              if (round.exam == null)
                QuizButton(
                  label: 'Go to Leaderboard',
                  onPressed: () => LeaderboardScreen.open(context, widget.site),
                ),
              if (round.standard &&
                  !round.practice &&
                  _saved &&
                  certificate != null &&
                  certificate.percent == round.percent &&
                  certificate.subject == round.subject)
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: const Color(0xFFECFDF5),
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: 12,
                    children: [
                      const Text(
                        'Certificate unlocked!',
                        style: TextStyle(
                          color: ink,
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      QuizButton(
                        label: 'Download Certificate PDF',
                        color: const Color(0xFFFF3949),
                        onPressed: () => _showCertificate(certificate),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
        if (review.isNotEmpty)
          QuizCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 12,
              children: [
                const Text('Review', style: QuizTheme.heading),
                for (final (index, answer) in review.indexed)
                  AnswerReview(index + 1, answer),
              ],
            ),
          ),
      ],
    );
  }
}
