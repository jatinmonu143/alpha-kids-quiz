import '../../widgets/content_report.dart';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/quiz_card.dart';
import '../../widgets/quiz_button.dart';
import '../quiz/quiz_field.dart';
import '../quiz/quiz_models.dart';
import '../tests/report_screen.dart';

class TestDetails extends StatelessWidget {
  const TestDetails({
    super.key,
    required this.site,
    required this.id,
    required this.fallback,
    this.newCode,
    this.admin = false,
    this.resultsOnly = false,
  });
  final QuizSite site;
  final String id;
  final String? newCode;
  final bool fallback, admin, resultsOnly;

  Future<void> _copy(
    BuildContext context,
    String code, {
    bool link = false,
  }) async {
    try {
      await Clipboard.setData(
        ClipboardData(text: link ? site.page('/test/$code').toString() : code),
      );
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(link ? 'Test link copied.' : 'Access code copied.'),
          ),
        );
      }
    } on PlatformException {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Select the code to copy it.')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) => TestDataPage(
    site: site,
    title: resultsOnly ? 'Test Results' : 'Test Details',
    path: admin ? '/api/admin/tests/$id/results' : '/api/educator/tests/$id',
    loadingMessage: newCode == null
        ? null
        : 'Test created. Checking question availability…',
    content: (context, data) {
      final test = data['test'];
      final code = test['accessCode'] as String;
      final questions = [
        if (!resultsOnly)
          for (final q in data['questions']) Question.fromJson(q),
      ];
      final scores = [for (final s in data['submissions']) TestScore(s)];
      final count = data['totalSubmissions'] as int;
      final best = scores.fold(0, (v, s) => s.percent > v ? s.percent : v);
      final sum = scores.fold(0.0, (v, s) => v + s.score / s.total);
      return [
        Text(test['title'], style: QuizTheme.heading.copyWith(fontSize: 26)),
        Text(testDetails(test), style: QuizTheme.body),
        if (data['pendingReview'] == true)
          const QuizCard(
            child: Text(
              'This test is unavailable to students until an administrator approves all questions in Content safety.',
              style: QuizTheme.body,
            ),
          ),
        if (data['pendingReview'] != true)
          QuizCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 8,
              children: [
                const Text('Access Code', style: QuizTheme.body),
                Row(
                  children: [
                    Expanded(
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: Alignment.centerLeft,
                        child: SelectableText(
                          code,
                          style: QuizTheme.heading.copyWith(
                            fontSize: 32,
                            letterSpacing: 3,
                          ),
                        ),
                      ),
                    ),
                    IconButton(
                      onPressed: () => _copy(context, code),
                      tooltip: 'Copy code',
                      icon: const Icon(Icons.copy_rounded),
                    ),
                  ],
                ),
                TextButton.icon(
                  onPressed: () => _copy(context, code, link: true),
                  icon: const Icon(Icons.link_rounded),
                  label: const Text('Copy test link'),
                  style: TextButton.styleFrom(foregroundColor: Colors.white),
                ),
                const Text(
                  'Share the link or the code privately with your students.',
                  style: QuizTheme.body,
                ),
              ],
            ),
          ),
        if (fallback)
          const Text(
            'This test includes fallback questions. Review them before sharing.',
            style: QuizTheme.body,
          ),
        if (admin && !resultsOnly)
          QuizButton(
            label: 'View Results ($count)',
            color: ink,
            onPressed: () => Navigator.push<void>(
              context,
              MaterialPageRoute(
                builder: (_) => TestDetails(
                  site: site,
                  id: id,
                  admin: true,
                  resultsOnly: true,
                  fallback: false,
                ),
              ),
            ),
          )
        else
          QuizCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 12,
              children: [
                const Text('Student Performance', style: QuizTheme.heading),
                if (scores.isEmpty)
                  const Text(
                    'No submissions yet. Refresh after students finish the test.',
                    style: QuizTheme.body,
                  )
                else ...[
                  Text(
                    count > scores.length
                        ? 'Latest ${scores.length} of $count submissions'
                        : '$count ${count == 1 ? 'submission' : 'submissions'}',
                    style: QuizTheme.body,
                  ),
                  Wrap(
                    spacing: 14,
                    runSpacing: 8,
                    children: [
                      Text(
                        'Average ${(sum * 100 / scores.length).round()}%',
                        style: QuizTheme.heading,
                      ),
                      Text('Best $best%', style: QuizTheme.heading),
                    ],
                  ),
                  for (final score in scores)
                    ScoreTile(
                      score: score,
                      site: site,
                      educator: true,
                      admin: admin,
                    ),
                ],
              ],
            ),
          ),
        if (!resultsOnly) ...[
          Text('Questions (${questions.length})', style: QuizTheme.heading),
          for (final (i, question) in questions.indexed)
            Material(
              borderRadius: BorderRadius.circular(12),
              color: Colors.white.withValues(alpha: .9),
              child: ExpansionTile(
                iconColor: ink,
                collapsedIconColor: ink,
                shape: const Border(),
                title: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 6,
                  children: [
                    Text(
                      'Q${i + 1}',
                      style: const TextStyle(
                        color: ink,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    QuizField(question.prompt),
                    ContentReport(site: site, id: question.id),
                  ],
                ),
                expandedCrossAxisAlignment: CrossAxisAlignment.start,
                childrenPadding: const EdgeInsets.all(16),
                children: [
                  for (final key in question.options.keys)
                    AnswerLine(
                      key == question.correct ? '✓' : '',
                      question,
                      key,
                    ),
                  if (question.explanation.text.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    QuizField(
                      question.explanation,
                      size: 14,
                      weight: FontWeight.w500,
                    ),
                  ],
                ],
              ),
            ),
        ],
      ];
    },
  );
}
