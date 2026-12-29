import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_form.dart';
import '../quiz/quiz_field.dart';
import '../quiz/quiz_models.dart';
import 'admin_common.dart';

class TopicsScreen extends StatefulWidget {
  const TopicsScreen({super.key, required this.site});
  final QuizSite site;
  @override
  State<TopicsScreen> createState() => _TopicsScreenState();
}

class _TopicsScreenState extends AdminState<TopicsScreen> {
  List<Json>? _topics;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() => run(() async {
    final data = await widget.site.api('/api/admin/topics');
    _topics = List<Json>.from(data['topics']);
  });

  Future<void> _open([Json? topic]) async {
    if (await edit(_TopicEditor(site: widget.site, topic: topic)) && mounted) {
      message('Topic saved.');
      await _load();
    }
  }

  Future<void> _delete(Json topic) async {
    if (!await confirm(
      'Delete topic?',
      "Remove ${topic['title']}? Its questions will stay in the bank without this topic.",
      'Delete',
      destructive: true,
    )) {
      return;
    }
    await run(() async {
      await widget.site.api(
        '/api/admin/topics',
        method: 'DELETE',
        data: {'id': topic['id']},
      );
    }, notify: true);
    if (mounted && error == null) await _load();
  }

  @override
  Widget build(BuildContext context) => listPage(
    title: 'Topic Manager',
    refresh: _load,
    children: [
      QuizButton(label: 'Add Topic', color: ink, onPressed: _open),
      if (_topics?.isEmpty == true)
        const Text('No topics yet.', style: QuizTheme.body),
      for (final topic in _topics ?? <Json>[])
        AdminRow(
          actions: [
            QuizButton(
              label: 'Edit',
              compact: true,
              onPressed: () => _open(topic),
            ),
            TextButton(
              onPressed: () => _delete(topic),
              child: const Text('Delete', style: fieldLabel),
            ),
          ],
          children: [
            Text(topic['title'], style: QuizTheme.heading),
            Text(
              "${topic['subject']} · Grade ${topic['grade']} · ${topic['published'] ? 'Published' : 'Draft'}",
              style: fieldLabel,
            ),
            Text(topic['slug'], style: QuizTheme.body),
          ],
        ),
    ],
  );
}

class _TopicEditor extends StatefulWidget {
  const _TopicEditor({required this.site, this.topic});
  final QuizSite site;
  final Json? topic;
  @override
  State<_TopicEditor> createState() => _TopicEditorState();
}

class _TopicEditorState extends AdminState<_TopicEditor> {
  late String _subject = widget.topic?['subject'] ?? 'Math';
  late int _grade = widget.topic?['grade'] ?? 4;
  late bool _published = widget.topic?['published'] ?? false;
  static const _labels = {
    'title': 'Title',
    'slug': 'Slug',
    'intro': 'Introduction',
    'metaTitle': 'Meta title',
    'metaDescription': 'Meta description',
    'sortOrder': 'Sort order',
  };
  late final _fields = {
    for (final k in _labels.keys)
      k: TextEditingController(
        text: widget.topic?[k]?.toString() ?? (k == 'sortOrder' ? '0' : ''),
      ),
  };

  @override
  void dispose() {
    for (final input in _fields.values) {
      input.dispose();
    }
    super.dispose();
  }

  void _save() {
    final sort = int.tryParse(_fields['sortOrder']!.text.trim());
    if (sort == null || _fields['title']!.text.trim().isEmpty) {
      setState(
        () => error = 'Enter a title and a whole number for sort order.',
      );
      return;
    }
    run(() async {
      final data = await widget.site.api(
        '/api/admin/topics',
        method: widget.topic == null ? 'POST' : 'PATCH',
        data: {
          if (widget.topic != null) 'id': widget.topic!['id'],
          'subject': _subject,
          'grade': _grade,
          'published': _published,
          for (final e in _fields.entries)
            e.key: e.key == 'sortOrder' ? sort : e.value.text.trim(),
        },
      );
      if (data['ok'] != true) throw const FormatException();
      if (mounted) Navigator.pop(context, true);
    });
  }

  @override
  Widget build(BuildContext context) => QuizFormPage(
    title: widget.topic == null ? 'Add Topic' : 'Edit Topic',
    description: 'Organize questions by subject and grade. Leave the slug blank to use the title.',
    busy: busy,
    error: error,
    action: 'Save Topic',
    submit: _save,
    children: [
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
      for (final e in _labels.entries)
        QuizTextField(
          controller: _fields[e.key]!,
          label: e.value,
          hint: e.key == 'title'
              ? 'Fractions'
              : e.key == 'sortOrder'
              ? '0'
              : 'Optional',
          maxLength: null,
          type: TextInputType.multiline,
          maxLines: ['intro', 'metaDescription'].contains(e.key) ? 5 : 1,
        ),
      SwitchListTile(
        contentPadding: EdgeInsets.zero,
        title: const Text('Published', style: fieldLabel),
        value: _published,
        onChanged: (v) => setState(() => _published = v),
      ),
    ],
  );
}
