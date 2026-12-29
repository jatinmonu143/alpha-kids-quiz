import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../auth/email_screen.dart';
import 'family_screen.dart';
import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../quiz/quiz_field.dart';
import '../tests/report_screen.dart';
import 'educator_forms.dart';
import 'test_details.dart';

class EducatorScreen extends StatefulWidget {
  const EducatorScreen({super.key, required this.site});
  final QuizSite site;
  @override
  State<EducatorScreen> createState() => _EducatorScreenState();
}

class _EducatorScreenState extends State<EducatorScreen> {
  QuizSite get site => widget.site;
  bool _busy = false;
  String? _message;
  Map<String, dynamic>? _data;
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    if (site.educator != null) _refresh();
  }

  Future<void> _refresh() async {
    if (_loading || site.educator == null) return;
    setState(() {
      _loading = true;
      _message = null;
    });
    try {
      _data = await site.api('/api/educator/tests');
    } on SiteError catch (e) {
      _message = e.message;
    } catch (_) {
      _message = 'Couldn’t load your tests. Check your connection and retry.';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _authenticate() async {
    if (_busy || _loading) return;
    setState(() {
      _busy = true;
      _message = null;
      _data = null;
    });
    final login = site.educator == null;
    try {
      if (login) {
        final ok = await Navigator.of(context).push<bool>(
          MaterialPageRoute(builder: (_) => EmailScreen(site: site)),
        );
        if (ok == true && mounted) await _refresh();
      } else {
        await site.logoutEducator();
      }
    } on SiteError catch (e) {
      _message = e.message;
    } catch (_) {
      _message = login
          ? 'Email sign-in failed. Please try again.'
          : 'Couldn’t confirm logout with the server.';
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _register() async {
    final sent = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => RegistrationScreen(site: site)),
    );
    if (sent == true && mounted) {
      setState(
        () => _message =
            'Thanks! We received your details and will review your request.',
      );
    }
  }

  Future<void> _create(bool ai) async {
    final created = await Navigator.of(context).push<CreatedTest>(
      MaterialPageRoute(
        builder: (_) => CreateTestScreen(
          site: site,
          ai: ai,
          remaining: _data?['remaining'],
        ),
      ),
    );
    if (!mounted) return;
    if (created != null) {
      await _details(
        created.id,
        fallback: created.fallback,
        code: created.code,
      );
    } else if (site.educator == null) {
      setState(() => _message = 'Please sign in again.');
    }
  }

  Future<void> _details(
    String id, {
    bool fallback = false,
    String? code,
  }) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) =>
            TestDetails(site: site, id: id, fallback: fallback, newCode: code),
      ),
    );
    if (!mounted) return;
    if (site.educator == null) {
      setState(() => _message = 'Please sign in again.');
    } else {
      await _refresh();
    }
  }

  @override
  Widget build(BuildContext context) {
    final profile = site.educator;
    final tests = _data?['tests'] as List? ?? [];
    return PopScope(
      canPop: !_busy,
      child: LearningPage(
        title: profile == null
            ? 'Teacher/Parent Login'
            : 'Teacher/Parent Portal',
        onBack: _busy ? () {} : null,
        onRefresh: profile == null || _busy ? null : _refresh,
        trailing: profile == null
            ? null
            : IconButton(
                tooltip: 'Logout',
                onPressed: _busy || _loading ? null : _authenticate,
                icon: const Icon(Icons.logout_rounded),
              ),
        children: [
          if (profile == null) ...[
            const Text(
              'Sign in with your approved email.',
              style: QuizTheme.body,
            ),
            QuizCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 16,
                children: [
                  SvgPicture.asset('assets/icon/teacher.svg', height: 86),
                  if (_message != null)
                    Semantics(
                      liveRegion: true,
                      child: Text(_message!, style: QuizTheme.body),
                    ),
                  QuizButton(
                    label: _busy ? 'Please wait…' : 'Continue with email',
                    onPressed: _busy ? null : _authenticate,
                  ),
                  const Text(
                    'Need teacher or parent access?',
                    style: QuizTheme.body,
                    textAlign: TextAlign.center,
                  ),
                  QuizButton(
                    label: 'Register your details',
                    color: ink,
                    onPressed: _busy ? null : _register,
                  ),
                ],
              ),
            ),
          ] else ...[
            Row(
              spacing: 14,
              children: [
                SvgPicture.asset('assets/icon/teacher.svg', height: 54),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(profile.name, style: QuizTheme.heading),
                      Text(
                        '${profile.role} · ${profile.email}',
                        style: QuizTheme.body,
                      ),
                    ],
                  ),
                ),
              ],
            ),
            if (profile.role == 'Parent')
              QuizButton(
                label: 'Child profiles',
                onPressed: () => Navigator.of(context).push<void>(
                  MaterialPageRoute(builder: (_) => FamilyScreen(site: site)),
                ),
              ),
            QuizCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 12,
                children: [
                  const Text('Create Student Test', style: QuizTheme.heading),
                  const Text(
                    'Build a term test and share the 8-digit access code with learners.',
                    style: QuizTheme.body,
                  ),
                  QuizButton(
                    label: 'Create Test',
                    color: ink,
                    onPressed: _busy ? null : () => _create(false),
                  ),
                  QuizButton(
                    label: 'AI Generate',
                    onPressed: _busy ? null : () => _create(true),
                  ),
                  if (_data != null)
                    Text(
                      "${_data!['remaining']} AI questions left today",
                      style: QuizTheme.body,
                      textAlign: TextAlign.center,
                    ),
                ],
              ),
            ),
            Row(
              children: [
                const Expanded(
                  child: Text('My Tests', style: QuizTheme.heading),
                ),
                IconButton(
                  tooltip: 'Refresh',
                  icon: const Icon(Icons.refresh),
                  onPressed: _loading || _busy ? null : _refresh,
                ),
              ],
            ),
            if (_loading)
              const LinearProgressIndicator()
            else if (_message != null) ...[
              Text(_message!, style: QuizTheme.body),
              QuizButton(label: 'Retry', onPressed: _refresh),
            ] else if (tests.isEmpty)
              const Text(
                'Your tests and student reports will appear here.',
                style: QuizTheme.body,
              ),
            for (final test in tests)
              QuizCard(
                onTap: () => _details(test['id']),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 8,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(test['title'], style: QuizTheme.heading),
                        ),
                        const Icon(Icons.chevron_right),
                      ],
                    ),
                    Text(testDetails(test), style: QuizTheme.body),
                    Text(
                      "${test['questionCount']} questions · ${test['submissions']} submissions",
                      style: QuizTheme.body,
                    ),
                    Text(
                      test['pendingReview'] == true
                          ? 'Awaiting review'
                          : "Code ${test['accessCode']}",
                      style: QuizTheme.heading.copyWith(
                        letterSpacing: 1.4,
                        fontSize: 17,
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }
}
