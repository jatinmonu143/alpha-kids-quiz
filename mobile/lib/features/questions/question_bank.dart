import '../../widgets/content_report.dart';

import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../quiz/quiz_field.dart';
import '../quiz/quiz_models.dart';

/// Each selection pushes a route so Back restores the preceding list and scroll.
class QuestionBank extends StatefulWidget {
  const QuestionBank({
    super.key,
    required this.site,
    this.subject,
    this.grade,
    this.slug,
  });
  final QuizSite site;
  final String? subject, slug;
  final int? grade;

  @override
  State<QuestionBank> createState() => _QuestionBankState();
}

class _QuestionBankState extends State<QuestionBank> {
  int _page = 1;
  late Future<List<Widget>> _items = _load();

  Future<void> _reload([int? page]) async {
    setState(() {
      _page = page ?? _page;
      _items = _load();
    });
    await _items.then<void>((_) {}, onError: (Object _) {});
  }

  void _open({String? subject, int? grade, String? slug}) {
    final selection = QuestionBank(
      site: widget.site,
      subject: subject ?? widget.subject,
      grade: grade ?? widget.grade,
      slug: slug,
    );
    Navigator.of(context)
        .push<void>(MaterialPageRoute(builder: (_) => selection));
  }

  Future<List<Widget>> _load() async {
    final subject = widget.subject;
    final grade = widget.grade;
    final slug = widget.slug;
    final page = _page;
    final data = await widget.site.api(
      '/api/questions',
      query: {
        'subject': ?subject,
        'grade': ?grade?.toString(),
        'slug': ?slug,
        if (slug != null) 'page': '$page',
      },
    );
    if (!mounted) return const [];
    if (slug != null) {
      final size = data['pageSize'] as int;
      final total = data['total'] as int;
      final pages = total == 0 ? 1 : (total / size).ceil();
      final rows = data['questions'] as List;
      return [
        Text(data['title'] as String, style: QuizTheme.heading),
        if ((data['intro'] as String?)?.isNotEmpty == true)
          Text(data['intro'], style: QuizTheme.body),
        if (data['comingSoon'] == true)
          const Text('More questions coming soon', style: QuizTheme.body),
        if (rows.isEmpty && page > 1)
          QuizButton(
            label: 'Return to first page',
            onPressed: () => _reload(1),
          ),
        for (final (i, row) in rows.indexed)
          _PracticeCard(
            site: widget.site,
            number: (page - 1) * size + i + 1,
            question: Question.fromJson(row),
            difficulty: row['difficulty'],
          ),
        if (pages > 1 && rows.isNotEmpty)
          Row(
            children: [
              IconButton(
                tooltip: 'Previous page',
                icon: const Icon(Icons.chevron_left),
                onPressed: page > 1 ? () => _reload(page - 1) : null,
              ),
              Expanded(
                child: Text(
                  'Page $page of $pages',
                  textAlign: TextAlign.center,
                  style: QuizTheme.body,
                ),
              ),
              IconButton(
                tooltip: 'Next page',
                icon: const Icon(Icons.chevron_right),
                onPressed: page < pages ? () => _reload(page + 1) : null,
              ),
            ],
          ),
      ];
    }
    final key = subject == null
        ? 'subjects'
        : grade == null
        ? 'grades'
        : 'topics';
    final rows = data[key] as List;
    return [
      Text(
        subject == null
            ? 'Pick a subject to explore grade-wise topic pages.'
            : grade == null
            ? 'Choose a grade to explore topics.'
            : 'Choose a topic to view questions.',
        style: QuizTheme.body,
      ),
      if (rows.isEmpty)
        const QuizCard(
          child: Text('Topics coming soon', style: QuizTheme.heading),
        )
      else
        _Choices(
          cards: [
            for (final row in rows)
              if (subject == null)
                _choice(
                  row['subject'],
                  row['count'],
                  () => _open(subject: row['subject']),
                  icon: subjects[row['subject']] ?? 'reading',
                )
              else if (grade == null)
                _choice(
                  "Grade ${row['grade']}",
                  row['count'],
                  () => _open(grade: row['grade']),
                )
              else
                _choice(
                  row['title'],
                  row['count'],
                  () => _open(slug: row['slug']),
                  intro: row['intro'],
                ),
          ],
        ),
    ];
  }

