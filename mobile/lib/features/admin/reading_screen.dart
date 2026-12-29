import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../../widgets/quiz_form.dart';
import '../quiz/quiz_field.dart';
import '../reading/story_video.dart';
import 'admin_common.dart';
import 'admin_library.dart';
import 'passage_editor.dart';
import 'question_editor.dart';

class AdminReadingScreen extends StatefulWidget {
  const AdminReadingScreen({
    super.key,
    required this.site,
    required this.openPage,
  });
  final QuizSite site;
  final Future<bool> Function(Uri) openPage;

  @override
  State<AdminReadingScreen> createState() => _ReadingState();
}

class _ReadingState extends AdminLibrary<AdminReadingScreen> {
  @override
  QuizSite get site => widget.site;
  @override
  String get endpoint => '/api/admin/reading-passages';
  @override
  String get collection => 'passages';
  @override
  String get searchHint => 'Passage title';

  Future<void> _generate() async {
    final result = await Navigator.push<String>(
      context,
      MaterialPageRoute(builder: (_) => _ReadingGenerator(site: site)),
    );
    if (mounted && result != null) {
      message(result);
      await load(reset: true);
    }
  }

  Future<void> _editor([Json? item]) async {
    if (await edit(PassageEditor(site: site, passage: item)) && mounted) {
      message(item == null ? 'Passage added.' : 'Passage updated.');
      await load(reset: item == null);
    }
  }

  void _preview(Json item) {
    final embed = storyVideosEnabled
        ? videoEmbed(item['youtubeVideoId'])
        : null;
    final questions = List<Json>.from(item['questions']);
    Navigator.push<void>(
      context,
      MaterialPageRoute(
        builder: (_) => LearningPage(
          title: 'Passage Preview',
          children: [
            Text(item['title'], style: QuizTheme.heading),
            if (embed != null)
              StoryVideo(
                embed: embed,
                openPage: widget.openPage,
                credit: item['youtubeCredit'],
                creditUrl: item['youtubeCreditUrl'],
              ),
            QuizCard(
              child: Text(
                item['passage'],
                style: QuizTheme.body.copyWith(fontSize: 18, height: 1.5),
              ),
            ),
            for (final (index, q) in questions.indexed)
              QuizCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: 8,
                  children: [
                    Text(
                      "Q${index + 1}. ${q['question']}",
                      style: QuizTheme.heading,
                    ),
                    for (final letter in letters)
                      Text(
                        "$letter. ${q['option$letter']}${q['correctAnswer'] == letter ? ' ✓' : ''}",
                        style: q['correctAnswer'] == letter
                            ? fieldLabel.copyWith(color: Colors.amberAccent)
                            : QuizTheme.body,
                      ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => listPage(
    title: 'AI Reading',
    refresh: load,
    children: [
      const Text(
        'Create reading passages with 3 to 5 comprehension questions each.',
        style: QuizTheme.body,
      ),
      QuizButton(
        label: 'AI Reading Passage Generator',
        color: ink,
        onPressed: _generate,
      ),
      QuizButton(label: 'Add Passage', onPressed: _editor),
      ...library('Reading Passages'),
    ],
  );

  @override
  Widget row(Json item) => AdminRow(
    actions: [
      QuizButton(
        label: 'Preview',
        compact: true,
        onPressed: () => _preview(item),
      ),
      QuizButton(label: 'Edit', compact: true, onPressed: () => _editor(item)),
      TextButton.icon(
        onPressed: () => delete(
          item,
          'passage',
          'This removes the story and its questions from Reading Comprehension.',
        ),
        icon: const Icon(Icons.delete_outline, color: Colors.white),
        label: const Text('Delete', style: fieldLabel),
      ),
    ],
    children: [
      Text(
        "Grade ${item['grade']} · Age ${item['age']} · ${item['questions'].length} questions",
        style: fieldLabel,
      ),
      Text(item['title'], style: QuizTheme.heading),
      Text(
        item['passage'],
        maxLines: 2,
        overflow: TextOverflow.ellipsis,
        style: QuizTheme.body,
      ),
      if (videoEmbed(item['youtubeVideoId']) != null)
        Row(
          spacing: 6,
          children: [
            const Icon(
              Icons.smart_display_rounded,
              color: Colors.white,
              size: 20,
            ),
            Expanded(
              child: Text(
                "YouTube · ${item['youtubeCredit'] ?? item['youtubeVideoId']}",
                style: fieldLabel,
              ),
            ),
          ],
        ),
    ],
  );
}

class _ReadingGenerator extends StatefulWidget {
  const _ReadingGenerator({required this.site});
  final QuizSite site;

  @override
  State<_ReadingGenerator> createState() => _GeneratorState();
}

class _GeneratorState extends AdminState<_ReadingGenerator> {
  final _topic = TextEditingController();
  int _age = 9, _grade = 4, _count = 1, _questions = 3;
  bool _fallback = true;

  @override
  void dispose() {
    _topic.dispose();
    super.dispose();
  }

  void _generate() {
    FocusScope.of(context).unfocus();
    run(() async {
      final data = await widget.site.api(
        '/api/admin/ai/reading',
        data: {
          'topic': _topic.text.trim(),
          'subject': 'Reading',
          'age': _age,
          'grade': _grade,
          'count': _count,
          'questionCount': _questions,
          'allowFallback': _fallback,
        },
      );
      if (data['ok'] != true || data['created'] != _count) {
        throw const FormatException();
      }
      if (!mounted) return;
      final saved = _count == 1
          ? 'Saved 1 passage.'
          : 'Saved $_count passages.';
      Navigator.pop(
        context,
        data['fallbackUsed'] == true
            ? '$saved Fallback content used. Please review.'
            : saved,
      );
    });
  }

  @override
  Widget build(BuildContext context) => QuizFormPage(
    title: 'AI Reading Passage Generator',
    description: 'Generate 80–150 word stories. Approve generated stories in Content safety before students can read them.',
    busy: busy,
    error: error,
    submit: _generate,
    action: 'Generate & Save',
    busyLabel: 'Generating…',
    children: [
      QuizTextField(
        controller: _topic,
        label: 'Topic (optional)',
        hint: 'The Little Cat',
        type: TextInputType.text,
        maxLength: 200,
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
      NumberStepper(
        label: 'Passages',
        value: _count,
        max: 5,
        change: (v) => setState(() => _count = v),
      ),
      NumberStepper(
        label: 'Questions per passage',
        value: _questions,
        min: 3,
        max: 5,
        change: (v) => setState(() => _questions = v),
      ),
      CheckboxListTile(
        value: _fallback,
        contentPadding: EdgeInsets.zero,
        activeColor: ink,
        checkColor: Colors.white,
        title: const Text(
          'Allow fallback stories if AI is unavailable',
          style: fieldLabel,
        ),
        onChanged: (v) => setState(() => _fallback = v == true),
      ),
    ],
  );
}
