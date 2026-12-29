import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../auth/student_screen.dart';
import '../certificate/certificate.dart';
import '../certificate/certificate_screen.dart';
import '../leaderboard/leaderboard_screen.dart';
import '../quiz/quiz_field.dart';
import '../tests/report_screen.dart';
import '../rewards/rewards.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key, required this.site});
  final QuizSite site;
  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _Attempt {
  _Attempt(Map<String, dynamic> row)
    : mode = row['mode'] as String,
      subject = row['subject'] as String,
      score = row['score'] as int,
      total = row['total'] as int,
      created = DateTime.parse(row['createdAt']).toLocal(),
      certificate = Certificate.fromJson(row['certificate']);
  final String mode, subject;
  final int score, total;
  final DateTime created;
  final Certificate? certificate;

  int get percent => total > 0 ? (score * 100 / total).round() : 0;
  String get title => switch (mode) {
    'daily' => 'Daily Challenge · $subject',
    'comprehension' => subject,
    _ => 'Quiz · $subject',
  };
}

class _Dashboard {
  _Dashboard(this.data)
    : name = data['name'] as String,
      stars = data['stars'] as int,
      level = data['level'] as int,
      streak = data['streak'] as int,
      tests = [for (final item in data['tests'] ?? []) TestScore(item)],
      attempts = [for (final item in data['attempts'] as List) _Attempt(item)],
      badges = List<Map<String, dynamic>>.from(data['badges']) {
    badges.sort(
      (a, b) => (b['earnedAt'] as String? ?? '').compareTo(
        a['earnedAt'] as String? ?? '',
      ),
    );
  }
  final Map<String, dynamic> data;
  final String name;
  final int stars, level, streak;
  final List<TestScore> tests;
  final List<_Attempt> attempts;
  final List<Map<String, dynamic>> badges;
  int get earned => badges.where((badge) => badge['earned'] == true).length;
}

class _DashboardScreenState extends State<DashboardScreen> {
  late Future<_Dashboard> _dashboard = _load();
  bool _busy = false;
  final _badgesKey = GlobalKey();

  Future<_Dashboard> _load() async =>
      _Dashboard(await widget.site.api('/api/dashboard'));

  Future<void> _refresh() async {
    if (_busy) return;
    if (widget.site.student == null) {
      if (!await StudentScreen.open(context, widget.site) || !mounted) return;
    }
    final next = _load();
    setState(() {
      _dashboard = next;
    });
    await _dashboard.then<void>((_) {}, onError: (Object _) {});
  }

