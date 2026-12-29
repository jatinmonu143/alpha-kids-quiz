import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../../widgets/quiz_form.dart';
import '../quiz/quiz_field.dart';
import '../quiz/quiz_models.dart';
import 'admin_common.dart';
import 'question_editor.dart';

class QuestionsScreen extends StatefulWidget {
  const QuestionsScreen({
    super.key,
    required this.site,
    this.subject,
    this.grade,
    this.difficulty,
    this.selection,
  });
  final QuizSite site;
  final String? subject, difficulty;
  final int? grade;
  final Map<String, Json>? selection;
  @override
  State<QuestionsScreen> createState() => _QuestionsScreenState();
}

class _QuestionsScreenState extends AdminState<QuestionsScreen> {
  late final _selected = {...?widget.selection};
  bool get _picking => widget.selection != null;
  final _search = TextEditingController();
  late String _subject = widget.subject ?? 'All';
  late String _grade = widget.grade?.toString() ?? 'All';
  late String _difficulty = widget.difficulty ?? 'All';
  List<Json> _questions = [];
  int _page = 1, _pages = 1;
  int? _total;
  late bool _filters = widget.grade != null || widget.difficulty != null;
  final _listKey = GlobalKey();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _load({int? page, bool scroll = false}) => run(() async {
    final data = await widget.site.api(
      '/api/admin/questions',
      query: {
        'page': (page ?? _page).toString(),
        if (_subject != 'All') 'subject': _subject,
        if (_grade != 'All') 'grade': _grade,
        if (_difficulty != 'All') 'difficulty': _difficulty,
        if (_search.text.trim().isNotEmpty) 'search': _search.text.trim(),
      },
    );
    _total = data['total'] as int;
    _page = data['page'] as int;
    _pages = (_total! / (data['pageSize'] as int)).ceil();
    _questions = List<Json>.from(data['questions']);
    if (scroll) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final target = _listKey.currentContext;
        if (target != null) Scrollable.ensureVisible(target);
      });
    }
  });

  void _apply() {
    FocusScope.of(context).unfocus();
    _load(page: 1);
  }

  void _reset() {
    _search.clear();
    if (!_picking) _subject = _grade = _difficulty = 'All';
    _apply();
  }

  Future<void> _editor([Json? question]) async {
    final saved = await edit(
      QuestionEditor(site: widget.site, question: question),
    );
    if (saved && mounted) {
      message(question == null ? 'Question added.' : 'Question updated.');
      if (question == null) {
        _reset();
      } else {
        await _load();
      }
    }
  }

  Future<void> _delete(Json question) async {
    if (!await confirm(
      'Delete question?',
      question['question'],
      'Delete',
      destructive: true,
    )) {
      return;
    }
    await run(() async {
      await widget.site.api(
        '/api/admin/questions',
        method: 'DELETE',
        data: {'id': question['id']},
      );
    }, notify: true);
    if (mounted && error == null) {
      message('Question deleted.');
      await _load();
    }
  }

  @override
  Widget build(BuildContext context) => listPage(
    title: _picking ? 'Select Questions' : 'Questions',
    refresh: _load,
    children: [
      if (_picking) ...[
        Text(
          '$_subject · Grade $_grade · ${_difficulty == 'All' ? 'Mixed' : _difficulty}',
          style: fieldLabel,
        ),
        _done(),
      ] else
        QuizButton(label: 'Add Question', color: ink, onPressed: _editor),
      QuizCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 12,
          children: [
            QuizTextField(
              controller: _search,
              label: 'Search questions',
              hint: 'Question text',
              type: TextInputType.text,
              maxLength: 200,
              onSubmitted: (_) => _apply(),
            ),
            if (!_picking)
              QuizSelect('Subject', _subject, ['All', ...subjects.keys], (v) {
                _subject = v;
                _apply();
              }),
            if (!_picking && _filters) ...[
              QuizSelect(
                'Grade',
                _grade,
                ['All', for (int i = 1; i <= 12; i++) '$i'],
                (v) {
                  _grade = v;
                  _apply();
                },
              ),
              QuizSelect(
                'Difficulty',
                _difficulty,
                const ['All', ...difficulties],
                (v) {
                  _difficulty = v;
                  _apply();
                },
              ),
            ],
            if (!_picking &&
                !_filters &&
                (_grade != 'All' || _difficulty != 'All'))
              Text(
                [
                  if (_grade != 'All') 'Grade $_grade',
                  if (_difficulty != 'All') _difficulty,
                ].join(' · '),
                style: fieldLabel,
              ),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                QuizButton(label: 'Search', compact: true, onPressed: _apply),
                if (!_picking)
                  TextButton(
                    onPressed: () => setState(() => _filters = !_filters),
                    child: Text(
                      _filters ? 'Less' : 'Filters',
                      style: fieldLabel,
                    ),
                  ),
                TextButton(
                  onPressed: _reset,
                  child: const Text('Reset', style: fieldLabel),
                ),
              ],
            ),
          ],
        ),
      ),
      if (_total != null)
        Text(
          'Question Bank ($_total)',
          key: _listKey,
          style: QuizTheme.heading,
        ),
      if (_total == 0)
        const Text('No matching questions.', style: QuizTheme.body),
      for (final q in _questions) _row(q),
      if (_pages > 1)
        Row(
          children: [
            IconButton(
              tooltip: 'Previous page',
              onPressed: _page > 1
                  ? () => _load(page: _page - 1, scroll: true)
                  : null,
              icon: const Icon(Icons.chevron_left),
            ),
            Expanded(
              child: Text(
                'Page $_page of $_pages',
                textAlign: TextAlign.center,
                style: QuizTheme.body,
              ),
            ),
            IconButton(
              tooltip: 'Next page',
              onPressed: _page < _pages
                  ? () => _load(page: _page + 1, scroll: true)
                  : null,
              icon: const Icon(Icons.chevron_right),
            ),
          ],
        ),
      if (_picking && _questions.isNotEmpty) _done(),
    ],
  );

  Widget _done() => QuizButton(
    label: 'Use selected (${_selected.length})',
    color: ink,
    onPressed: () => Navigator.pop(context, _selected),
  );

  void _toggle(Json q) {
    final id = q['id'] as String;
    if (!_selected.containsKey(id) && _selected.length >= 100) {
      message('Select up to 100 questions.');
      return;
    }
    setState(() {
      if (_selected.remove(id) == null) _selected[id] = q;
    });
  }

  Widget _row(Json q) {
    Field field(String key) => (
      text: q[key] as String? ?? '',
      mode: q['${key}Mode'] as String? ?? 'text',
    );
    return AdminRow(
      actions: [
        if (_picking)
          QuizButton(
            label: _selected.containsKey(q['id']) ? 'Deselect' : 'Select',
            compact: true,
            onPressed: () => _toggle(q),
          )
        else ...[
          QuizButton(label: 'Edit', compact: true, onPressed: () => _editor(q)),
          TextButton.icon(
            onPressed: () => _delete(q),
            icon: const Icon(Icons.delete_outline, color: Colors.white),
            label: const Text('Delete', style: fieldLabel),
          ),
        ],
      ],
      children: [
        Text(
          "${q['subject']} · Grade ${q['grade']} · ${q['difficulty']}",
          style: fieldLabel,
        ),
        if (q['topic'] != null)
          Text(q['topic']['title'], style: QuizTheme.body),
        Container(
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: .9),
            borderRadius: BorderRadius.circular(12),
          ),
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 10,
            children: [
              QuizField(field('question')),
              for (final k in letters)
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      width: 26,
                      child: Text(
                        '$k)',
                        style: const TextStyle(
                          color: ink,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    Expanded(
                      child: QuizField(
                        field('option$k'),
                        size: 15,
                        weight: FontWeight.w500,
                      ),
                    ),
                    if (q['correctAnswer'] == k)
                      Icon(
                        Icons.check_circle,
                        semanticLabel: 'Correct answer $k',
                        color: const Color(0xff07833d),
                        size: 20,
                      ),
                  ],
                ),
              if (field('explanation').text.isNotEmpty) ...[
                const Divider(height: 1, color: Colors.black12),
                QuizField(
                  field('explanation'),
                  size: 14,
                  weight: FontWeight.w500,
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}
