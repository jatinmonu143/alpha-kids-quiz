import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_form.dart';
import '../quiz/quiz_models.dart';
import 'admin_common.dart';
import 'questions_screen.dart';

class GeneratorScreen extends StatefulWidget {
  const GeneratorScreen({super.key, required this.site, this.mathOnly = false});
  final QuizSite site;
  final bool mathOnly;
  @override
  State<GeneratorScreen> createState() => _GeneratorScreenState();
}

class _GeneratorScreenState extends AdminState<GeneratorScreen> {
  final _count = TextEditingController(text: '5');
  String _subject = 'Math', _difficulty = 'Easy';
  int _grade = 4, _age = 9;
  bool _fallback = true;
  String? _result;
  Widget? _bank;

  @override
  void dispose() {
    _count.dispose();
    super.dispose();
  }

  void _generate() {
    FocusScope.of(context).unfocus();
    final count = int.tryParse(_count.text) ?? 0;
    _result = null;
    _bank = null;
    if (count < 1 || count > 100) {
      setState(() => error = 'Enter a number from 1 to 100.');
      return;
    }
    run(() async {
      final data = await widget.site.api(
        widget.mathOnly ? '/api/admin/ai/math' : '/api/admin/ai/questions',
        data: {
          if (!widget.mathOnly) 'subject': _subject,
          'difficulty': _difficulty,
          'grade': _grade,
          'age': _age,
          'count': count,
          'allowFallback': _fallback,
        },
      );
      if (data['ok'] != true || data['created'] is! int) {
        throw const FormatException();
      }
      _result =
          "Saved ${data['created']} questions for $_subject, Grade $_grade. Review in Content safety before publishing."
          "${data['fallbackUsed'] == true ? ' Fallback questions were used.' : ''}";
      _bank = QuestionsScreen(
        site: widget.site,
        subject: _subject,
        grade: _grade,
        difficulty: _difficulty,
      );
    });
  }

  @override
  Widget build(BuildContext context) => QuizFormPage(
    title: widget.mathOnly
        ? 'AI Math Problem Generator'
        : 'AI Quiz Question Generator',
    description: widget.mathOnly
        ? 'Generate and save math questions. Choose Easy for addition and subtraction, Medium for multiplication and division, or Hard for short word problems.'
        : 'Generate multiple-choice questions and save them directly to the question bank.',
    busy: busy,
    busyLabel: 'Generating…',
    error: error,
    action: 'Generate & Save',
    color: const Color(0xff00adf2),
    submit: _generate,
    after: [
      if (_result != null)
        Semantics(
          liveRegion: true,
          child: Text(_result!, style: QuizTheme.body),
        ),
      if (_bank != null)
        QuizButton(
          label: 'View Question Bank',
          compact: true,
          onPressed: () async {
            await Navigator.of(context)
                .push<void>(MaterialPageRoute(builder: (_) => _bank!));
          },
        ),
    ],
    children: [
      if (!widget.mathOnly)
        QuizSelect(
          'Subject',
          _subject,
          subjects.keys,
          (v) => setState(() => _subject = v),
        ),
      QuizSelect(
        'Difficulty',
        _difficulty,
        difficulties,
        (v) => setState(() => _difficulty = v),
      ),
      NumberStepper(
        label: 'Age',
        value: _age,
        min: 5,
        max: 18,
        change: (v) => setState(() => _age = v),
      ),
      NumberStepper(
        label: 'Grade',
        value: _grade,
        max: 12,
        change: (v) => setState(() => _grade = v),
      ),
      QuizTextField(
        controller: _count,
        label: 'Number of Questions',
        hint: '1–100',
        type: TextInputType.number,
        maxLength: 3,
      ),
      SwitchListTile(
        contentPadding: EdgeInsets.zero,
        title: const Text('Allow fallback questions', style: fieldLabel),
        subtitle: const Text(
          'Use built-in questions if the AI key or quota is unavailable.',
          style: QuizTheme.body,
        ),
        value: _fallback,
        onChanged: (v) => setState(() => _fallback = v),
      ),
    ],
  );
}
