import 'review_screen.dart';

import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../../widgets/quiz_form.dart';
import '../quiz/quiz_field.dart';
import 'access_screen.dart';
import 'monitoring_screen.dart';
import 'admin_common.dart';
import 'generator_screen.dart';
import 'questions_screen.dart';
import 'reading_screen.dart';
import 'tests_screen.dart';
import 'topics_screen.dart';

class AdminScreen extends StatefulWidget {
  const AdminScreen({super.key, required this.site, required this.openPage});
  final QuizSite site;
  final Future<bool> Function(Uri) openPage;

  @override
  State<AdminScreen> createState() => _AdminScreenState();
}

class _AdminScreenState extends AdminState<AdminScreen> {
  final _username = TextEditingController();
  final _password = TextEditingController();
  Json? _summary;
  bool _checking = true;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  @override
  void dispose() {
    _username.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _refresh() => run(() async {
    _summary = await widget.site.adminSummary();
    _checking = false;
  });

  void _login() {
    if (_username.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => error = 'Enter your username and password.');
      return;
    }
    FocusScope.of(context).unfocus();
    run(() async {
      final password = _password.text;
      _password.clear();
      await widget.site.loginAdmin(_username.text, password);
      if (!mounted) return;
      _username.clear();
      _checking = true;
      _summary = await widget.site.adminSummary();
      _checking = false;
    });
  }

  Future<void> _logout() => run(() async {
    _summary = null;
    _checking = false;
    await widget.site.logoutAdmin();
  });

  Future<void> _open(Widget screen) async {
    await Navigator.of(context)
        .push<void>(MaterialPageRoute(builder: (_) => screen));
    if (mounted) await _refresh();
  }

  @override
  Widget build(BuildContext context) {
    final data = _summary;
    final site = widget.site;
    if (_checking) {
      return LearningPage(
        title: 'Admin Panel',
        children: [
          if (busy) const Center(child: CircularProgressIndicator()),
          if (error != null) ...[
            Text(error!, style: QuizTheme.body),
            QuizButton(label: 'Retry', onPressed: _refresh),
            QuizButton(
              label: 'Logout Admin',
              color: danger,
              onPressed: _logout,
            ),
          ],
        ],
      );
    }
    if (data == null) {
      return QuizFormPage(
        title: 'Admin Login',
        description: 'Sign in with your administrator account.',
        busy: busy,
        error: error,
        action: 'Login',
        busyLabel: 'Signing in…',
        submit: _login,
        children: [
          const Icon(
            Icons.admin_panel_settings_rounded,
            size: 60,
            color: Colors.white,
          ),
          QuizTextField(
            controller: _username,
            label: 'Username',
            hint: 'Admin username',
            type: TextInputType.text,
            maxLength: null,
          ),
          QuizTextField(
            controller: _password,
            label: 'Password',
            hint: 'Password',
            type: TextInputType.visiblePassword,
            maxLength: null,
            obscure: true,
            onSubmitted: (_) => _login(),
          ),
        ],
      );
    }
    final cards = [
      _card(
        Icons.quiz_rounded,
        'Questions',
        "${data['questions']} questions in the bank",
        'Manage questions',
        () => _open(QuestionsScreen(site: site)),
      ),
      _card(
        Icons.auto_awesome_rounded,
        'AI Quiz Generator',
        'Generate and save multiple-choice questions.',
        'Generate',
        () => _open(GeneratorScreen(site: site)),
      ),
      _card(
        Icons.calculate_rounded,
        'AI Math Generator',
        'Create arithmetic questions and word problems by difficulty.',
        'Generate Math',
        () => _open(GeneratorScreen(site: site, mathOnly: true)),
      ),
      _card(
        Icons.school_rounded,
        'Teacher/Parent Access',
        "${data['pending']} pending · ${data['allowed']} active rules",
        'Review access',
        () => _open(AccessScreen(site: site)),
      ),
      _card(
        Icons.folder_rounded,
        'Topics',
        "${data['topics']} question bank topics",
        'Manage topics',
        () => _open(TopicsScreen(site: site)),
      ),
      _card(
        Icons.auto_stories_rounded,
        'AI Reading',
        "${data['passages']} reading passages",
        'Manage Reading',
        () => _open(AdminReadingScreen(site: site, openPage: widget.openPage)),
      ),
      _card(
        Icons.assignment_rounded,
        'Tests',
        "${data['tests']} term tests",
        'Manage Tests',
        () => _open(AdminTestsScreen(site: site)),
      ),
      _card(
        Icons.monitor_heart_outlined,
        'Service monitoring',
        'Review app errors, AI failures and rate limits for the last seven days.',
        'View monitoring',
        () => _open(MonitoringScreen(site: site)),
      ),
      _card(
        Icons.shield_outlined,
        'Content safety',
        'Review generated questions, stories and safety reports.',
        'Review content',
        () => _open(ReviewScreen(site: site)),
      ),
    ];
    return LearningPage(
      title: 'Admin Panel',
      width: 1080,
      onRefresh: _refresh,
      trailing: IconButton(
        onPressed: busy ? null : _refresh,
        tooltip: 'Refresh',
        icon: const Icon(Icons.refresh),
      ),
      children: [
        const Text(
          'Manage questions and generate new content with AI.',
          style: QuizTheme.body,
        ),
        if (busy) const LinearProgressIndicator(),
        if (error != null) Text(error!, style: QuizTheme.body),
        LayoutBuilder(
          builder: (context, size) {
            final columns =
                (size.maxWidth / MediaQuery.textScalerOf(context).scale(306))
                    .floor()
                    .clamp(1, 3);
            return Wrap(
              spacing: 14,
              runSpacing: 14,
              children: [
                for (final card in cards)
                  SizedBox(
                    width: (size.maxWidth - (columns - 1) * 14) / columns,
                    child: card,
                  ),
              ],
            );
          },
        ),
        QuizButton(
          label: 'Logout Admin',
          color: danger,
          onPressed: busy ? null : _logout,
        ),
      ],
    );
  }

  Widget _card(
    IconData icon,
    String title,
    String info,
    String action,
    VoidCallback open,
  ) => QuizCard(
    padding: const EdgeInsets.all(16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 10,
      children: [
        Row(
          spacing: 10,
          children: [
            Icon(icon, size: 28, color: Colors.amberAccent),
            Expanded(child: Text(title, style: QuizTheme.heading)),
          ],
        ),
        Text(info, style: QuizTheme.body),
        QuizButton(label: action, color: ink, onPressed: busy ? null : open),
      ],
    ),
  );
}