  Widget _choice(
    String title,
    int count,
    VoidCallback open, {
    String? icon,
    String? intro,
  }) {
    final unit = widget.grade == null ? 'topic' : 'question';
    return QuizCard(
      onTap: open,
      child: Row(
        children: [
          if (icon != null) ...[
            SvgPicture.asset('assets/icon/$icon.svg', width: 44, height: 44),
            const SizedBox(width: 14),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 4,
              children: [
                Text(
                  '$count $unit${count == 1 ? '' : 's'}',
                  style: QuizTheme.body,
                ),
                Text(title, style: QuizTheme.heading),
                if (intro?.isNotEmpty == true)
                  Text(intro!, style: QuizTheme.body),
              ],
            ),
          ),
          const Icon(Icons.chevron_right, color: Colors.white),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => LearningPage(
    key: ValueKey(_page),
    width: widget.slug == null ? 1056 : 768,
    title: widget.subject == null
        ? 'Question Bank'
        : widget.grade == null
        ? '${widget.subject} Question Bank'
        : '${widget.subject} · Grade ${widget.grade}',
    onRefresh: _reload,
    trailing: IconButton(
      tooltip: 'Refresh',
      icon: const Icon(Icons.refresh),
      onPressed: _reload,
    ),
    children: [
      FutureBuilder(
        future: _items,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            final error = snapshot.error;
            return QuizCard(
              child: Column(
                spacing: 12,
                children: [
                  Text(
                    error is SiteError
                        ? error.message
                        : 'Could not load the question bank.',
                    style: QuizTheme.body,
                  ),
                  QuizButton(label: 'Retry', onPressed: _reload),
                ],
              ),
            );
          }
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 16,
            children: snapshot.requireData,
          );
        },
      ),
    ],
  );
}

class _Choices extends StatelessWidget {
  const _Choices({required this.cards});
  final List<Widget> cards;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, size) {
      final cols = (size.maxWidth / MediaQuery.textScalerOf(context).scale(320))
          .floor()
          .clamp(1, 3);
      return Wrap(
        spacing: 16,
        runSpacing: 16,
        children: [
          for (final card in cards)
            SizedBox(
              width: (size.maxWidth - 16 * (cols - 1)) / cols,
              child: card,
            ),
        ],
      );
    },
  );
}

class _PracticeCard extends StatelessWidget {
  final QuizSite site;
  const _PracticeCard({
    required this.site,
    required this.number,
    required this.question,
    required this.difficulty,
  });
  final int number;
  final Question question;
  final String difficulty;

  @override
  Widget build(BuildContext context) => QuizCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 12,
      children: [
        Text('Question $number · $difficulty', style: QuizTheme.body),
        ContentReport(site: site, id: question.id),
        QuizField(question.prompt, size: 18, weight: FontWeight.w800),
        for (final entry in question.options.entries)
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '${entry.key})  ',
                style: const TextStyle(color: ink, fontWeight: FontWeight.bold),
              ),
              Expanded(child: QuizField(entry.value, size: 15)),
            ],
          ),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white70,
            borderRadius: BorderRadius.circular(10),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 8,
            children: [
              Text(
                'Answer: ${question.correct}',
                style: const TextStyle(color: ink, fontWeight: FontWeight.w800),
              ),
              if (question.explanation.text.isNotEmpty) ...[
                const Text(
                  'EXPLANATION',
                  style: TextStyle(
                    color: ink,
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                  ),
                ),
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
    ),
  );
}
