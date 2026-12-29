import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_card.dart';
import 'quiz_models.dart';
import 'quiz_play.dart';

class QuizSetup extends StatefulWidget {
  const QuizSetup({super.key, required this.site, this.subject});
  final QuizSite site;
  final String? subject;

  @override
  State<QuizSetup> createState() => _QuizSetupState();
}

class _QuizSetupState extends State<QuizSetup> {
  late final _student = widget.site.student!;
  late final _settings = widget.site.settings;
  late String _subject = widget.subject ?? subjects.keys.first;
  late int _grade = _settings.grade;
  late int _goal = (_settings.count * .7).round().clamp(1, _settings.count);
  String? _error;
  List<({String subject, int grade})> _available = [];
  bool _loading = false;
  bool _edited = false;
  String get _key => 'quiz_${_student.id}';

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      if (!mounted || _edited || _loading) return;
      setState(() {
        final last = prefs.getString('${_key}_subject');
        if (widget.subject == null && subjects.containsKey(last)) {
          _subject = last!;
        }
        _grade = (prefs.getInt('${_key}_grade') ?? _grade).clamp(1, 12);
        _goal = (prefs.getInt('${_key}_goal') ?? _goal).clamp(
          1,
          _settings.count,
        );
      });
    } on Exception {
      // The quiz can use the server defaults if local preferences are unavailable.
    }
  }

  Future<void> _remember() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await Future.wait([
        prefs.setString('${_key}_subject', _subject),
        prefs.setInt('${_key}_grade', _grade),
        prefs.setInt('${_key}_goal', _goal),
      ]);
    } on Exception {
      // Local preferences are optional.
    }
  }

  Future<void> _start() async {
    if (_loading) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _loading = true;
      _error = null;
      _available = [];
    });
    try {
      final data = await widget.site.api(
        '/api/quiz/questions',
        query: {
          'subject': _subject,
          'grade': '$_grade',
          'limit': '${_settings.count}',
          'suggest': '1',
        },
      );
      final questions = (data['questions'] as List)
          .map((json) => Question.fromJson(json))
          .toList();
      if (questions.isEmpty) {
        _available = [
          for (final item in (data['available'] as List? ?? []))
            if (subjects.containsKey(item['subject']))
              (subject: item['subject'] as String, grade: item['grade'] as int),
        ];
        throw const SiteError(
          'No questions yet. Try a different subject or grade.',
        );
      }
      await _remember();
      if (!mounted) return;
      final round = QuizRound(
        questions: questions,
        subject: _subject,
        grade: _grade,
        goal: _goal,
        name: _student.name,
        studentId: _student.id,
      );
      await Navigator.of(context).push<void>(
        MaterialPageRoute(
          builder: (_) => RoundScreen(round: round, site: widget.site),
        ),
      );
      if (mounted && widget.site.student?.id != _student.id) {
        Navigator.of(context).pop();
      }
    } on SiteError catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Could not load questions. Please try again.';
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  Widget _choice(String subject, String icon) {
    final active = subject == _subject;
    return Semantics(
      button: true,
      selected: active,
      child: Material(
        color: active ? const Color(0x99FFFFFF) : Colors.black12,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(8),
          side: const BorderSide(color: Colors.white30),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => setState(() {
            _edited = true;
            _subject = subject;
          }),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                SvgPicture.asset(
                  'assets/icon/$icon.svg',
                  height: 50,
                  width: 50,
                ),
                const SizedBox(height: 8),
                Text(
                  subject.toUpperCase(),
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: active ? Colors.black : Colors.white,
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final columns =
        MediaQuery.sizeOf(context).width >= 768 &&
            MediaQuery.textScalerOf(context).scale(14) < 19
        ? 4
        : 2;
    return LearningPage(
      title: 'Quiz Time!',
      children: [
        Text(
          widget.site.guest
              ? 'Guest practice · Results stay on this screen.'
              : 'Up to ${_settings.count} questions, ${_settings.seconds} seconds each. Get 10 stars for every correct answer.',
          style: QuizTheme.body,
        ),
        const Text(
          'Pick your subject and grade, set a goal, and go. You’ll see a quick review at the end.',
          style: QuizTheme.body,
        ),
        QuizCard(
          child: AbsorbPointer(
            absorbing: _loading,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 10,
              children: [
                Text(_student.name, style: QuizTheme.heading),
                const Text('Select Subject', style: fieldLabel),
                for (var i = 0; i < subjects.length; i += columns)
                  IntrinsicHeight(
                    child: Row(
                      spacing: 8,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        for (final s in subjects.entries.skip(i).take(columns))
                          Expanded(child: _choice(s.key, s.value)),
                      ],
                    ),
                  ),
                NumberStepper(
                  label: 'Class Grade',
                  value: _grade,
                  max: 12,
                  change: (v) => setState(() {
                    _edited = true;
                    _grade = v;
                  }),
                ),
                NumberStepper(
                  label: 'Goal (correct answers)',
                  value: _goal,
                  max: _settings.count,
                  change: (v) => setState(() {
                    _edited = true;
                    _goal = v;
                  }),
                ),
                const Text(
                  'Hit your goal to earn a bonus cheer.',
                  style: QuizTheme.body,
                ),
                if (_error != null)
                  Semantics(
                    liveRegion: true,
                    child: Text(_error!, style: fieldLabel),
                  ),
                if (_available.isNotEmpty)
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    children: [
                      for (final item in _available)
                        ActionChip(
                          label: Text('${item.subject} · Grade ${item.grade}'),
                          onPressed: () => setState(() {
                            _subject = item.subject;
                            _grade = item.grade;
                            _edited = true;
                            _error = null;
                            _available = [];
                          }),
                        ),
                    ],
                  ),
                QuizButton(
                  label: _loading ? 'Loading…' : 'Start',
                  onPressed: _loading ? null : _start,
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
