import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../quiz/quiz_field.dart';
import '../quiz/quiz_models.dart';
import '../quiz/quiz_play.dart';

class JoinScreen extends StatefulWidget {
  const JoinScreen({super.key, required this.site, this.code});
  final String? code;
  final QuizSite site;

  @override
  State<JoinScreen> createState() => _JoinScreenState();
}

class _JoinScreenState extends State<JoinScreen> {
  late final _name = widget.site.student?.name ?? 'Guest';
  late final _code = TextEditingController(text: widget.code);
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    if (_busy) return;
    final code = _code.text;
    if (!RegExp(r'^[0-9]{8}$').hasMatch(code)) {
      setState(() => _error = 'Please enter an 8-digit test code.');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await widget.site.api('/api/tests/$code');
      final test = data['test'];
      final questions = [
        for (final q in data['questions'] as List)
          Question.fromJson(q, forTest: true),
      ];
      if (questions.isEmpty) {
        throw const SiteError('This test has no questions.');
      }
      final round = QuizRound(
        questions: questions,
        subject: test['subject'],
        grade: test['grade'],
        name: _name,
        studentId: widget.site.student?.id ?? '',
        goal: 0,
        exam: (
          code: code,
          title: test['title'] as String,
          term: test['term'] as String,
        ),
      );
      if (!mounted) return;
      Navigator.of(context).pushReplacement<void, void>(
        MaterialPageRoute(
          builder: (_) => RoundScreen(round: round, site: widget.site),
        ),
      );
    } on SiteError catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Couldn’t load the test. Check your connection and try again.';
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => LearningPage(
    title: 'Join a Test',
    width: 512,
    children: [
      const Text(
        'Enter the 8-digit test code from your teacher. Your score appears after submission.',
        style: QuizTheme.body,
      ),
      QuizCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 16,
          children: [
            Text('Player · $_name', style: QuizTheme.heading),
            const Text(
              'Your answers and score will be shared with the test creator. Guests appear as Guest.',
              style: QuizTheme.body,
            ),
            QuizTextField(
              controller: _code,
              label: 'Test Code (8 digits)',
              hint: '12345678',
              type: TextInputType.number,
              maxLength: 8,
            ),
            if (_error != null)
              Semantics(
                liveRegion: true,
                child: Text(_error!, style: QuizTheme.body),
              ),
            QuizButton(
              label: _busy ? 'Loading…' : 'Start Test',
              color: ink,
              onPressed: _busy ? null : _start,
            ),
          ],
        ),
      ),
      Text(
        widget.site.student == null
            ? 'You’re joining as a guest. Sign in from Home first for a saved answer review.'
            : 'Your report will also appear in your student dashboard.',
        style: QuizTheme.body,
      ),
    ],
  );
}
