import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_form.dart';
import '../educator/educator_forms.dart';
import '../quiz/quiz_field.dart';
import '../quiz/quiz_models.dart';
import 'admin_common.dart';
import 'question_editor.dart';
import 'questions_screen.dart';

class AdminTestEditor extends StatefulWidget {
  const AdminTestEditor({super.key, required this.site, this.detail});
  final QuizSite site;
  final Json? detail;

  @override
  State<AdminTestEditor> createState() => _EditorState();
}

class _EditorState extends AdminState<AdminTestEditor> {
  Json get _initial => widget.detail?['test'] ?? const {};
  late final _title = TextEditingController(
    text: _initial['title'] ?? 'Manual Term Test',
  );
  late String _term = _initial['term'] ?? '1st Term',
      _subject = _initial['subject'] ?? 'Math',
      _difficulty = _initial['difficulty'] ?? 'Mixed';
  late int _grade = _initial['grade'] ?? 4;
  late Map<String, Json> _selected = {
    for (final q in widget.detail?['questions'] ?? const [])
      q['id'] as String: q as Json,
  };

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  bool _matches(Json q) =>
      q['subject'] == _subject &&
      q['grade'] == _grade &&
      (_difficulty == 'Mixed' || q['difficulty'] == _difficulty);

  Future<void> _pick() async {
    FocusScope.of(context).unfocus();
    final selection = await Navigator.push<Map<String, Json>>(
      context,
      MaterialPageRoute(
        builder: (_) => QuestionsScreen(
          site: widget.site,
          selection: _selected,
          subject: _subject,
          grade: _grade,
          difficulty: _difficulty == 'Mixed' ? null : _difficulty,
        ),
      ),
    );
    if (selection != null && mounted) {
      setState(() {
        _selected = selection;
        error = null;
      });
    }
  }

  Future<void> _question([Json? question]) async {
    Json? saved;
    await edit(
      QuestionEditor(
        site: widget.site,
        question: question,
        defaults: {
          'subject': _subject,
          'grade': _grade,
          'difficulty': _difficulty == 'Mixed' ? 'Easy' : _difficulty,
        },
        onSaved: (q) => saved = q,
      ),
    );
    if (mounted && saved != null) {
      setState(() {
        _selected[saved!['id']] = saved!;
        error = null;
      });
      message(
        question == null
            ? 'Question added to the bank and selected.'
            : 'Question updated in the bank.',
      );
    }
  }

  void _move(int from, int to) {
    final entries = _selected.entries.toList();
    entries.insert(to, entries.removeAt(from));
    setState(() => _selected = Map.fromEntries(entries));
  }

  void _save() {
    FocusScope.of(context).unfocus();
    if (_title.text.trim().isEmpty) {
      setState(() => error = 'Enter a test title.');
      return;
    }
    if (_selected.length < 5 || _selected.length > 100) {
      setState(() => error = 'Select 5 to 100 questions.');
      return;
    }
    if (!_selected.values.every(_matches)) {
      setState(
        () => error =
            'Remove questions that do not match or change the test settings.',
      );
      return;
    }
    run(() async {
      final id = _initial['id'];
      const endpoint = '/api/admin/tests';
      final data = await widget.site.api(
        id == null ? endpoint : '$endpoint/$id',
        method: id == null ? 'POST' : 'PUT',
        data: {
          'title': _title.text.trim(),
          'term': _term,
          'subject': _subject,
          'grade': _grade,
          'difficulty': _difficulty,
          'questionIds': _selected.keys.toList(),
        },
      );
      if (data['ok'] != true) throw const FormatException();
      if (!mounted) return;
      if (id != null) {
        Navigator.pop(context, true);
      } else {
        Navigator.pop<CreatedTest>(context, (
          id: data['id'] as String,
          code: data['accessCode'] as String,
          fallback: false,
        ));
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final creating = widget.detail == null;
    return QuizFormPage(
      title: creating ? 'Create Manual Test' : 'Edit Test',
      description: creating
          ? 'Select 5 to 100 questions in test order.'
          : "Code ${_initial['accessCode']} · Changes apply to this test as soon as you save.",
      busy: busy,
      error: error,
      submit: _save,
      action: creating ? 'Create Test' : 'Save Changes',
      children: [
        QuizSelect('Term', _term, const [
          '1st Term',
          '2nd Term',
          '3rd Term',
          'Final Term',
        ], (v) => setState(() => _term = v)),
        QuizTextField(
          controller: _title,
          label: 'Test Title',
          hint: 'Manual Term Test',
          type: TextInputType.text,
          maxLength: 80,
        ),
        QuizSelect('Subject', _subject, {
          ...subjects.keys,
          _subject,
        }, (v) => setState(() => _subject = v)),
        NumberStepper(
          label: 'Grade',
          value: _grade,
          max: 12,
          change: (v) => setState(() => _grade = v),
        ),
        QuizSelect('Difficulty', _difficulty, const [
          'Mixed',
          ...difficulties,
        ], (v) => setState(() => _difficulty = v)),
        const Divider(color: Colors.white38),
        Text(
          'Selected Questions (${_selected.length})',
          style: QuizTheme.heading,
        ),
        if (!_selected.values.every(_matches))
          const Text(
            'Some selections do not match the subject, grade or difficulty.',
            style: fieldLabel,
          ),
        QuizButton(label: 'Choose from bank', onPressed: _pick),
        if (_selected.length < 100)
          QuizButton(
            label: 'Add & Select Question',
            compact: true,
            onPressed: _question,
          ),
        for (final (i, q) in _selected.values.indexed) _selectedRow(i, q),
      ],
    );
  }

  Widget _selectedRow(int i, Json q) => Material(
    color: Colors.white,
    borderRadius: BorderRadius.circular(12),
    child: Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 8,
        children: [
          Text(
            "Q${i + 1} · ${q['subject']} · Grade ${q['grade']} · ${q['difficulty']}",
            style: fieldLabel.copyWith(color: ink),
          ),
          if (!_matches(q))
            const Text(
              'Does not match this test',
              style: TextStyle(color: danger, fontWeight: FontWeight.bold),
            ),
          QuizField((
            text: q['question'] as String,
            mode: q['questionMode'] ?? 'text',
          )),
          Wrap(
            children: [
              IconButton(
                tooltip: 'Move question ${i + 1} up',
                color: ink,
                disabledColor: Colors.black26,
                onPressed: i > 0 ? () => _move(i, i - 1) : null,
                icon: const Icon(Icons.arrow_upward),
              ),
              IconButton(
                tooltip: 'Move question ${i + 1} down',
                color: ink,
                disabledColor: Colors.black26,
                onPressed: i + 1 < _selected.length
                    ? () => _move(i, i + 1)
                    : null,
                icon: const Icon(Icons.arrow_downward),
              ),
              IconButton(
                tooltip: 'Edit bank question ${i + 1}',
                onPressed: () => _question(q),
                icon: const Icon(Icons.edit_outlined, color: ink),
              ),
              IconButton(
                tooltip: 'Remove question ${i + 1}',
                onPressed: () => setState(() => _selected.remove(q['id'])),
                icon: const Icon(Icons.remove_circle_outline, color: danger),
              ),
            ],
          ),
        ],
      ),
    ),
  );
}
