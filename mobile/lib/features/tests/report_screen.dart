import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../quiz/answer_review.dart';
import '../quiz/quiz_field.dart';
import '../quiz/quiz_models.dart';

String testDetails(Map<String, dynamic> test) =>
    "${test['term']} · ${test['subject']} · Grade ${test['grade']} · ${test['difficulty']}";

class TestScore {
  TestScore(Map<String, dynamic> data)
    : id = data['id'] as String,
      name = data['name'] as String,
      score = data['score'] as int,
      total = data['total'] as int,
      title = data['test']?['title'] as String?,
      time = DateTime.parse(data['createdAt']).toLocal();
  final String id, name;
  final String? title;
  final int score, total;
  final DateTime time;
  int get percent => total == 0 ? 0 : (score * 100 / total).round();
  String get result => '$score/$total ($percent%)';
  String date(BuildContext context) {
    final date = MaterialLocalizations.of(context).formatMediumDate(time);
    return '$date · ${TimeOfDay.fromDateTime(time).format(context)}';
  }
}

class ScoreTile extends StatelessWidget {
  const ScoreTile({
    super.key,
    required this.score,
    required this.site,
    this.educator = false,
    this.admin = false,
  });
  final TestScore score;
  final QuizSite site;
  final bool educator, admin;

  @override
  Widget build(BuildContext context) => Material(
    borderRadius: BorderRadius.circular(14),
    clipBehavior: Clip.antiAlias,
    color: Colors.white.withValues(alpha: .9),
    child: InkWell(
      onTap: () => Navigator.of(context).push<void>(
        MaterialPageRoute(
          builder: (_) => _ReportScreen(
            site: site,
            score: score,
            educator: educator,
            admin: admin,
          ),
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 5,
                children: [
                  Text(
                    educator ? score.name : score.title!,
                    style: QuizTheme.heading.copyWith(color: ink, fontSize: 17),
                  ),
                  Text(
                    score.date(context),
                    style: QuizTheme.body.copyWith(color: ink),
                  ),
                  Text(
                    score.result,
                    style: const TextStyle(
                      color: Color(0xff5241bd),
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right, color: ink),
          ],
        ),
      ),
    ),
  );
}

class _ReportScreen extends StatelessWidget {
  const _ReportScreen({
    required this.site,
    required this.score,
    required this.educator,
    required this.admin,
  });
  final QuizSite site;
  final TestScore score;
  final bool educator, admin;

  @override
  Widget build(BuildContext context) => TestDataPage(
    site: site,
    title: 'Performance Report',
    path:
        '/api/${admin
            ? 'admin'
            : educator
            ? 'educator'
            : 'tests'}/reports/${score.id}',
    content: (context, data) {
      final current = TestScore(data);
      final answers = data['answers'] as Map;
      final choices = <Choice>[
        for (final q in data['review'] ?? [])
          (
            question: Question.fromJson(q),
            selected: answers[q['id']] as String?,
          ),
      ];
      final skipped = choices.where((c) => c.selected == null).length;
      return [
        Text(current.title!, style: QuizTheme.heading),
        Text(testDetails(data['test']), style: QuizTheme.body),
        QuizCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 10,
            children: [
              Text(current.name, style: QuizTheme.heading),
              Text(current.date(context), style: QuizTheme.body),
              Text(
                current.result,
                style: QuizTheme.heading.copyWith(fontSize: 30),
              ),
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: LinearProgressIndicator(
                  value: current.percent / 100,
                  color: const Color(0xff65ffc5),
                  backgroundColor: Colors.white30,
                  minHeight: 9,
                ),
              ),
              if (choices.isNotEmpty)
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    reviewBadge(
                      '${current.score} correct',
                      const Color(0xFFB9F8CF),
                    ),
                    reviewBadge(
                      '${current.total - current.score - skipped} wrong',
                      const Color(0xFFFFCBD3),
                    ),
                    reviewBadge('$skipped skipped', const Color(0xFFFFE87D)),
                  ],
                ),
            ],
          ),
        ),
        if (choices.isNotEmpty)
          const Text('Answer Review', style: QuizTheme.heading),
        for (final (i, choice) in choices.indexed)
          AnswerReview(i + 1, choice, educator: educator),
      ];
    },
  );
}

/// A refresh always rechecks the current session before showing private data.
class TestDataPage extends StatefulWidget {
  const TestDataPage({
    super.key,
    required this.site,
    required this.title,
    required this.path,
    this.loadingMessage,
    required this.content,
  });
  final QuizSite site;
  final String title, path;
  final String? loadingMessage;
  final List<Widget> Function(BuildContext, Map<String, dynamic>) content;

  @override
  State<TestDataPage> createState() => _TestDataPageState();
}

class _TestDataPageState extends State<TestDataPage> {
  late var _data = _load();

  Future<Map<String, dynamic>> _load() async {
    try {
      return await widget.site.api(widget.path);
    } on SiteError catch (e) {
      if (e.status == 401 && widget.path.startsWith('/api/admin/') && mounted) {
        Navigator.popUntil(
          context,
          (route) => route.settings.name == '/admin' || route.isFirst,
        );
      }
      rethrow;
    }
  }

  Future<void> _refresh() async {
    setState(() => _data = _load());
    await _data.then<void>((_) {}, onError: (Object _) {});
  }

  @override
  Widget build(BuildContext context) => FutureBuilder(
    future: _data,
    builder: (context, snapshot) {
      final error = snapshot.error;
      final status = widget.loadingMessage;
      final message = status == null
          ? null
          : Text(status, style: QuizTheme.heading);
      return LearningPage(
        title: widget.title,
        onRefresh: _refresh,
        trailing: IconButton(
          tooltip: 'Refresh',
          icon: const Icon(Icons.refresh),
          onPressed: _refresh,
        ),
        children: snapshot.connectionState != ConnectionState.done
            ? [?message, const Center(child: CircularProgressIndicator())]
            : snapshot.hasError
            ? [
                if (error is! SiteError || error.status != 401) ?message,
                Text(
                  error is SiteError
                      ? error.message
                      : 'Couldn’t load this page.',
                  style: QuizTheme.body,
                ),
                if (error is SiteError && error.status == 401)
                  QuizButton(
                    label: 'Back to Home',
                    onPressed: () =>
                        Navigator.popUntil(context, (route) => route.isFirst),
                  )
                else
                  QuizButton(label: 'Retry', onPressed: _refresh),
              ]
            : widget.content(context, snapshot.requireData),
      );
    },
  );
}
