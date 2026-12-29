import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/quiz_card.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/content_report.dart';
import 'admin_common.dart';

class ReviewScreen extends StatefulWidget {
  const ReviewScreen({super.key, required this.site});
  final QuizSite site;
  @override
  State<ReviewScreen> createState() => _ReviewScreenState();
}

class _ReviewScreenState extends AdminState<ReviewScreen> {
  static const _path = '/api/admin/review';
  String _kind = 'question', _state = 'pending';
  List<Json> _rows = [];
  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _fetch({bool more = false}) async {
    final result = await widget.site.api(
      _path,
      query: {
        'kind': _kind,
        'state': _state,
        if (more) 'after': _rows.last['id'],
      },
    );
    _rows = [if (more) ..._rows, ...List<Json>.from(result['items'])];
  }

  Future<void> _load() => run(() => _fetch());
  Future<void> _review(Json row, bool approve) async {
    final kind = _kind;
    if (!await confirm(
          approve ? 'Approve for students?' : 'Block this item?',
          approve
              ? 'I have checked all text and answers for accuracy, age suitability and personal information. This will make the item available to students.'
              : 'This hides the item and prevents students from starting tests that need it.',
          approve ? 'Approve' : 'Block',
          destructive: !approve,
        ) ||
        !mounted) {
      return;
    }
    await run(() async {
      await widget.site.api(
        _path,
        data: {
          'kind': kind,
          'id': row['id'],
          'revision': row['revision'],
          'state': approve ? 'approved' : 'blocked',
        },
      );
      await _fetch();
    });
  }

  Widget _question(Json q) => Text(
    "${q['question']}\n${[
      for (final k in ['A', 'B', 'C', 'D']) "$k. ${q['option$k']}",
    ].join('\n')}\nAnswer · ${q['correctAnswer']}\n${q['explanation'] ?? ''}",
    style: QuizTheme.body,
  );
  @override
  Widget build(BuildContext context) => listPage(
    title: 'Content safety',
    refresh: _load,
    children: [
      const Text(
        'Review generated material before students see it. Check reports and block inappropriate items. Edit flagged text in Manage Questions or Manage Reading.',
        style: QuizTheme.body,
      ),
      for (final group in const [
        {'question': 'Questions', 'passage': 'Stories'},
        {'pending': 'Pending', 'reported': 'Reported', 'blocked': 'Blocked'},
      ])
        Wrap(
          spacing: 6,
          children: [
            for (final choice in group.entries)
              ChoiceChip(
                label: Text(choice.value),
                showCheckmark: false,
                selected: choice.key == _kind || choice.key == _state,
                selectedColor: Colors.amberAccent,
                onSelected: busy
                    ? null
                    : (_) {
                        if (group.containsKey('question')) {
                          _kind = choice.key;
                        } else {
                          _state = choice.key;
                        }
                        _rows = [];
                        _load();
                      },
              ),
          ],
        ),
      if (!busy && error == null && _rows.isEmpty)
        const Text('No items in this queue.', style: QuizTheme.body),
      for (final row in _rows)
        QuizCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 10,
            children: [
              Text(
                "${row['subject']} · Grade ${row['grade']} · ${row['state']}",
                style: QuizTheme.heading,
              ),
              if ((row['reports'] as List).isNotEmpty)
                Text(
                  "Reported for ${row['reports'].join(', ')}",
                  style: QuizTheme.body,
                ),
              if (_kind == 'passage') ...[
                Text(row['title'], style: QuizTheme.heading),
                Text(row['passage'], style: QuizTheme.body),
                for (final q in row['questions']) _question(q),
              ] else
                _question(row),
              ContentReport(
                key: ValueKey(row['id']),
                site: widget.site,
                id: row['id'],
                passage: _kind == 'passage',
              ),
              QuizButton(
                label: 'Approve',
                onPressed: busy ? null : () => _review(row, true),
              ),
              if (_state != 'blocked')
                QuizButton(
                  label: 'Block',
                  color: danger,
                  onPressed: busy ? null : () => _review(row, false),
                ),
            ],
          ),
        ),
      if (_rows.length >= 20 && _rows.length % 20 == 0)
        QuizButton(
          label: 'More',
          onPressed: busy ? null : () => run(() => _fetch(more: true)),
        ),
    ],
  );
}
