import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_form.dart';
import '../quiz/quiz_field.dart';
import '../reading/story_video.dart';
import 'admin_common.dart';
import 'question_editor.dart';

class PassageEditor extends StatefulWidget {
  const PassageEditor({super.key, required this.site, this.passage});
  final QuizSite site;
  final Json? passage;

  @override
  State<PassageEditor> createState() => _EditorState();
}

const _labels = {
  'question': 'Question Text',
  'optionA': 'Option A',
  'optionB': 'Option B',
  'optionC': 'Option C',
  'optionD': 'Option D',
};

class _Draft {
  _Draft([Json? q])
    : fields = {
        for (final k in _labels.keys) k: TextEditingController(text: q?[k]),
      },
      answer = letters.contains(q?['correctAnswer'])
          ? q!['correctAnswer']
          : 'A';

  final Map<String, TextEditingController> fields;
  String answer;
  bool get complete => fields.values.every((c) => c.text.trim().isNotEmpty);

  Json toJson() => {
    'correctAnswer': answer,
    for (final e in fields.entries) e.key: e.value.text.trim(),
  };

  void dispose() {
    for (final c in fields.values) {
      c.dispose();
    }
  }
}

class _EditorState extends AdminState<PassageEditor> {
  Json get _initial => widget.passage ?? const {};
  late final _title = TextEditingController(text: _initial['title']);
  late final _passage = TextEditingController(text: _initial['passage']);
  late final _video = TextEditingController(text: _initial['youtubeVideoId']);
  late final _credit = TextEditingController(text: _initial['youtubeCredit']);
  late final _url = TextEditingController(text: _initial['youtubeCreditUrl']);
  late int _grade = _initial['grade'] ?? 4, _age = _initial['age'] ?? 9;
  final _drafts = <_Draft>[];
  int _current = 0;

  @override
  void initState() {
    super.initState();
    for (final q in _initial['questions'] ?? const []) {
      _drafts.add(_Draft(q));
    }
    while (_drafts.length < 3) {
      _drafts.add(_Draft());
    }
  }

  @override
  void dispose() {
    for (final d in _drafts) {
      d.dispose();
    }
    for (final c in [_title, _passage, _video, _credit, _url]) {
      c.dispose();
    }
    super.dispose();
  }

  void _select(int i) {
    FocusScope.of(context).unfocus();
    setState(() => _current = i);
  }

  Future<void> _remove() async {
    if (!await confirm(
          'Remove question ${_current + 1}?',
          'The other questions will stay in order.',
          'Remove',
          destructive: true,
        ) ||
        !mounted) {
      return;
    }
    _drafts.removeAt(_current).dispose();
    _select(_current.clamp(0, _drafts.length - 1));
  }

  void _save() {
    FocusScope.of(context).unfocus();
    final video = _video.text.trim();
    final url = _url.text.trim();
    if (_title.text.trim().isEmpty || _passage.text.trim().isEmpty) {
      setState(() => error = 'Enter the title and passage.');
      return;
    }
    if (video.isNotEmpty && videoEmbed(video) == null) {
      setState(() => error = 'Use the 11-character YouTube video ID.');
      return;
    }
    if (video.isNotEmpty && url.isNotEmpty && videoCreditLink(url) == null) {
      setState(() => error = 'Use an HTTPS link for the video credit.');
      return;
    }
    final missing = _drafts.indexWhere((q) => !q.complete);
    if (missing >= 0) {
      setState(() {
        _current = missing;
        error = 'Complete question ${missing + 1} and all four options.';
      });
      return;
    }
    run(() async {
      final id = _initial['id'];
      const endpoint = '/api/admin/reading-passages';
      final data = await widget.site.api(
        id == null ? endpoint : '$endpoint/$id',
        method: id == null ? 'POST' : 'PUT',
        data: {
          'title': _title.text.trim(),
          'passage': _passage.text.trim(),
          'grade': _grade,
          'age': _age,
          'subject': 'Reading',
          'youtubeVideoId': video.isEmpty ? null : video,
          'youtubeCredit': video.isEmpty ? null : _credit.text.trim(),
          'youtubeCreditUrl': video.isEmpty ? null : url,
          'questions': [for (final q in _drafts) q.toJson()],
        },
      );
      if (data['ok'] != true) throw const FormatException();
      if (mounted) Navigator.pop(context, true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final draft = _drafts[_current];
    return QuizFormPage(
      title: widget.passage == null ? 'Add Passage' : 'Edit Passage',
      description: 'Write a short story and 3 to 5 questions. Select a question number to edit its answers.',
      busy: busy,
      error: error,
      submit: _save,
      action: 'Save Passage',
      children: [
        QuizTextField(
          controller: _title,
          label: 'Title',
          hint: 'Story title',
          type: TextInputType.text,
          maxLength: null,
        ),
        NumberStepper(
          label: 'Grade',
          value: _grade,
          max: 12,
          change: (v) => setState(() => _grade = v),
        ),
        NumberStepper(
          label: 'Age',
          value: _age,
          min: 5,
          max: 18,
          change: (v) => setState(() => _age = v),
        ),
        QuizTextField(
          controller: _passage,
          label: 'Passage',
          hint: 'Aim for 80–150 words',
          type: TextInputType.multiline,
          maxLength: null,
          maxLines: 10,
        ),
        QuizTextField(
          controller: _video,
          label: 'YouTube video ID (optional)',
          hint: '11-character ID',
          type: TextInputType.text,
          maxLength: null,
          onChanged: (_) => setState(() {}),
        ),
        if (_video.text.trim().isNotEmpty) ...[
          QuizTextField(
            controller: _credit,
            label: 'Video credit',
            hint: 'Creator or channel',
            type: TextInputType.text,
            maxLength: null,
          ),
          QuizTextField(
            controller: _url,
            label: 'Credit URL',
            hint: 'https://…',
            type: TextInputType.url,
            maxLength: null,
          ),
        ],
        const Divider(color: Colors.white38),
        const Text('Comprehension Questions', style: QuizTheme.heading),
        Wrap(
          spacing: 8,
          children: [
            for (int i = 0; i < _drafts.length; i++)
              ChoiceChip(
                label: Text('Q${i + 1}'),
                labelStyle: const TextStyle(
                  color: ink,
                  fontWeight: FontWeight.bold,
                ),
                selectedColor: Colors.amberAccent,
                backgroundColor: Colors.white,
                showCheckmark: false,
                selected: i == _current,
                onSelected: (_) => _select(i),
              ),
          ],
        ),
        for (final e in _labels.entries)
          QuizTextField(
            key: ObjectKey(draft.fields[e.key]),
            controller: draft.fields[e.key]!,
            label: e.value,
            hint: e.value,
            type: TextInputType.multiline,
            maxLength: null,
            maxLines: e.key == 'question' ? 4 : 2,
          ),
        QuizSelect(
          'Correct Answer',
          draft.answer,
          letters,
          (v) => setState(() => draft.answer = v),
        ),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            if (_drafts.length < 5)
              QuizButton(
                label: 'Add Question',
                compact: true,
                onPressed: () {
                  _drafts.add(_Draft());
                  _select(_drafts.length - 1);
                },
              ),
            if (_drafts.length > 3)
              TextButton(
                onPressed: _remove,
                child: const Text('Remove question', style: fieldLabel),
              ),
          ],
        ),
      ],
    );
  }
}
