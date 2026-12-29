import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_form.dart';
import '../quiz/quiz_field.dart';
import '../quiz/quiz_models.dart';
import 'admin_common.dart';
import 'formula_editor.dart';

const letters = ['A', 'B', 'C', 'D'];
const _fields = {
  'question': 'Question Text',
  'optionA': 'Option A',
  'optionB': 'Option B',
  'optionC': 'Option C',
  'optionD': 'Option D',
  'explanation': 'Explanation',
};

class QuestionEditor extends StatefulWidget {
  const QuestionEditor({
    super.key,
    required this.site,
    this.question,
    this.defaults,
    this.onSaved,
  });
  final QuizSite site;
  final Json? question, defaults;
  final ValueChanged<Json>? onSaved;
  @override
  State<QuestionEditor> createState() => _QuestionEditorState();
}

class _QuestionEditorState extends AdminState<QuestionEditor> {
  Json get _initial => widget.question ?? widget.defaults ?? const {};
  late String _subject = _initial['subject'] ?? 'Math';
  late int _grade = _initial['grade'] ?? 4;
  late String _difficulty = _initial['difficulty'] ?? 'Easy';
  late String _answer = _initial['correctAnswer'] ?? 'A';
  late String _topic = _initial['topicId'] ?? '';
  final _controllers = <String, TextEditingController>{};
  final _modes = <String, String>{};
  List<Json>? _topics;

  @override
  void initState() {
    super.initState();
    for (final key in _fields.keys) {
      _controllers[key] = TextEditingController(text: _initial[key]);
      _modes[key] =
          _initial['${key}Mode'] ??
          (key.startsWith('option') ? 'text' : 'mixed');
    }
    _load();
  }

  @override
  void dispose() {
    for (final controller in _controllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _load() => run(() async {
    final data = await widget.site.api('/api/admin/topics');
    _topics = List<Json>.from(data['topics']);
    if (!_choices.containsKey(_topic)) _topic = '';
  });

  Map<String, String> get _choices => {
    '': 'No topic',
    for (final topic in _topics ?? <Json>[])
      if (topic['subject'] == _subject && topic['grade'] == _grade)
        topic['id'] as String: topic['title'] as String,
  };

  void _save() {
    if (_topics == null) {
      _load();
      return;
    }
    FocusScope.of(context).unfocus();
    for (final entry in _fields.entries) {
      if (entry.key != 'explanation' &&
          _controllers[entry.key]!.text.trim().isEmpty) {
        setState(() => error = '${entry.value} is required.');
        return;
      }
    }
    run(() async {
      final data = await widget.site.api(
        '/api/admin/questions',
        method: widget.question == null ? 'POST' : 'PUT',
        data: {
          if (widget.question != null) 'id': _initial['id'],
          'subject': _subject,
          'grade': _grade,
          'difficulty': _difficulty,
          'topicId': _topic,
          'correctAnswer': _answer,
          for (final e in _controllers.entries) e.key: e.value.text.trim(),
          for (final e in _modes.entries) '${e.key}Mode': e.value,
        },
      );
      if (data['ok'] != true) throw const FormatException();
      if (!mounted) return;
      widget.onSaved?.call(data['question'] as Json);
      Navigator.of(context).pop(true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final choices = _choices;
    return QuizFormPage(
      title: widget.question == null ? 'Add Question' : 'Edit Question',
      description: widget.onSaved == null
          ? 'Enter a question, four options and the correct answer.'
          : widget.question == null
          ? 'Saving adds this question to the shared bank and selects it for your test.'
          : 'Saving changes this question in the shared bank and every test that uses it.',
      busy: busy,
      error: error,
      action: _topics == null ? 'Retry loading topics' : 'Save Question',
      submit: _save,
      children: [
        QuizSelect(
          'Subject',
          _subject,
          {...subjects.keys, _subject},
          (v) => setState(() {
            _subject = v;
            _topic = '';
          }),
        ),
        NumberStepper(
          label: 'Grade',
          value: _grade,
          max: 12,
          change: (v) => setState(() {
            _grade = v;
            _topic = '';
          }),
        ),
        QuizSelect('Difficulty', _difficulty, {
          ...difficulties,
          _difficulty,
        }, (v) => setState(() => _difficulty = v)),
        if (_topics != null)
          QuizSelect(
            'Topic',
            _topic,
            choices.keys,
            (v) => setState(() => _topic = v),
            titles: choices,
          ),
        for (final e in _fields.entries) _field(e.key, e.value),
        QuizSelect(
          'Correct Answer',
          _answer,
          letters,
          (v) => setState(() => _answer = v),
        ),
      ],
    );
  }

  Widget _field(String key, String label) {
    final controller = _controllers[key]!;
    final mode = _modes[key]!;
    final option = key.startsWith('option');
    final titles = {
      'text': 'Text',
      'inline': option ? 'Inline Formula' : 'Formula',
      if (option || mode == 'block') 'block': 'Block Formula',
      'mixed': 'Mixed',
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 8,
      children: [
        const Divider(color: Colors.white38),
        QuizSelect(
          '$label format',
          mode,
          titles.keys,
          (v) => setState(() => _modes[key] = v),
          titles: titles,
        ),
        QuizTextField(
          controller: controller,
          label: label,
          hint: key == 'explanation' ? 'Optional explanation' : label,
          type: TextInputType.multiline,
          maxLength: null,
          maxLines: option ? 3 : 6,
        ),
        if (mode != 'text') ...[
          FormulaTools(controller: controller, mode: mode, label: label),
          Text(
            mode == 'mixed'
                ? r'Use \( … \) for inline math or $$ … $$ for a separate line.'
                : 'Use LaTeX without delimiters.',
            style: fieldLabel,
          ),
          ValueListenableBuilder(
            valueListenable: controller,
            builder: (_, value, child) {
              if (value.text.trim().isEmpty) return const SizedBox.shrink();
              return Container(
                color: Colors.white,
                padding: const EdgeInsets.all(10),
                child: QuizField((text: value.text, mode: mode), size: 15),
              );
            },
          ),
        ],
      ],
    );
  }
}