  Future<void> _logout() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await widget.site.logout();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Could not complete sign-out with the server.'),
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        Navigator.of(context).pop();
      }
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_busy,
    child: LearningPage(
      title: 'Student Dashboard',
      width: 1024,
      onRefresh: _refresh,
      onBack: _busy ? () {} : null,
      trailing: IconButton(
        tooltip: 'Refresh',
        onPressed: _busy ? null : _refresh,
        icon: const Icon(Icons.refresh),
      ),
      children: [
        FutureBuilder(
          future: _dashboard,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError) {
              final expired = widget.site.student == null;
              return QuizCard(
                child: Column(
                  spacing: 14,
                  children: [
                    Text(
                      expired
                          ? 'Please sign in again.'
                          : 'Could not load your dashboard.',
                      style: QuizTheme.body,
                    ),
                    QuizButton(
                      label: expired ? 'Sign in again' : 'Retry',
                      onPressed: _refresh,
                    ),
                  ],
                ),
              );
            }
            return _content(snapshot.requireData);
          },
        ),
        if (widget.site.student != null)
          QuizButton(
            label: _busy ? 'Please wait…' : 'Logout',
            onPressed: _busy ? null : _logout,
            color: ink,
          ),
      ],
    ),
  );

  Widget _content(_Dashboard summary) {
    final attempts = _history(summary.attempts);
    final badges = RewardsCard(key: _badgesKey, badges: summary.badges);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 16,
      children: [
        Text(
          'Welcome, ${summary.name}',
          style: QuizTheme.heading.copyWith(fontSize: 26),
        ),
        const Text(
          'Track your learning progress and achievements.',
          style: QuizTheme.body,
        ),
        LayoutBuilder(
          builder: (context, size) {
            final vertical =
                size.maxWidth < MediaQuery.textScalerOf(context).scale(290);
            final stats = [
              _stat(
                'Stars',
                summary.stars,
                Icons.star_rounded,
                Colors.amberAccent,
              ),
              _stat(
                'Level',
                summary.level,
                Icons.workspace_premium_rounded,
                const Color(0xFF81F7E0),
              ),
              _stat(
                'Badges',
                summary.earned,
                Icons.military_tech_rounded,
                const Color(0xFFFFD3F0),
                onTap: () {
                  final target = _badgesKey.currentContext;
                  if (target != null) {
                    Scrollable.ensureVisible(
                      target,
                      duration: const Duration(milliseconds: 280),
                    );
                  }
                },
              ),
            ];
            return vertical
                ? Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: 8,
                    children: stats,
                  )
                : IntrinsicHeight(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      spacing: 8,
                      children: [
                        for (final stat in stats) Expanded(child: stat),
                      ],
                    ),
                  );
          },
        ),
        QuizCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 12,
            children: [
              const Text('My Rewards', style: QuizTheme.heading),
              Container(
                decoration: BoxDecoration(
                  color: Colors.white70,
                  borderRadius: BorderRadius.circular(12),
                ),
                padding: const EdgeInsets.all(14),
                child: LevelProgress(summary.data, showTotal: false),
              ),
              if (summary.streak > 0) DailyStreak(summary.streak),
              if (summary.data['best'] != null)
                Text(
                  'Daily personal best: ${summary.data['best']}%',
                  style: QuizTheme.body,
                ),
              QuizButton(
                label: 'Go to Leaderboard',
                compact: true,
                onPressed: () => LeaderboardScreen.open(context, widget.site),
              ),
            ],
          ),
        ),
        if (summary.tests.isNotEmpty)
          QuizCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 12,
              children: [
                const Text('My Test Reports', style: QuizTheme.heading),
                for (final score in summary.tests)
                  ScoreTile(score: score, site: widget.site),
              ],
            ),
          ),
        LayoutBuilder(
          builder: (context, size) {
            if (size.maxWidth >= 760 &&
                MediaQuery.textScalerOf(context).scale(16) < 22) {
              return Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 16,
                children: [
                  Expanded(child: attempts),
                  Expanded(child: badges),
                ],
              );
            }
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 16,
              children: [attempts, badges],
            );
          },
        ),
      ],
    );
  }

  Widget _stat(
    String label,
    int count,
    IconData icon,
    Color color, {
    VoidCallback? onTap,
  }) => QuizCard(
    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 14),
    onTap: onTap,
    child: Column(
      mainAxisAlignment: MainAxisAlignment.center,
      spacing: 6,
      children: [
        Text(
          label,
          style: QuizTheme.body.copyWith(fontWeight: FontWeight.w800),
        ),
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 4,
          children: [
            Icon(icon, color: color, size: 26),
            Text('$count', style: QuizTheme.heading.copyWith(fontSize: 24)),
          ],
        ),
      ],
    ),
  );

  Widget _history(List<_Attempt> attempts) => QuizCard(
    padding: const EdgeInsets.all(14),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 10,
      children: [
        const Text('Recent Attempts', style: QuizTheme.heading),
        const Text(
          'Your last 20 quizzes, stories and daily challenges.',
          style: QuizTheme.body,
        ),
        if (attempts.isEmpty)
          const Text(
            'No attempts yet. Start with a quiz!',
            style: QuizTheme.body,
          ),
        for (final item in attempts) _attempt(item),
      ],
    ),
  );

  Widget _attempt(_Attempt item) {
    final locale = MaterialLocalizations.of(context);
    final day = locale.formatShortDate(item.created);
    final time = locale.formatTimeOfDay(
      TimeOfDay.fromDateTime(item.created),
      alwaysUse24HourFormat: MediaQuery.alwaysUse24HourFormatOf(context),
    );
    final cert = item.certificate;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white70,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: Colors.white60),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 6,
        children: [
          Text(
            item.title,
            style: const TextStyle(
              color: ink,
              fontSize: 15,
              fontWeight: FontWeight.w800,
            ),
          ),
          Wrap(
            spacing: 10,
            runSpacing: 4,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                '$day · $time',
                style: const TextStyle(color: ink, fontSize: 12),
              ),
              Text(
                '${item.score}/${item.total} (${item.percent}%)',
                style: const TextStyle(
                  color: ink,
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
          if (item.mode == 'quiz' &&
              cert != null &&
              cert.subject == item.subject &&
              cert.percent == item.percent)
            TextButton.icon(
              style: TextButton.styleFrom(
                foregroundColor: ink,
                backgroundColor: Colors.white70,
              ),
              onPressed: () =>
                  CertificateScreen.open(context, cert, fromDashboard: true),
              icon: const Icon(Icons.workspace_premium_rounded, size: 20),
              label: const Text('View Certificate'),
            ),
        ],
      ),
    );
  }
}
