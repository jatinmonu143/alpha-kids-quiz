import '../auth/adult_gate.dart';

import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/app_links.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../../widgets/quiz_page.dart';
import '../admin/admin_screen.dart';
import '../auth/student_screen.dart';
import '../privacy/privacy_screen.dart';
import '../daily/daily_screen.dart';
import '../dashboard/dashboard_screen.dart';
import '../educator/educator_screen.dart';
import '../tests/join_screen.dart';
import '../leaderboard/leaderboard_screen.dart';
import '../reading/reading_screen.dart';
import '../quiz/quiz_models.dart';
import '../quiz/quiz_setup.dart';
import '../questions/question_bank.dart';
import 'home_header.dart';

const _activities = [
  (
    title: 'Comprehension',
    path: '/comprehension',
    action: 'Read',
    description:
        'Read short passages and answer questions to improve understanding.',
  ),
  (
    title: 'Daily Challenge',
    path: '/daily-challenge',
    action: 'Today',
    description:
        'A fresh challenge every day. Complete it to keep your streak!',
  ),
  (
    title: 'Tests',
    path: '/test',
    action: 'Join',
    description: 'Join a teacher test using an 8-digit code.',
  ),
  (
    title: 'Leaderboard',
    path: '/leaderboard',
    action: 'Rank',
    description: 'See the top players and try to reach the top 20.',
  ),
];

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.site, required this.openPage});

  final QuizSite site;
  final Future<bool> Function(Uri) openPage;

  @override
  State<HomeScreen> createState() => HomeScreenState();
}

class HomeScreenState extends State<HomeScreen> {
  late var _profiles = widget.site.profiles();
  bool _opening = false;
  bool _adultOpen = false;

  Future<void> openLink(AppLink link) async {
    if (_adultOpen) return;
    if (link.destination == Destination.test) {
      await _profiles.then<void>((_) {}, onError: (Object _) {});
      if (!mounted) return;
    }
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => switch (link.destination) {
          Destination.test => JoinScreen(site: widget.site, code: link.code),
          Destination.bank => QuestionBank(
            site: widget.site,
            subject: link.subject,
            grade: link.grade,
            slug: link.slug,
          ),
          Destination.leaderboard => LeaderboardScreen(site: widget.site),
        },
      ),
    );
    if (mounted && link.destination == Destination.test) await _refresh();
  }

  Future<void> _refresh() async {
    setState(() {
      _profiles = widget.site.profiles();
    });
    // The FutureBuilder below renders the retry action on failure.
    await _profiles.then<void>((_) {}, onError: (Object _) {});
  }

  Future<void> _open(String path, {String? subject}) async {
    if (_opening) return;
    _opening = true;
    try {
      if (const {
        '/admin',
        '/educator',
        '/educator/login',
        '/delete-account',
      }.contains(path)) {
        if (!await adultGate(context, 'Open adult controls.') || !mounted) {
          return;
        }
      }
      if (const {'/privacy', '/terms', '/delete-account'}.contains(path)) {
        await _profiles.then<void>((_) {}, onError: (Object _) {});
        if (!mounted) return;
        await Navigator.of(context).push<void>(
          MaterialPageRoute(
            builder: (_) => path == '/delete-account'
                ? DeleteAccountScreen(site: widget.site)
                : PolicyScreen(site: widget.site, kind: path.substring(1)),
          ),
        );
        if (mounted) await _refresh();
        return;
      }
      if (path == '/questions') {
        await Navigator.of(context).push<void>(
          MaterialPageRoute(builder: (_) => QuestionBank(site: widget.site)),
        );
        return;
      }
      if (path == '/admin') {
        _adultOpen = true;
        await Navigator.of(context).push<void>(
          MaterialPageRoute(
            settings: const RouteSettings(name: '/admin'),
            builder: (_) =>
                AdminScreen(site: widget.site, openPage: widget.openPage),
          ),
        );
        if (mounted) await _refresh();
        return;
      }
      if (path == '/leaderboard') {
        await LeaderboardScreen.open(context, widget.site);
        return;
      }
      if (const {'/test', '/educator', '/educator/login'}.contains(path)) {
        _adultOpen = path != '/test';
        await _profiles.then<void>((_) {}, onError: (Object _) {});
        if (!mounted) return;
        await Navigator.of(context).push<void>(
          MaterialPageRoute(
            builder: (_) => path == '/test'
                ? JoinScreen(site: widget.site)
                : EducatorScreen(site: widget.site),
          ),
        );
        if (mounted) await _refresh();
        return;
      }
      if (const {
        '/dashboard',
        '/quiz',
        '/daily-challenge',
        '/comprehension',
      }.contains(path)) {
        // Resolve the stored session before deciding whether to show login.
        await _profiles.then<void>((_) {}, onError: (Object _) {});
        if (!mounted) return;
        if (widget.site.student == null) {
          final signedIn = await StudentScreen.open(
            context,
            widget.site,
            allowGuest: path != '/dashboard',
          );
          if (!mounted) return;
          if (!signedIn) {
            await _refresh();
            return;
          }
        }
        await Navigator.of(context).push<void>(
          MaterialPageRoute(
            builder: (context) => switch (path) {
              '/dashboard' => DashboardScreen(site: widget.site),
              '/daily-challenge' => DailyScreen(site: widget.site),
              '/comprehension' => ReadingScreen(
                site: widget.site,
                openPage: widget.openPage,
              ),
              _ => QuizSetup(site: widget.site, subject: subject),
            },
          ),
        );
        if (mounted) await _refresh();
        return;
      }
      if (!await adultGate(context, 'Open the website.') || !mounted) return;
      if (await widget.openPage(widget.site.page(path))) {
        return;
      }
    } on PlatformException {
      // Use the same recovery action as a failed launch.
    } finally {
      if (_adultOpen) {
        _adultOpen = false;
        widget.site.lockAdults();
      }
      _opening = false;
    }
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: const Text('Could not open this page.'),
        action: SnackBarAction(
          label: 'Retry',
          onPressed: () => _open(path, subject: subject),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => QuizPage(
    onRefresh: _refresh,
    child: Column(
      children: [
        _header(),
        SafeArea(
          top: false,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1152),
            child: LayoutBuilder(builder: _content),
          ),
        ),
      ],
    ),
  );

  Widget _header() => FutureBuilder(
    future: _profiles,
    builder: (context, snapshot) => Column(
      children: [
        HomeHeader(
          student: snapshot.data?.student ?? 'Student',
          educator: 'Educator',
          navigate: _open,
        ),
        if (snapshot.hasError)
          SafeArea(
            top: false,
            bottom: false,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                children: [
                  const Expanded(
                    child: Text(
                      'Couldn’t load profiles.',
                      style: QuizTheme.body,
                    ),
                  ),
                  TextButton(
                    onPressed: _refresh,
                    style: TextButton.styleFrom(foregroundColor: Colors.white),
                    child: const Text('Retry'),
                  ),
                ],
              ),
            ),
          ),
      ],
    ),
  );
  Widget _content(BuildContext context, BoxConstraints size) {
    final tablet = size.maxWidth >= 768;
    final large = size.maxWidth >= 1024;
    final scale = MediaQuery.textScalerOf(context).scale(14) / 14;
    final available = size.maxWidth / (scale < 1 ? 1 : scale);
    return Padding(
      padding: EdgeInsets.symmetric(horizontal: 16, vertical: large ? 32 : 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            header: true,
            child: Text(
              'Learn. Play. Level Up.',
              style: QuizTheme.heading.copyWith(
                fontSize: tablet ? 36 : 20,
                letterSpacing: -.6,
              ),
            ),
          ),
          const SizedBox(height: 12),
          Text(
            'A kid-friendly learning adventure with quizzes, reading comprehension, daily challenges, teacher-led tests, and a leaderboard to track your progress.',
            style: QuizTheme.body.copyWith(fontSize: large ? 18 : 14),
          ),
          const SizedBox(height: 16),
          _HomeGrid(
            columns: available >= 768
                ? 4
                : available >= 300
                ? 2
                : 1,
            children: [
              for (final subject in subjects.entries)
                _subjectCard(subject.key, subject.value, large),
            ],
          ),
          const SizedBox(height: 16),
          _HomeGrid(
            columns: available >= 1024
                ? 4
                : available >= 768
                ? 2
                : 1,
            children: [
              for (final item in _activities) _activityCard(item, large),
            ],
          ),
          const SizedBox(height: 16),
          _activityCard((
            title: 'Question Bank',
            path: '/questions',
            action: 'Browse',
            description:
                'Explore topics by grade with answers and explanations.',
          ), large),
          const SizedBox(height: 16),
          _educatorCard(available >= 768),
          const SizedBox(height: 12),
          Wrap(
            alignment: WrapAlignment.center,
            children: [
              for (final link in const [
                ('Privacy Policy', '/privacy'),
                ('Terms and Conditions', '/terms'),
                ('Delete account', '/delete-account'),
              ])
                TextButton(
                  style: TextButton.styleFrom(foregroundColor: Colors.white),
                  onPressed: () => _open(link.$2),
                  child: Text(link.$1),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _activityCard(
    ({String title, String description, String action, String path}) item,
    bool large,
  ) {
    final copy = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          item.title,
          style: QuizTheme.heading.copyWith(fontSize: large ? 18 : 14),
        ),
        const SizedBox(height: 4),
        Text(item.description, style: QuizTheme.body),
      ],
    );
    final badge = Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
      decoration: BoxDecoration(
        color: QuizTheme.glass,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        item.action.toUpperCase(),
        style: const TextStyle(
          fontSize: 12,
          color: Colors.white,
          fontWeight: FontWeight.w800,
          letterSpacing: .3,
        ),
      ),
    );
    final narrow =
        MediaQuery.textScalerOf(context).scale(14) > 20 ||
        (large && MediaQuery.sizeOf(context).width < 1130);
    return QuizCard(
      onTap: () => _open(item.path),
      child: narrow
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [copy, const SizedBox(height: 12), badge],
            )
          : Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: copy),
                const SizedBox(width: 12),
                badge,
              ],
            ),
    );
  }

  Widget _subjectCard(String name, String icon, bool large) {
    void play() => _open('/quiz', subject: name);
    return QuizCard(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 20),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          SvgPicture.asset('assets/icon/$icon.svg', width: 50, height: 50),
          const SizedBox(height: 12),
          Expanded(
            child: Center(
              child: Text(
                name,
                textAlign: TextAlign.center,
                style: QuizTheme.heading.copyWith(fontSize: large ? 20 : 16),
              ),
            ),
          ),
          const SizedBox(height: 12),
          QuizButton(
            label: 'Play Now',
            compact: true,
            semanticLabel: 'Play $name',
            onPressed: play,
          ),
        ],
      ),
    );
  }

  Widget _educatorCard(bool horizontal) {
    const text = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Teacher & Parent', style: QuizTheme.heading),
        SizedBox(height: 4),
        Text(
          'Sign in with your approved email to create tests and view student progress.',
          style: QuizTheme.body,
        ),
      ],
    );
    final login = QuizButton(
      label: 'Teacher/Parent Login',
      onPressed: () => _open('/educator/login'),
    );
    return QuizCard(
      padding: const EdgeInsets.all(24),
      child: horizontal
          ? Row(
              children: [
                const Expanded(child: text),
                const SizedBox(width: 16),
                login,
              ],
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [text, const SizedBox(height: 12), login],
            ),
    );
  }
}

/// Two responsive rows can have different heights as the user's text size changes.
class _HomeGrid extends StatelessWidget {
  const _HomeGrid({required this.columns, required this.children});

  final int columns;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Column(
    spacing: 16,
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      for (var i = 0; i < children.length; i += columns)
        IntrinsicHeight(
          child: Row(
            spacing: 16,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final child in children.skip(i).take(columns))
                Expanded(child: child),
            ],
          ),
        ),
    ],
  );
}
